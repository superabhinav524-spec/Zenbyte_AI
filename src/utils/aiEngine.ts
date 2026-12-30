import type {
  ExecutionRecord,
  ExplanationMode,
  FlowStep,
  WorkspaceFile,
} from '../types/workspace.ts';

export type VoiceLanguage = 'en-IN' | 'hi-IN';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AIRequestContext {
  prompt: string;
  mode: ExplanationMode;
  voiceLang: VoiceLanguage;
  activeFile: WorkspaceFile | null;
  contextFiles?: WorkspaceFile[];
  selectedCode: string;
  latestResult: ExecutionRecord | null;
  lastTraceStep?: FlowStep | null;
  history?: ConversationTurn[];
  geminiApiKey?: string;
  signal?: AbortSignal;
}

export interface AIFileProposal {
  fileName: string;
  code: string;
}

export interface AIResponse {
  text: string;
  speechText: string;
  source: 'gemini-server' | 'openai-server' | 'gemini-browser' | 'static-analyzer';
  suggestedCode?: string;
  suggestedLabel?: string;
  fileProposals?: AIFileProposal[];
  errorNote?: string;
}

export interface ComplexityReport {
  algorithmHint: string;
  bestCase: string;
  averageCase: string;
  worstCase: string;
  spaceComplexity: string;
  reasons: string[];
  assumptions: string[];
  limitations: string;
}

