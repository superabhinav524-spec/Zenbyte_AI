import { ExecutionRecord, WorkspaceFile } from '../types/workspace';
import { detectLanguageByFilename } from './languages';
import { runJavaSubset } from './javaRunner';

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
        durationMs: Math.round(performance.now() - start),
        exitCode: 124,
        timestamp: Date.now(),
        note: 'Executed in isolated browser Web Worker.',
      });
    }, JS_TIMEOUT_MS);

    try {
      blobUrl = URL.createObjectURL(new Blob([workerSource], { type: 'application/javascript' }));
      worker = new Worker(blobUrl);
      worker.onmessage = (ev: MessageEvent<{ ok: boolean; logs: string[]; errs: string[] }>) => {
        const { ok, logs, errs } = ev.data;
        finish({
          id,
          fileName,
          languageLabel: 'JavaScript',
          status: ok ? 'success' : 'error',
          stdout: logs.join('\n'),
          stderr: errs.join('\n'),
          durationMs: Math.round(performance.now() - start),
          exitCode: ok ? 0 : 1,
          timestamp: Date.now(),
          note: 'Executed in isolated browser Web Worker (no DOM or filesystem access).',
        });
      };
      worker.onerror = (ev) => {
        finish({
          id,
          fileName,
          languageLabel: 'JavaScript',
          status: 'error',
          stdout: '',
          stderr: ev.message || 'Runtime error inside browser sandbox.',
          durationMs: Math.round(performance.now() - start),
          exitCode: 1,
          timestamp: Date.now(),
          note: 'Executed in isolated browser Web Worker.',
        });
      };
      worker.postMessage({ code });
    } catch (err) {
      finish({
        id,
        fileName,
        languageLabel: 'JavaScript',
        status: 'error',
        stdout: '',
        stderr: formatArg(err),
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
      });
    }
  });
};

export const executeWorkspaceFile = async (file: WorkspaceFile): Promise<ExecutionRecord> => {
  const start = performance.now();
  const lang = detectLanguageByFilename(file.name);
  const id = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  if (lang.id === 'javascript') {
    return runJavaScriptInWorker(file.name, file.content);
  }

  if (lang.id === 'java') {
    return runJavaSubset(file.name, file.content);
  }

  if (lang.id === 'html') {
    return {
      id,
      fileName: file.name,
      languageLabel: 'HTML',
      status: 'preview',
      stdout: 'Live preview rendered in a sandboxed iframe (allow-scripts only; no parent origin access).',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      exitCode: 0,
      previewHtml: file.content,
      previewKind: 'html',
      timestamp: Date.now(),
      note: 'Sandboxed browser preview',
    };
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
        note: 'Validated locally with JSON.parse.',
      };
    } catch (err) {
      return {
        id,
        fileName: file.name,
        languageLabel: lang.label,
        status: 'error',
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        durationMs: Math.round(performance.now() - start),
        exitCode: 1,
        timestamp: Date.now(),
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
    note: `Execution for ${lang.label} (${file.extension || 'no extension'}) is not enabled in Milestone 1. Syntax editing, file management, and export work normally. Arbitrary server-side code execution requires a properly isolated runtime.`,
  };
};
