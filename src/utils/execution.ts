import type { DiagnosticItem, ExecutionRecord, WorkspaceFile } from '../types/workspace.ts';
import { detectLanguageByFilename } from './languages.ts';
import { parseDiagnostics } from './diagnostics.ts';
import { bundleWebProject } from './webBundler.ts';

const JS_TIMEOUT_MS = 3000;

const formatArg = (arg: unknown): string => {
  if (typeof arg === 'string') return arg;
  try {
    return JSON.stringify(arg, null, 2);
  } catch {
    return String(arg);
  }
};

export const runJavaScriptInWorker = (fileName: string, code: string): Promise<ExecutionRecord> => {
  const start = performance.now();
  const id = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return new Promise((resolve) => {
    const workerSource = `
      "use strict";
      const logs = [];
      const errs = [];
      const serialize = (val) => {
        if (typeof val === "string") return val;
        if (val === undefined) return "undefined";
        if (val === null) return "null";
        if (typeof val === "object") {
          try { return JSON.stringify(val); } catch { return String(val); }
        }
        return String(val);
      };
      const sandboxConsole = {
        log: (...args) => logs.push(args.map(serialize).join(" ")),
        info: (...args) => logs.push(args.map(serialize).join(" ")),
        warn: (...args) => errs.push("[warn] " + args.map(serialize).join(" ")),
        error: (...args) => errs.push("[error] " + args.map(serialize).join(" ")),
      };
      self.onmessage = (event) => {
        try {
          const fn = new Function("console", event.data.code);
          fn(sandboxConsole);
          self.postMessage({ ok: true, logs, errs });
        } catch (err) {
          errs.push(err && err.stack ? err.stack : String(err));
          self.postMessage({ ok: false, logs, errs });
        }
      };
    `;

    let blobUrl = '';
    let worker: Worker | null = null;
    let settled = false;

    const finish = (record: ExecutionRecord) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (worker) worker.terminate();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      resolve(record);
    };

    const timer = setTimeout(() => {
      finish({
        id,
        fileName,
        languageLabel: 'JavaScript',
        status: 'timeout',
        stdout: '',
        stderr: `Execution stopped after ${JS_TIMEOUT_MS}ms (possible infinite loop).`,
        diagnostics: [
          {
            id: `timeout-${Date.now()}`,
            fileName,
            line: 1,
            column: 1,
            severity: 'error',
            category: 'Timeout',
            message: `Execution exceeded ${JS_TIMEOUT_MS}ms limit`,
            raw: 'Timeout',
          },
        ],
        durationMs: Math.round(performance.now() - start),
        exitCode: 124,
        timestamp: Date.now(),
        runtimeSource: 'local-worker',
        note: 'Executed in isolated browser Web Worker.',
      });
    }, JS_TIMEOUT_MS);

    try {
      blobUrl = URL.createObjectURL(new Blob([workerSource], { type: 'application/javascript' }));
      worker = new Worker(blobUrl);
      worker.onmessage = (ev: MessageEvent<{ ok: boolean; logs: string[]; errs: string[] }>) => {
        const { ok, logs, errs } = ev.data;
        const stderr = errs.join('\n');
        finish({
          id,
          fileName,
          languageLabel: 'JavaScript',
          status: ok ? 'success' : 'error',
          stdout: logs.join('\n'),
          stderr,
          diagnostics: ok ? [] : parseDiagnostics(stderr, fileName, 'javascript'),
          durationMs: Math.round(performance.now() - start),
          exitCode: ok ? 0 : 1,
          timestamp: Date.now(),
          runtimeSource: 'local-worker',
          note: 'Executed in isolated browser Web Worker (no DOM or filesystem access).',
        });
      };
      worker.onerror = (ev) => {
        const msg = ev.message || 'Runtime error inside browser sandbox.';
        finish({
          id,
          fileName,
          languageLabel: 'JavaScript',
          status: 'error',
          stdout: '',
          stderr: msg,
          diagnostics: parseDiagnostics(msg, fileName, 'javascript'),
          durationMs: Math.round(performance.now() - start),
          exitCode: 1,
          timestamp: Date.now(),
          runtimeSource: 'local-worker',
          note: 'Executed in isolated browser Web Worker.',
        });
      };
      worker.postMessage({ code });
    } catch (err) {
      const msg = formatArg(err);
      finish({
        id,
        fileName,
        languageLabel: 'JavaScript',
        status: 'error',
        stdout: '',
        stderr: msg,
        diagnostics: parseDiagnostics(msg, fileName, 'javascript'),
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
        runtimeSource: 'local-worker',
      });
    }
  });
};

