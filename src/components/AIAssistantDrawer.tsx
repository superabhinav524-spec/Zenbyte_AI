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
  RotateCcw,
  Square,
  Play,
  FilePlus2,
  ChevronDown,
} from 'lucide-react';
import {
  ExecutionRecord,
  ExplanationMode,
  FlowStep,
  WorkspaceFile,
} from '../types/workspace';
import {
  AIFileProposal,
  ConversationTurn,
  VoiceLanguage,
  queryAIAssistant,
} from '../utils/aiEngine';

interface AIAssistantDrawerProps {
  isOpen: boolean;
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  selectedCode: string;
  latestResult: ExecutionRecord | null;
  lastTraceStep: FlowStep | null;
  aiLanguage: ExplanationMode;
  onAiLanguageChange: (mode: ExplanationMode) => void;
  externalPromptRequest: { prompt: string; nonce: number } | null;
  onApplyCode: (fileId: string, nextCode: string) => void;
  onReplaceSelection: (fileId: string, replacement: string) => void;
  onCreateOrUpdateFile: (fileName: string, code: string) => void;
  onUndoLastApply: () => void;
  canUndoApply: boolean;
  onRunActive: () => void;
  onClose: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  speechText?: string;
  source?: string;
  note?: string;
  suggestedCode?: string;
  suggestedLabel?: string;
  fileProposals?: AIFileProposal[];
  targetFileId?: string;
  applied?: boolean;
  rejected?: boolean;
  promptUsed?: string;
}

const LANGUAGES: ExplanationMode[] = ['English', 'Hindi', 'Hinglish'];

const GREETINGS: Record<ExplanationMode, string> = {
  English: 'Hello! How can I help you with your code today?',
  Hindi: 'नमस्ते! आज मैं आपकी कोडिंग में कैसे मदद कर सकता हूँ?',
  Hinglish: 'Hello! Aaj main aapki coding mein kaise help kar sakta hoon?',
};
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

