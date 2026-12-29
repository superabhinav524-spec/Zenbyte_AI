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

interface PistonResult {
  compile?: { stdout?: string; stderr?: string; code?: number; output?: string };
  run?: { stdout?: string; stderr?: string; code?: number; output?: string; signal?: string | null };
  error?: string;
}

const REMOTE_SANDBOX_LANGUAGES: Record<string, { language: string; version: string }> = {
  java: { language: 'java', version: '15.0.2' },
  python: { language: 'python', version: '3.10.0' },
  c: { language: 'c', version: '10.2.0' },
  cpp: { language: 'c++', version: '10.2.0' },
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

  // Entry file MUST be first for Piston multi-file compilation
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
  const spec = REMOTE_SANDBOX_LANGUAGES[langId];

  try {
    let response = await fetch('/.netlify/functions/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({ language: langId, files: payloadFiles, stdin }),
    });

    // If running locally via `vite dev` without `netlify dev`, /.netlify/functions/execute returns 404
    if (response.status === 404 && spec) {
      response = await fetch('https://emkc.org/api/v2/piston/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          language: spec.language,
          version: spec.version,
          files: payloadFiles,
          stdin,
          compile_timeout: 10000,
          run_timeout: 5000,
        }),
      });
    }

    if (!response.ok) {
      const errText = await response.text();
      return {
        id,
        fileName: activeFile.name,
        languageLabel: langLabel,
        status: 'error',
        stdout: '',
        stderr: `Sandbox execution service unavailable (HTTP ${response.status}). ${errText.slice(0, 220)}`,
        diagnostics: [],
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
        runtimeSource: 'remote-sandbox',
        note: 'Remote sandbox error. Check network connection or PISTON_API_URL configuration.',
      };
    }

    const data = (await response.json()) as PistonResult;
    if (data.error) {
      return {
        id,
        fileName: activeFile.name,
        languageLabel: langLabel,
        status: 'error',
        stdout: '',
        stderr: data.error,
        diagnostics: parseDiagnostics(data.error, activeFile.name, langId),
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
    const fileSummary =
      payloadFiles.length > 1
        ? `Compiled ${payloadFiles.length} ${langLabel} files (${payloadFiles.map((f) => f.name).join(', ')}).`
        : `Executed in isolated ${langLabel} sandbox.`;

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
        : `Could not reach sandbox runtime (${err instanceof Error ? err.message : String(err)}).`,
      diagnostics: [],
      durationMs: Math.round(performance.now() - start),
      exitCode: 1,
      timestamp: Date.now(),
      runtimeSource: 'remote-sandbox',
      note: 'Remote sandbox execution requires internet access or a configured PISTON_API_URL.',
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

  // 4. Real multi-file sandboxed compilation/execution for Java, Python, C, C++
  if (lang.id === 'java' || lang.id === 'python' || lang.id === 'c' || lang.id === 'cpp') {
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