interface SandboxResult {
  provider?: string;
  compile?: { stdout?: string; stderr?: string; code?: number; output?: string };
  run?: { stdout?: string; stderr?: string; code?: number; output?: string; signal?: string | null };
  error?: string;
}

const CODAPI_SANDBOX_MAP: Record<string, string> = {
  java: 'java',
  python: 'python',
  c: 'cpp',
  cpp: 'cpp',
  sql: 'sqlite',
};

const gatherProjectFilesForExecution = (
  activeFile: WorkspaceFile,
  workspaceFiles: WorkspaceFile[],
  langId: string
): Array<{ name: string; content: string }> => {
  const extMatch = (f: WorkspaceFile) => {
    if (langId === 'java') return f.extension === '.java';
    if (langId === 'python') return f.extension === '.py';
    if (langId === 'c') return f.extension === '.c' || f.extension === '.h';
    if (langId === 'cpp') return f.extension === '.cpp' || f.extension === '.hpp' || f.extension === '.h';
    return f.id === activeFile.id;
  };

  const peers = workspaceFiles.filter((f) => f.id !== activeFile.id && extMatch(f));
  return [activeFile, ...peers].map((f) => ({
    name: f.name,
    content: f.content,
  }));
};

const executeViaRemoteSandbox = async (
  activeFile: WorkspaceFile,
  workspaceFiles: WorkspaceFile[],
  stdin: string,
  langId: string,
  langLabel: string,
  signal?: AbortSignal
): Promise<ExecutionRecord> => {
  const start = performance.now();
  const id = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const payloadFiles = gatherProjectFilesForExecution(activeFile, workspaceFiles, langId);
  const sandbox = CODAPI_SANDBOX_MAP[langId];

  try {
    let data: SandboxResult | null = null;
    const response = await fetch('/.netlify/functions/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ language: langId, files: payloadFiles, stdin }),
    });

    if (response.ok) {
      data = (await response.json()) as SandboxResult;
    } else if (response.status === 404 && sandbox) {
      // Local Vite dev fallback (no Netlify Functions server running) -> call Codapi / Godbolt directly
      if ((langId === 'c' || langId === 'cpp') && stdin.trim().length > 0 && payloadFiles.length === 1) {
        const compilerId = langId === 'c' ? 'cg141' : 'g141';
        const gRes = await fetch(`https://godbolt.org/api/compiler/${compilerId}/compile`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          signal,
          body: JSON.stringify({
            source: payloadFiles[0].content,
            options: { compilerOptions: { executorRequest: true }, executeParameters: { stdin } },
          }),
        });
        if (gRes.ok) {
          const g = (await gRes.json()) as {
            code: number;
            didExecute?: boolean;
            stdout?: Array<{ text: string }>;
            stderr?: Array<{ text: string }>;
            buildResult?: { code: number; stderr?: Array<{ text: string }> };
          };
          data = {
            provider: 'godbolt',
            compile: g.didExecute
              ? { code: 0, stderr: '' }
              : { code: g.buildResult?.code ?? 1, stderr: (g.buildResult?.stderr ?? []).map((l) => l.text).join('\n') },
            run: {
              code: g.code,
              stdout: (g.stdout ?? []).map((l) => l.text).join('\n'),
              stderr: (g.stderr ?? []).map((l) => l.text).join('\n'),
            },
          };
        }
      }

      if (!data) {
        const codapiFiles: Record<string, string> = {};
        payloadFiles.forEach((f, idx) => {
          codapiFiles[idx === 0 ? '' : f.name] = f.content;
        });
        const cRes = await fetch('https://api.codapi.org/v1/exec', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal,
          body: JSON.stringify({ sandbox, command: 'run', files: codapiFiles }),
        });
        if (!cRes.ok) {
          return {
            id,
            fileName: activeFile.name,
            languageLabel: langLabel,
            status: 'error',
            stdout: '',
            stderr: `Execution service is temporarily unavailable (HTTP ${cRes.status}).`,
            diagnostics: [],
            durationMs: Math.round(performance.now() - start),
            exitCode: 1,
            timestamp: Date.now(),
            runtimeSource: 'remote-sandbox',
            note: 'Please retry in a moment.',
          };
        }
        const c = (await cRes.json()) as { ok: boolean; stdout?: string; stderr?: string };
        data = {
          provider: 'codapi',
          run: { code: c.ok ? 0 : 1, stdout: c.stdout ?? '', stderr: c.stderr ?? '' },
        };
      }
    } else {
      const errText = await response.text();
      return {
        id,
        fileName: activeFile.name,
        languageLabel: langLabel,
        status: 'error',
        stdout: '',
        stderr: `Execution service unavailable (HTTP ${response.status}). ${errText.slice(0, 180)}`,
        diagnostics: [],
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
        runtimeSource: 'remote-sandbox',
      };
    }

    if (!data || data.error) {
      const errMsg = data?.error || 'Execution service returned an empty response.';
      return {
        id,
        fileName: activeFile.name,
        languageLabel: langLabel,
        status: 'error',
        stdout: '',
        stderr: errMsg,
        diagnostics: parseDiagnostics(errMsg, activeFile.name, langId),
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
        runtimeSource: 'remote-sandbox',
      };
    }

    const compileErr = data.compile?.stderr?.trim() || '';
    const compileOut = data.compile?.stdout?.trim() || '';
    const compileFailed = Boolean(data.compile && data.compile.code !== 0);

    const runOut = data.run?.stdout ?? '';
    const runErr = data.run?.stderr ?? '';
    const exitCode = compileFailed ? data.compile?.code ?? 1 : data.run?.code ?? 0;

    const combinedErr = [compileErr, runErr].filter(Boolean).join('\n');
    const diagnostics: DiagnosticItem[] = combinedErr
      ? parseDiagnostics(combinedErr, activeFile.name, langId)
      : [];

    const hasError = compileFailed || exitCode !== 0 || Boolean(runErr && !runOut);
    const stdinNote =
      stdin.trim() && data.provider === 'codapi' && (langId === 'java' || langId === 'python')
        ? ' Note: Standard input (stdin) requires a custom PISTON_API_URL runtime on this host.'
        : '';
    const fileSummary =
      payloadFiles.length > 1
        ? `Compiled ${payloadFiles.length} ${langLabel} files (${payloadFiles.map((f) => f.name).join(', ')}).${stdinNote}`
        : `Executed in isolated ${langLabel} sandbox.${stdinNote}`;

    return {
      id,
      fileName: activeFile.name,
      languageLabel: langLabel,
      status: hasError ? 'error' : 'success',
      stdout: runOut.replace(/\n$/, ''),
      stderr: combinedErr,
      compileOutput: compileOut || compileErr || undefined,
      diagnostics,
      durationMs: Math.round(performance.now() - start),
      exitCode,
      timestamp: Date.now(),
      runtimeSource: 'remote-sandbox',
      note: fileSummary,
    };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    return {
      id,
      fileName: activeFile.name,
      languageLabel: langLabel,
      status: aborted ? 'timeout' : 'error',
      stdout: '',
      stderr: aborted
        ? 'Execution cancelled by user.'
        : `Could not reach execution sandbox (${err instanceof Error ? err.message : String(err)}).`,
      diagnostics: [],
      durationMs: Math.round(performance.now() - start),
      exitCode: 1,
      timestamp: Date.now(),
      runtimeSource: 'remote-sandbox',
    };
  }
};

