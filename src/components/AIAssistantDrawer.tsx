import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  KeyRound,
  Check,
  XCircle,
  Loader2,
  Trash2,
  Copy,
} from 'lucide-react';
import { ExecutionRecord, ExplanationMode, WorkspaceFile } from '../types/workspace';
import { VoiceLanguage, queryAIAssistant } from '../utils/aiEngine';

const renderInline = (line: string): React.ReactNode[] => {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-zinc-900 dark:text-zinc-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 font-mono text-[11px] text-accent-700 dark:text-accent-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const FormattedMessage: React.FC<{ text: string; isUser?: boolean }> = ({ text, isUser }) => {
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  if (isUser) return <div className="whitespace-pre-wrap break-words">{text}</div>;

  const segments = text.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 break-words">
      {segments.map((seg, i) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3);
          const nl = inner.indexOf('\n');
          const lang = nl > -1 ? inner.slice(0, nl).trim() : 'code';
          const code = nl > -1 ? inner.slice(nl + 1).trimEnd() : inner.trim();
          return (
            <div
              key={i}
              className="rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden"
            >
              <div className="px-2.5 py-1 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[10px] text-zinc-500">
                <span className="font-mono uppercase">{lang || 'code'}</span>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(code);
                      setCopiedIdx(i);
                      setTimeout(() => setCopiedIdx(null), 1200);
                    } catch {
                      // ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {copiedIdx === i ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                  {copiedIdx === i ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="p-2.5 text-[11px] font-mono overflow-x-auto text-zinc-800 dark:text-zinc-200 leading-relaxed">
                {code}
              </pre>
            </div>
          );
        }
        return (
          <div key={i} className="whitespace-pre-wrap leading-relaxed">
            {seg.split('\n').map((line, lIdx) => (
              <React.Fragment key={lIdx}>
                {lIdx > 0 && '\n'}
                {renderInline(line)}
              </React.Fragment>
            ))}
          </div>
        );
      })}
    </div>
  );
};

interface AIAssistantDrawerProps {
  isOpen: boolean;
  activeFile: WorkspaceFile | null;
  selectedCode: string;
  latestResult: ExecutionRecord | null;
  onApplyCode: (fileId: string, nextCode: string) => void;
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  speechText?: string;
  source?: 'gemini' | 'local';
  note?: string;
  suggestedCode?: string;
  suggestedLabel?: string;
  targetFileId?: string;
  applied?: boolean;
  rejected?: boolean;
}

const MODES: ExplanationMode[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Simple English',
  'Hinglish',
];

const QUICK_PROMPTS = [
  { label: 'Explain code', prompt: 'Explain what this code does clearly.' },
  { label: 'Fix error', prompt: 'Explain and fix the latest error.' },
  { label: 'Complexity', prompt: 'Analyze time and space complexity.' },
  { label: 'Add comments', prompt: 'Add helpful inline comments to this code.' },
  { label: 'Test cases', prompt: 'Suggest edge and standard test cases.' },
  { label: 'Dry run', prompt: 'Give a quick dry run walkthrough.' },
];