const stripMarkdownForSpeech = (md: string): string => {
  return md
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_#>-]+/g, ' ')
    .replace(/\bZENBYTE\b/gi, 'Zen Byte')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Static asymptotic complexity analyzer.
 * Inspects loop nesting, logarithmic halving, recursion, and auxiliary allocations.
 * Never confuses measured runtime milliseconds with Big-O complexity.
 */
export const analyzeComplexityStatic = (code: string, languageId: string): ComplexityReport => {
  const lines = code.split(/\r?\n/);
  let currentDepth = 0;
  let maxLoopDepth = 0;
  let hasHalvingLoop = false;
  let hasSortingCall = /\.(sort|Arrays\.sort|Collections\.sort|sorted\(|std::sort)/i.test(code);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;

    if (/\b(for|while)\b/.test(line)) {
      currentDepth += 1;
      maxLoopDepth = Math.max(maxLoopDepth, currentDepth);
    }
    if (/(\*=|\/=|>>=|<<=|\/\/\s*2|\/\s*2)/.test(line)) {
      hasHalvingLoop = true;
    }
    if (line === '}' && currentDepth > 0) {
      currentDepth -= 1;
    }
  }

  // Detect simple recursion
  const fnNames = Array.from(
    code.matchAll(/\b(?:function|def|static\s+\w+|int|void|double|boolean)\s+([A-Za-z_]\w*)\s*\(/g)
  ).map((m) => m[1]);
  let recursiveCalls = 0;
  let recursiveFn = '';
  for (const fn of fnNames) {
    if (fn === 'main') continue;
    const calls = (code.match(new RegExp(`\\b${fn}\\s*\\(`, 'g')) || []).length;
    if (calls >= 2) {
      recursiveFn = fn;
      recursiveCalls = calls - 1;
      break;
    }
  }

  const hasAuxiliaryCollection =
    /\b(new\s+\w+\[|ArrayList|HashMap|HashSet|vector<|map<|set<|\[\s*\]\s*=|dict\(|set\()/i.test(code) ||
    /=\s*\[[^\]]*\]/.test(code);

  let worstCase = 'O(1)';
  let averageCase = 'O(1)';
  let bestCase = 'O(1)';
  let algorithmHint = 'Direct / sequential statements';
  const reasons: string[] = [];

  if (recursiveCalls >= 2) {
    algorithmHint = `Branching recursion in \`${recursiveFn}\``;
    bestCase = 'O(1) (base case)';
    averageCase = 'O(2^n) (exponential branching)';
    worstCase = 'O(2^n)';
    reasons.push(`Function \`${recursiveFn}\` invokes itself ${recursiveCalls} times per call, forming a branching recurrence.`);
  } else if (recursiveCalls === 1) {
    algorithmHint = `Linear or divide-and-conquer recursion in \`${recursiveFn}\``;
    bestCase = 'O(1)';
    averageCase = hasHalvingLoop ? 'O(log n)' : 'O(n)';
    worstCase = hasHalvingLoop ? 'O(log n)' : 'O(n)';
    reasons.push(`Function \`${recursiveFn}\` makes a single recursive call per frame.`);
  } else if (hasSortingCall && maxLoopDepth === 0) {
    algorithmHint = 'Standard library sort';
    bestCase = 'O(n log n)';
    averageCase = 'O(n log n)';
    worstCase = 'O(n log n)';
    reasons.push('Uses built-in sorting (typically Timsort / Dual-Pivot Quicksort / Introsort).');
  } else if (maxLoopDepth >= 3) {
    algorithmHint = `${maxLoopDepth}-level nested loops`;
    bestCase = 'O(n)';
    averageCase = `O(n^${maxLoopDepth})`;
    worstCase = `O(n^${maxLoopDepth})`;
    reasons.push(`Detected ${maxLoopDepth} nested loop levels.`);
  } else if (maxLoopDepth === 2) {
    algorithmHint = 'Nested loop pair';
    bestCase = 'O(n) (if early break)';
    averageCase = 'O(n^2)';
    worstCase = 'O(n^2)';
    reasons.push('Detected 2 nested loops iterating over the input.');
  } else if (maxLoopDepth === 1 && hasHalvingLoop) {
    algorithmHint = 'Logarithmic search / halving loop';
    bestCase = 'O(1)';
    averageCase = 'O(log n)';
    worstCase = 'O(log n)';
    reasons.push('Loop halves the search space or input magnitude per iteration.');
  } else if (maxLoopDepth === 1) {
    algorithmHint = 'Single linear pass';
    bestCase = 'O(1) (if early return)';
    averageCase = 'O(n)';
    worstCase = 'O(n)';
    reasons.push('Single loop traverses up to n elements once.');
  } else {
    reasons.push('No loops or recursive calls detected in the analyzed snippet.');
  }

  const spaceComplexity = recursiveCalls >= 1
    ? 'O(n) call stack (or O(log n) if halving)'
    : hasAuxiliaryCollection
    ? 'O(n) (auxiliary collection allocated)'
    : 'O(1) (constant extra variables)';

  return {
    algorithmHint,
    bestCase,
    averageCase,
    worstCase,
    spaceComplexity,
    reasons,
    assumptions: [
      `Analyzed ${languageId} code statically with input size denoted as n.`,
      'Loop bounds and library helpers are inferred from syntax structure.',
    ],
    limitations:
      'Static analysis does not execute the program; custom break conditions or hidden library calls may change the exact bound.',
  };
};

export const formatComplexityReport = (report: ComplexityReport, fileName: string): string => {
  return [
    `**Complexity Analysis — ${fileName}**`,
    `- **Pattern:** ${report.algorithmHint}`,
    `- **Time Complexity:** Best \`${report.bestCase}\` | Average \`${report.averageCase}\` | Worst \`${report.worstCase}\``,
    `- **Auxiliary Space:** \`${report.spaceComplexity}\``,
    `- **Reason:** ${report.reasons.join(' ')}`,
    `- **Assumptions:** ${report.assumptions.join(' ')}`,
    `- **Note:** ${report.limitations}`,
  ].join('\n');
};

const extractFileProposals = (reply: string): AIFileProposal[] => {
  const proposals: AIFileProposal[] = [];
  const regex = /(?:^|\n)(?:\*\*|###?\s*)?([A-Za-z0-9_./-]+\.[A-Za-z0-9]+)(?:\*\*)?:?\s*\n```[a-zA-Z0-9+-]*\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(reply)) !== null) {
    proposals.push({
      fileName: m[1].trim(),
      code: m[2].trimEnd(),
    });
  }
  return proposals;
};

const extractFirstCodeBlock = (reply: string): string | undefined => {
  const m = reply.match(/```[a-zA-Z0-9+-]*\n([\s\S]*?)```/);
  return m ? m[1].trimEnd() : undefined;
};

const buildSystemPrompt = (ctx: AIRequestContext): string => {
  const langInstruction =
    ctx.mode === 'Hindi' || ctx.voiceLang === 'hi-IN'
      ? 'Respond in clear natural Hindi (using Devanagari script where appropriate) while keeping all programming syntax, keywords, and code blocks in standard English.'
      : ctx.mode === 'Hinglish'
      ? 'Respond in natural Hinglish (Hindi + English technical terms in Latin script) while keeping all programming code in standard English.'
      : 'Respond in clear, natural, helpful English. Adapt depth and length to the user request.';

  const activeDesc = ctx.activeFile
    ? `Active editor file: ${ctx.activeFile.name} (${ctx.activeFile.languageId})\n\`\`\`${ctx.activeFile.languageId}\n${ctx.activeFile.content.slice(0, 6000)}\n\`\`\``
    : 'No file is currently open in the editor.';

  const selectionDesc = ctx.selectedCode.trim()
    ? `User selected code:\n\`\`\`${ctx.activeFile?.languageId ?? ''}\n${ctx.selectedCode.slice(0, 3000)}\n\`\`\``
    : '';

  const relatedFiles = (ctx.contextFiles ?? [])
    .filter((f) => f.id !== ctx.activeFile?.id)
    .slice(0, 4)
    .map((f) => `Related file ${f.name}:\n\`\`\`${f.languageId}\n${f.content.slice(0, 2500)}\n\`\`\``)
    .join('\n\n');

  const execDesc = ctx.latestResult
    ? [
        `Latest execution (${ctx.latestResult.fileName}, status: ${ctx.latestResult.status}):`,
        ctx.latestResult.stdout ? `stdout:\n${ctx.latestResult.stdout.slice(0, 1200)}` : '',
        ctx.latestResult.stderr ? `stderr/compiler:\n${ctx.latestResult.stderr.slice(0, 1500)}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const traceDesc = ctx.lastTraceStep
    ? `Last visualization step before completion/error (Line ${ctx.lastTraceStep.line}): ${ctx.lastTraceStep.statement} | Variables: ${JSON.stringify(ctx.lastTraceStep.variables)}`
    : '';

  return [
    'You are ZENBYTE AI, a senior full-stack coding assistant inside the ZENBYTE AI IDE.',
    langInstruction,
    'Answer any programming question naturally — including unseen algorithms, multi-file OOP, debugging, complexity, and conversions.',
    'When generating multiple files, precede each fenced code block with its exact filename on its own line (e.g. `Student.java:`).',
    'Clearly distinguish AI-generated suggestions from actual execution results; never invent compiler errors or claim code ran without execution.',
    activeDesc,
    selectionDesc,
    relatedFiles,
    execDesc,
    traceDesc,
  ]
    .filter(Boolean)
    .join('\n\n');
};

export const runStaticFallback = (ctx: AIRequestContext): AIResponse => {
  const q = ctx.prompt.trim().toLowerCase();
  const targetCode = ctx.selectedCode.trim() || ctx.activeFile?.content || '';
  const fileName = ctx.activeFile?.name ?? 'workspace';
  const langId = ctx.activeFile?.languageId ?? 'plaintext';

  // Complexity analysis works 100% locally without an LLM
  if (/\b(complexity|big\s*o|time complexity|space complexity)\b/.test(q) && targetCode.trim()) {
    const report = analyzeComplexityStatic(targetCode, langId);
    const text = formatComplexityReport(report, fileName);
    return {
      text,
      speechText: stripMarkdownForSpeech(text),
      source: 'static-analyzer',
    };
  }

  // Error diagnosis works locally from real stderr/diagnostics
  if (/\b(error|bug|fix|replay|fail|why|crash)\b/.test(q) && ctx.latestResult?.stderr) {
    const diagList = (ctx.latestResult.diagnostics ?? [])
      .slice(0, 4)
      .map((d) => `- **${d.fileName}:${d.line}** (${d.category}): ${d.message}`)
      .join('\n');
    const traceNote = ctx.lastTraceStep
      ? `\n- **Last traced step (Line ${ctx.lastTraceStep.line}):** \`${ctx.lastTraceStep.statement}\` | Variables: \`${JSON.stringify(ctx.lastTraceStep.variables)}\``
      : '';
    const text = [
      `**Diagnostic Summary (${ctx.latestResult.fileName}):**`,
      diagList || `\`${ctx.latestResult.stderr.split('\n')[0]}\``,
      traceNote,
    ]
      .filter(Boolean)
      .join('\n');
    return {
      text,
      speechText: stripMarkdownForSpeech(text),
      source: 'static-analyzer',
    };
  }

  const text =
    ctx.mode === 'Hindi' || ctx.voiceLang === 'hi-IN'
      ? 'क्षमा करें, AI सेवा अभी उपलब्ध नहीं है। कृपया कुछ देर बाद पुनः प्रयास करें।'
      : ctx.mode === 'Hinglish'
      ? 'Sorry, AI service abhi available nahi hai. Thodi der baad Retry karein.'
      : 'The AI assistant service is currently unavailable. Please try again in a moment.';

  return {
    text,
    speechText: stripMarkdownForSpeech(text),
    source: 'static-analyzer',
  };
};

export const queryAIAssistant = async (ctx: AIRequestContext): Promise<AIResponse> => {
  const systemPrompt = buildSystemPrompt(ctx);
  const history = (ctx.history ?? []).slice(-8);

  // 1. Try server-side Netlify Function proxy first (keeps secrets off the browser)
  try {
    const proxyRes = await fetch('/.netlify/functions/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctx.signal,
      body: JSON.stringify({
        prompt: ctx.prompt,
        mode: ctx.mode,
        systemPrompt,
        history,
      }),
    });

    if (proxyRes.ok) {
      const data = (await proxyRes.json()) as { text?: string; provider?: 'gemini-server' | 'openai-server' };
      const reply = data.text?.trim();
      if (reply) {
        const proposals = extractFileProposals(reply);
        const firstCode = extractFirstCodeBlock(reply);
        return {
          text: reply,
          speechText: stripMarkdownForSpeech(reply),
          source: data.provider ?? 'gemini-server',
          suggestedCode: firstCode,
          suggestedLabel: ctx.activeFile ? `Apply to ${ctx.activeFile.name}` : undefined,
          fileProposals: proposals.length > 0 ? proposals : undefined,
        };
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    // Proxy unavailable in local `vite dev` or not configured — check BYOK key next
  }

  // 2. Try user-supplied browser Gemini key if provided
  const apiKey = ctx.geminiApiKey?.trim();
  if (apiKey) {
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    ctx.signal?.addEventListener('abort', onAbort);
    const timeout = setTimeout(() => controller.abort(), 20000);

    try {
      const contents = [
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content.slice(0, 4000) }],
        })),
        {
          role: 'user',
          parts: [{ text: `${systemPrompt}\n\nUser request: ${ctx.prompt}` }],
        },
      ];

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents,
            generationConfig: { temperature: 0.35, maxOutputTokens: 1400 },
          }),
        }
      );

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const reply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (reply) {
          const proposals = extractFileProposals(reply);
          const firstCode = extractFirstCodeBlock(reply);
          return {
            text: reply,
            speechText: stripMarkdownForSpeech(reply),
            source: 'gemini-browser',
            suggestedCode: firstCode,
            suggestedLabel: ctx.activeFile ? `Apply to ${ctx.activeFile.name}` : undefined,
            fileProposals: proposals.length > 0 ? proposals : undefined,
          };
        }
      }

      const fallback = runStaticFallback(ctx);
      return {
        ...fallback,
        errorNote: `Gemini API returned HTTP ${response.status}.`,
      };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError' && ctx.signal?.aborted) {
        throw err;
      }
      const fallback = runStaticFallback(ctx);
      return {
        ...fallback,
        errorNote: 'Gemini request timed out or failed offline.',
      };
    } finally {
      clearTimeout(timeout);
      ctx.signal?.removeEventListener('abort', onAbort);
    }
  }

  // 3. Honest static analyzer fallback
  return runStaticFallback(ctx);
};