export const executeWorkspaceFile = async (
  file: WorkspaceFile,
  workspaceFiles: WorkspaceFile[] = [file],
  stdin = '',
  signal?: AbortSignal
): Promise<ExecutionRecord> => {
  const start = performance.now();
  const lang = detectLanguageByFilename(file.name);
  const id = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  // 1. HTML (with automatic multi-file CSS & JS bundling)
  if (lang.id === 'html') {
    const bundled = bundleWebProject(file, workspaceFiles);
    const linkedNote =
      bundled.linkedFiles.length > 0
        ? `Bundled ${file.name} with ${bundled.linkedFiles.join(', ')}.`
        : 'Rendered in sandboxed iframe (allow-scripts only).';
    return {
      id,
      fileName: file.name,
      languageLabel: 'HTML / Web',
      status: 'preview',
      stdout: linkedNote,
      stderr: '',
      diagnostics: bundled.diagnostics,
      durationMs: Math.round(performance.now() - start),
      exitCode: 0,
      previewHtml: bundled.html,
      previewKind: 'html',
      timestamp: Date.now(),
      runtimeSource: 'browser-preview',
      note: linkedNote,
    };
  }

  // 2. CSS: if workspace has an HTML file (e.g. index.html), preview the linked web page!
  if (lang.id === 'css') {
    const htmlEntry =
      workspaceFiles.find((f) => f.name.toLowerCase() === 'index.html') ||
      workspaceFiles.find((f) => f.extension === '.html');
    if (htmlEntry) {
      const bundled = bundleWebProject(htmlEntry, workspaceFiles);
      return {
        id,
        fileName: htmlEntry.name,
        languageLabel: 'CSS + HTML Preview',
        status: 'preview',
        stdout: `Previewed ${htmlEntry.name} with ${file.name}${bundled.linkedFiles.length > 1 ? ` (+${bundled.linkedFiles.length - 1} linked)` : ''}.`,
        stderr: '',
        diagnostics: bundled.diagnostics,
        durationMs: Math.round(performance.now() - start),
        exitCode: 0,
        previewHtml: bundled.html,
        previewKind: 'html',
        timestamp: Date.now(),
        runtimeSource: 'browser-preview',
        note: `Auto-linked ${file.name} into ${htmlEntry.name} preview.`,
      };
    }
  }

  // 3. JavaScript: run in isolated browser Web Worker
  if (lang.id === 'javascript') {
    return runJavaScriptInWorker(file.name, file.content);
  }

  // 4. Real multi-file sandboxed compilation/execution for Java, Python, C, C++, SQL (SQLite)
  if (lang.id === 'java' || lang.id === 'python' || lang.id === 'c' || lang.id === 'cpp' || lang.id === 'sql') {
    return executeViaRemoteSandbox(file, workspaceFiles, stdin, lang.id, lang.label, signal);
  }

  if (lang.id === 'markdown') {
    return {
      id,
      fileName: file.name,
      languageLabel: 'Markdown',
      status: 'preview',
      stdout: 'Markdown preview generated locally.',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      exitCode: 0,
      previewHtml: file.content,
      previewKind: 'markdown',
      timestamp: Date.now(),
      runtimeSource: 'browser-preview',
      note: 'Safe plain-HTML Markdown preview',
    };
  }

  if (lang.id === 'csv') {
    return {
      id,
      fileName: file.name,
      languageLabel: 'CSV',
      status: 'preview',
      stdout: 'CSV table preview rendered locally.',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      exitCode: 0,
      previewHtml: file.content,
      previewKind: 'csv',
      timestamp: Date.now(),
      runtimeSource: 'browser-preview',
      note: 'Read-only CSV preview',
    };
  }

  if (lang.id === 'json' || lang.id === 'ipynb') {
    try {
      const parsed: unknown = JSON.parse(file.content);
      const summary =
        Array.isArray(parsed)
          ? `Valid ${lang.label}. Root is an array with ${parsed.length} item(s).`
          : parsed && typeof parsed === 'object'
          ? `Valid ${lang.label}. Root keys (${Object.keys(parsed as Record<string, unknown>).length}): ${Object.keys(parsed as Record<string, unknown>).slice(0, 12).join(', ')}`
          : `Valid ${lang.label} primitive value (${typeof parsed}).`;
      return {
        id,
        fileName: file.name,
        languageLabel: lang.label,
        status: 'success',
        stdout: summary,
        stderr: '',
        durationMs: Math.round(performance.now() - start),
        exitCode: 0,
        timestamp: Date.now(),
        runtimeSource: 'local-validator',
        note: 'Validated locally with JSON.parse.',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        id,
        fileName: file.name,
        languageLabel: lang.label,
        status: 'error',
        stdout: '',
        stderr: msg,
        diagnostics: parseDiagnostics(msg, file.name, lang.id),
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
        runtimeSource: 'local-validator',
        note: 'JSON syntax validation failed.',
      };
    }
  }

  return {
    id,
    fileName: file.name,
    languageLabel: lang.label,
    status: 'unsupported',
    stdout: '',
    stderr: '',
    durationMs: Math.round(performance.now() - start),
    exitCode: null,
    timestamp: Date.now(),
    note: `${lang.label} (${file.extension || 'no extension'}) is an editor/config file and is not directly executable.`,
  };
};