export const AIAssistantDrawer: React.FC<AIAssistantDrawerProps> = ({
  isOpen,
  files,
  activeFile,
  selectedCode,
  latestResult,
  lastTraceStep,
  aiLanguage,
  onAiLanguageChange,
  externalPromptRequest,
  onApplyCode,
  onReplaceSelection,
  onCreateOrUpdateFile,
  onUndoLastApply,
  canUndoApply,
  onRunActive,
  onClose,
}) => {
  const [voiceLang, setVoiceLang] = useState<VoiceLanguage>(
    aiLanguage === 'Hindi' || aiLanguage === 'Hinglish' ? 'hi-IN' : 'en-IN'
  );
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [input, setInput] = useState('');
  const [selectedContextIds, setSelectedContextIds] = useState<string[]>([]);
  const [showContextPicker, setShowContextPicker] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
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
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isThinking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      abortRef.current?.abort();
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  // Trigger external prompts such as "Explain with AI", "Analyze Complexity", or "AI Error Replay"
  useEffect(() => {
    if (isOpen && externalPromptRequest?.prompt) {
      void sendPrompt(externalPromptRequest.prompt);
    }
  }, [externalPromptRequest?.nonce]);

  if (!isOpen) return null;

  const contextFiles = files.filter(
    (f) => f.id === activeFile?.id || selectedContextIds.includes(f.id)
  );
  const contextLabel =
    contextFiles.length === 0
      ? 'No active file'
      : `Using ${contextFiles.map((f) => f.name).join(' + ')}`;

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window) || !text.trim()) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLang = aiLanguage === 'Hindi' || aiLanguage === 'Hinglish' ? 'hi-IN' : 'en-IN';
    utterance.lang = targetLang;
    utterance.rate = 1.0;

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

    const history: ConversationTurn[] = messages
      .filter((m) => m.id !== 'welcome-ai')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }]);
    setInput('');
    setIsThinking(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await queryAIAssistant({
        prompt: trimmed,
        mode: aiLanguage,
        voiceLang,
        activeFile,
        contextFiles,
        selectedCode,
        latestResult,
        lastTraceStep,
        history,
        geminiApiKey: geminiKey,
        signal: controller.signal,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.text,
          speechText: res.speechText,
          source: res.source,
          note: res.errorNote,
          suggestedCode: res.suggestedCode,
          suggestedLabel: res.suggestedLabel,
          fileProposals: res.fileProposals,
          targetFileId: activeFile?.id,
          promptUsed: trimmed,
        },
      ]);

      if ((fromVoice || autoSpeak) && res.speechText) {
        speakText(res.speechText);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          { id: `cancel-${Date.now()}`, role: 'assistant', text: 'Generation cancelled.', source: 'cancelled' },
        ]);
      }
    } finally {
      abortRef.current = null;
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
          id: `sr-${Date.now()}`,
          role: 'assistant',
          text: 'Speech recognition is unavailable in this browser. Please type your question below.',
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
        setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
      }
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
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
      // ignore
    }
  };

  return (
    <aside
      aria-label="ZENBYTE AI Assistant panel"
      className="w-80 sm:w-[410px] shrink-0 border-l border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col min-h-0"
    >
      {/* Header (minimal, zero overlap) */}
      <div className="h-10 px-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-accent-500 shrink-0" />
          <span className="truncate">AI Assistant</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <select
            aria-label="AI explanation language"
            value={aiLanguage}
            onChange={(e) => {
              const next = e.target.value as ExplanationMode;
              onAiLanguageChange(next);
              if (next === 'Hinglish' || next === 'Hindi') setVoiceLang('hi-IN');
              else setVoiceLang('en-IN');
            }}
            className="text-[11px] rounded border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-1.5 py-0.5 text-zinc-700 dark:text-zinc-200"
          >
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => (isSpeaking ? stopSpeaking() : setAutoSpeak((v) => !v))}
            title={isSpeaking ? 'Stop speaking' : autoSpeak ? 'Auto-speak ON' : 'Auto-speak OFF'}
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
            title="Configure optional browser Gemini API key"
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
            onClick={() => setMessages([])}
            title="Clear conversation"
            aria-label="Clear conversation"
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

      {/* Optional BYOK Gemini Key */}
      {showKeyBox && (
        <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 space-y-1.5 shrink-0">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Gemini API Key (Browser Fallback)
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
            placeholder="AIza... (only needed if server key isn't set)"
            className="w-full px-2.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-accent-500"
          />
        </div>
      )}

      {/* Visible Context Indicator + File Selector */}
      <div className="px-3 py-1.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/30 shrink-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={() => setShowContextPicker((v) => !v)}
            className="inline-flex items-center gap-1 text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 truncate"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
            <span className="truncate font-mono">{contextLabel}</span>
            {files.length > 1 && <ChevronDown className="w-3 h-3 shrink-0 text-zinc-400" />}
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {canUndoApply && (
              <button
                type="button"
                onClick={onUndoLastApply}
                className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 hover:underline"
              >
                <RotateCcw className="w-3 h-3" /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={() => void sendPrompt('What is the time and space complexity of my code?')}
              disabled={!activeFile || isThinking}
              className="text-[10px] px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:border-accent-500/50 disabled:opacity-40"
            >
              Complexity
            </button>
          </div>
        </div>

        {showContextPicker && files.length > 1 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {files
              .filter((f) => f.id !== activeFile?.id)
              .map((f) => {
                const checked = selectedContextIds.includes(f.id);
                return (
                  <label
                    key={f.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-800 text-[10px] font-mono cursor-pointer bg-white dark:bg-zinc-950"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        setSelectedContextIds((prev) =>
                          e.target.checked ? [...prev, f.id] : prev.filter((id) => id !== f.id)
                        );
                      }}
                    />
                    {f.name}
                  </label>
                );
              })}
          </div>
        )}
      </div>

      {/* Scrollable Chat Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && (
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 p-3.5 space-y-1">
            <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
              {GREETINGS[aiLanguage] ?? GREETINGS.English}
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Ask me to write code, explain a concept, or fix an error.
            </p>
          </div>
        )}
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

            {msg.note && <p className="text-[10px] text-amber-600 dark:text-amber-400">{msg.note}</p>}

            {/* Multi-file proposals */}
            {msg.fileProposals && msg.fileProposals.length > 1 && (
              <div className="space-y-1.5 pt-1">
                {msg.fileProposals.map((fp) => (
                  <div
                    key={fp.fileName}
                    className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-[11px]"
                  >
                    <span className="font-mono truncate">{fp.fileName}</span>
                    <button
                      type="button"
                      onClick={() => onCreateOrUpdateFile(fp.fileName, fp.code)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-accent-600 hover:bg-accent-500 text-white text-[10px] shrink-0"
                    >
                      <FilePlus2 className="w-3 h-3" /> Create / Update
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Single-file Apply / Replace / Reject / Run */}
            {msg.suggestedCode && !msg.rejected && msg.targetFileId && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70">
                {!msg.applied ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCode(msg.targetFileId!, msg.suggestedCode!);
                        setMessages((prev) =>
                          prev.map((m) => (m.id === msg.id ? { ...m, applied: true } : m))
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-medium"
                    >
                      <Check className="w-3 h-3" /> Insert / Apply
                    </button>
                    {selectedCode && (
                      <button
                        type="button"
                        onClick={() => {
                          onReplaceSelection(msg.targetFileId!, msg.suggestedCode!);
                          setMessages((prev) =>
                            prev.map((m) => (m.id === msg.id ? { ...m, applied: true } : m))
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-[10px]"
                      >
                        Replace Selection
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setMessages((prev) =>
                          prev.map((m) => (m.id === msg.id ? { ...m, rejected: true } : m))
                        )
                      }
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-[10px]"
                    >
                      <XCircle className="w-3 h-3" /> Reject
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onRunActive}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-accent-600 hover:bg-accent-500 text-white text-[10px] font-medium"
                  >
                    <Play className="w-3 h-3 fill-current" /> Run Applied Code
                  </button>
                )}
              </div>
            )}

            {msg.role === 'assistant' && msg.id !== 'welcome-ai' && (
              <div className="flex items-center justify-between pt-1 border-t border-zinc-200/70 dark:border-zinc-800/70 text-[10px] text-zinc-400">
                <span>{msg.source}</span>
                <div className="flex items-center gap-2">
                  {msg.promptUsed && (
                    <button
                      type="button"
                      onClick={() => void sendPrompt(msg.promptUsed!)}
                      className="hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      Retry
                    </button>
                  )}
                  {msg.speechText && (
                    <button
                      type="button"
                      onClick={() => speakText(msg.speechText!)}
                      className="inline-flex items-center gap-1 text-accent-600 dark:text-accent-400 hover:underline"
                    >
                      <Volume2 className="w-3 h-3" /> Speak
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}

        {isThinking && (
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 px-2">
            <span className="inline-flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-accent-500" />
              Analyzing...
            </span>
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-zinc-300 dark:border-zinc-700 text-[10px] hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Square className="w-2.5 h-2.5 fill-current" /> Cancel
            </button>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Multi-line visible input area (shrink-0, high contrast, zero overlap) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="p-2.5 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-end gap-1.5 shrink-0"
      >
        <button
          type="button"
          onClick={toggleVoiceInput}
          title={isListening ? 'Stop listening' : `Voice input (${voiceLang === 'hi-IN' ? 'Hindi' : 'English'})`}
          aria-label="Voice input"
          className={`p-2 rounded-md border transition shrink-0 ${
            isListening
              ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
          }`}
        >
          {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>

        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void sendPrompt(input);
            }
          }}
          placeholder={isListening ? 'Listening... speak now' : 'Ask anything about code, errors, complexity, or DSA...'}
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 resize-none focus:outline-none focus:border-accent-500 leading-relaxed"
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
