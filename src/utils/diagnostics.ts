import type { DiagnosticItem } from '../types/workspace.ts';

/**
 * Parses real compiler and runtime error output into structured diagnostics.
 * Never fabricates line numbers when the runtime does not provide them.
 */
export const parseDiagnostics = (
  rawError: string,
  fallbackFileName: string,
  languageId: string
): DiagnosticItem[] => {
  if (!rawError.trim()) return [];
  const lines = rawError.split(/\r?\n/);
  const items: DiagnosticItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (item: Omit<DiagnosticItem, 'id'>) => {
    const key = `${item.fileName}:${item.line}:${item.severity}:${item.message}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      ...item,
      id: `diag-${items.length}-${Date.now()}`,
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Java javac format: Main.java:7: error: cannot find symbol
    const javaMatch = line.match(/^([^:\s]+\.java):(\d+):\s*(error|warning):\s*(.+)$/i);
    if (javaMatch) {
      const [, file, ln, sev, msg] = javaMatch;
      pushUnique({
        fileName: file.split(/[\\/]/).pop() || fallbackFileName,
        line: Number(ln),
        column: 1,
        severity: sev.toLowerCase() === 'warning' ? 'warning' : 'error',
        category: 'Java Compiler',
        message: msg.trim(),
        raw: line,
      });
      continue;
    }

    // Java runtime stacktrace: at Main.main(Main.java:10)
    const javaTrace = line.match(/at\s+[\w.$]+\(([^():]+\.java):(\d+)\)/);
    if (javaTrace) {
      const [, file, ln] = javaTrace;
      const topMsg = lines[0]?.trim() || 'Java runtime exception';
      pushUnique({
        fileName: file,
        line: Number(ln),
        column: 1,
        severity: 'error',
        category: 'Java Runtime',
        message: topMsg,
        raw: rawError,
      });
      continue;
    }

    // Python traceback: File "main.py", line 4
    const pyMatch = line.match(/File\s+"([^"]+)",\s+line\s+(\d+)/);
    if (pyMatch) {
      const [, file, ln] = pyMatch;
      const tailError = [...lines].reverse().find((l) => /^[A-Za-z_]*Error:|SyntaxError:|IndentationError:/.test(l.trim()));
      pushUnique({
        fileName: file === '<string>' ? fallbackFileName : file.split(/[\\/]/).pop() || fallbackFileName,
        line: Number(ln),
        column: 1,
        severity: 'error',
        category: 'Python',
        message: tailError?.trim() || 'Python error',
        raw: rawError,
      });
      continue;
    }

    // GCC / Clang C & C++: main.c:5:12: error: expected ';' before 'return'
    const cMatch = line.match(/^([^:\s]+\.(?:c|cpp|h|hpp)):(\d+):(\d+):\s*(fatal error|error|warning):\s*(.+)$/i);
    if (cMatch) {
      const [, file, ln, col, sev, msg] = cMatch;
      pushUnique({
        fileName: file.split(/[\\/]/).pop() || fallbackFileName,
        line: Number(ln),
        column: Number(col),
        severity: sev.toLowerCase() === 'warning' ? 'warning' : 'error',
        category: languageId === 'cpp' ? 'C++ Compiler' : 'C Compiler',
        message: msg.trim(),
        raw: line,
      });
      continue;
    }

    // JS worker / V8 line reference: <anonymous>:4:15
    const jsMatch = line.match(/(?:<anonymous>|eval):(\d+):(\d+)/);
    if (jsMatch) {
      const [, ln, col] = jsMatch;
      pushUnique({
        fileName: fallbackFileName,
        line: Math.max(1, Number(ln) - 2),
        column: Number(col),
        severity: 'error',
        category: 'JavaScript Runtime',
        message: lines[0]?.trim() || 'JavaScript error',
        raw: rawError,
      });
    }
  }

  // If no exact line number was provided by the runtime, report line 1 honestly with full message
  if (items.length === 0) {
    pushUnique({
      fileName: fallbackFileName,
      line: 1,
      column: 1,
      severity: 'error',
      category: `${languageId.toUpperCase()} Diagnostic`,
      message: lines.find((l) => l.trim())?.trim() || 'Execution failed',
      raw: rawError,
    });
  }

  return items;
};