const GEMINI_KEY_STORAGE = 'zenbyte-gemini-key';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({
  isOpen,
  activeFile,
  selectedCode,
  latestResult,
  onApplyCode,
  onClose,
}) => {
  const [mode, setMode] = useState<ExplanationMode>('Beginner');
  const [voiceLang, setVoiceLang] = useState<VoiceLanguage>('en-IN');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-ai',
      role: 'assistant',
      source: 'local',
      text: 'Hi! I am **ZENBYTE AI**. Type a question or tap the **Mic** to speak in **English** or **Hindi/Hinglish**. Works free offline, or add your own Gemini key for generative replies.',
      speechText:
        'Hi! I am ZENBYTE AI. Type a question or tap the Mic to speak in English or Hindi.',
    },
  ]);
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [geminiKey, setGeminiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(GEMINI_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  });

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  if (!isOpen) return null;

  const speakText = (text: string, langOverride?: VoiceLanguage) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = langOverride ?? (mode === 'Hinglish' ? 'hi-IN' : voiceLang);
    utterance.lang = targetLang;
    utterance.rate = 1.02;

    const voices = window.speechSynthesis.getVoices();
    const matched =
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.toLowerCase())) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
    if (matched) utterance.voice = matched;

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const sendPrompt = async (rawPrompt: string, fromVoice = false) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isThinking) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setIsThinking(true);

    try {
      const res = await queryAIAssistant({
        prompt: trimmed,
        mode,
        voiceLang,
        activeFile,
        selectedCode,
        latestResult,
        geminiApiKey: geminiKey,
      });

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.text,
        speechText: res.speechText,
        source: res.source,
        note: res.errorNote,
        suggestedCode: res.suggestedCode,
        suggestedLabel: res.suggestedLabel,
        targetFileId: activeFile?.id,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if ((fromVoice || autoSpeak) && res.speechText) {
        speakText(res.speechText);
      }
    } finally {
      setIsThinking(false);
    }
  };

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SR) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          source: 'local',
          text: 'Voice recognition is not supported in this browser. Try Chrome or Edge, or type your question below.',
        },
      ]);
      return;
    }

    stopSpeaking();
    const recognition = new SR();
    recognition.lang = voiceLang;
    recognition.interimResults = false;
    recognition.continuous = false;

    recognition.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript ?? '';
      setIsListening(false);
      if (transcript.trim()) {
        void sendPrompt(transcript, true);
      }
    };
    recognition.onerror = () => {
      setIsListening(false);
    };
    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const saveGeminiKey = (val: string) => {
    setGeminiKey(val);
    try {
      if (val.trim()) localStorage.setItem(GEMINI_KEY_STORAGE, val.trim());
      else localStorage.removeItem(GEMINI_KEY_STORAGE);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <aside
      aria-label="ZENBYTE AI Assistant panel"
      className="w-80 sm:w-[400px] shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col min-h-0"
    >
      {/* Header */}
      <div className="h-10 px-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <Sparkles className="w-3.5 h-3.5 text-accent-500" />
          <span>ZENBYTE AI</span>
          <span className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-accent-500/10 text-accent-600 dark:text-accent-300">
            {geminiKey.trim() ? 'Gemini Ready' : 'Free Local'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => (isSpeaking ? stopSpeaking() : setAutoSpeak((v) => !v))}
            title={isSpeaking ? 'Stop speaking' : autoSpeak ? 'Auto-speak replies ON' : 'Auto-speak replies OFF'}
            aria-label="Toggle voice output"
            className={`p-1 rounded transition ${
              isSpeaking || autoSpeak
                ? 'text-accent-600 dark:text-accent-400 bg-accent-500/10'
                : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            {autoSpeak || isSpeaking ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowKeyBox((v) => !v)}
            title="Optional Gemini API Key"
            aria-label="Configure Gemini API key"
            className={`p-1 rounded transition ${
              showKeyBox || geminiKey.trim()
                ? 'text-accent-600 dark:text-accent-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                : 'text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setMessages((prev) => prev.slice(0, 1))}
            title="Clear chat"
            aria-label="Clear chat"
            className="p-1 rounded text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant drawer"
            className="p-1 rounded text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Optional Gemini Key Box */}
      {showKeyBox && (
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Free Gemini API Key (Optional)
            </span>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="text-accent-600 dark:text-accent-400 hover:underline"
            >
              Get free key
            </a>
          </div>
          <input
            type="password"
            value={geminiKey}
            onChange={(e) => saveGeminiKey(e.target.value)}
            placeholder="AIza... (stored only in your browser)"
            className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-accent-500"
          />
          <p className="text-[10px] text-zinc-500">
            Leave empty to use ZENBYTE AI&apos;s free built-in code analyzer.
          </p>
        </div>
      )}

      {/* Mode & Voice Language Bar */}
      <div className="px-3 py-2 border-b border-zinc-200 dark:border-zinc-800 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  if (m === 'Hinglish') setVoiceLang('hi-IN');
                }}
                className={`px-2 py-0.5 rounded text-[10px] border transition ${
                  mode === m
                    ? 'border-accent-500 bg-accent-500/10 text-accent-700 dark:text-accent-300 font-medium'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <select
            aria-label="Voice language"
            value={voiceLang}
            onChange={(e) => setVoiceLang(e.target.value as VoiceLanguage)}
            className="text-[10px] rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-1.5 py-0.5 text-zinc-700 dark:text-zinc-300 shrink-0"
          >
            <option value="en-IN">Voice: English</option>
            <option value="hi-IN">Voice: Hindi</option>
          </select>
        </div>

        {/* Context strip */}
        <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
          <span className="truncate">
            File: <span className="text-zinc-700 dark:text-zinc-300">{activeFile?.name ?? 'None'}</span>
            {selectedCode ? ` (${selectedCode.length} chars selected)` : ''}
          </span>
          {latestResult?.stderr && (
            <span className="text-rose-500 shrink-0 ml-2">Error captured</span>
          )}
        </div>
      </div>

      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-2.5 text-xs leading-relaxed space-y-2 ${
              msg.role === 'user'
                ? 'bg-accent-600 text-white ml-6'
                : 'bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200 mr-2'
            }`}
          >
            <FormattedMessage text={msg.text} isUser={msg.role === 'user'} />

            {msg.note && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400">{msg.note}</p>
            )}

            {msg.suggestedCode && !msg.rejected && (
              <div className="rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden">
                <div className="px-2.5 py-1.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between text-[10px]">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">
                    {msg.suggestedLabel ?? 'Suggested edit'}
                  </span>
                  {!msg.applied ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (msg.targetFileId && msg.suggestedCode) {
                            onApplyCode(msg.targetFileId, msg.suggestedCode);
                            setMessages((prev) =>
                              prev.map((m) => (m.id === msg.id ? { ...m, applied: true } : m))
                            );
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                      >
                        <Check className="w-3 h-3" /> Apply
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setMessages((prev) =>
                            prev.map((m) => (m.id === msg.id ? { ...m, rejected: true } : m))
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300 dark:hover:bg-zinc-700"
                      >
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">Applied</span>
                  )}
                </div>
                <pre className="p-2 text-[10px] font-mono max-h-32 overflow-auto text-zinc-700 dark:text-zinc-300">
                  {msg.suggestedCode.slice(0, 700)}
                  {msg.suggestedCode.length > 700 ? '\n...' : ''}
                </pre>
              </div>
            )}

            {msg.role === 'assistant' && msg.speechText && (
              <div className="flex items-center justify-between pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70 text-[10px] text-zinc-400">
                <span>{msg.source === 'gemini' ? 'Gemini 2.0 Flash' : 'Local Analyzer'}</span>
                <button
                  type="button"
                  onClick={() => speakText(msg.speechText!)}
                  className="inline-flex items-center gap-1 text-accent-600 dark:text-accent-400 hover:underline"
                >
                  <Volume2 className="w-3 h-3" /> Speak
                </button>
              </div>
            )}
          </div>
        ))}

        {isThinking && (
          <div className="flex items-center gap-2 text-xs text-zinc-500 px-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-500" />
            Thinking...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-3 py-1.5 border-t border-zinc-200 dark:border-zinc-800 flex gap-1.5 overflow-x-auto shrink-0">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp.label}
            type="button"
            disabled={isThinking}
            onClick={() => void sendPrompt(qp.prompt)}
            className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:border-accent-500/50 text-[10px] text-zinc-700 dark:text-zinc-300 whitespace-nowrap transition"
          >
            {qp.label}
          </button>
        ))}
      </div>

      {/* Input + Voice Mic */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 flex items-center gap-1.5 shrink-0"
      >
        <button
          type="button"
          onClick={toggleVoiceInput}
          title={isListening ? 'Stop listening' : `Speak (${voiceLang === 'hi-IN' ? 'Hindi' : 'English'})`}
          aria-label="Voice input"
          className={`p-2 rounded-md border transition shrink-0 ${
            isListening
              ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
          }`}
        >
          {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isListening ? 'Listening... speak now' : 'Ask in English or Hindi/Hinglish...'}
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-accent-500"
        />

        <button
          type="submit"
          disabled={!input.trim() || isThinking}
          aria-label="Send message"
          className="p-2 rounded-md bg-accent-600 hover:bg-accent-500 text-white disabled:opacity-40 transition shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </aside>
  );
};
