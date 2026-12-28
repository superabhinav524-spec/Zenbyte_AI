import type { ExecutionRecord } from '../types/workspace.ts';

const MAX_ITERATIONS = 5000;

interface JavaMethod {
  name: string;
  params: string[];
  body: string;
}

const stripJavaComments = (source: string): string => {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
};

const findMatchingBrace = (text: string, openIdx: number): number => {
  let depth = 0;
  let inString: '"' | "'" | null = null;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    const prev = i > 0 ? text[i - 1] : '';
    if (inString) {
      if (ch === inString && prev !== '\\') inString = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
};

const splitTopLevelArgs = (raw: string): string[] => {
  const args: string[] = [];
  let current = '';
  let paren = 0;
  let bracket = 0;
  let brace = 0;
  let inStr: '"' | "'" | null = null;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const prev = i > 0 ? raw[i - 1] : '';
    if (inStr) {
      current += ch;
      if (ch === inStr && prev !== '\\') inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inStr = ch;
      current += ch;
      continue;
    }
    if (ch === '(') paren++;
    else if (ch === ')') paren--;
    else if (ch === '[') bracket++;
    else if (ch === ']') bracket--;
    else if (ch === '{') brace++;
    else if (ch === '}') brace--;
    else if (ch === ',' && paren === 0 && bracket === 0 && brace === 0) {
      args.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) args.push(current.trim());
  return args;
};

const extractMethods = (source: string): Record<string, JavaMethod> => {
  const methods: Record<string, JavaMethod> = {};
  const methodRe =
    /(?:public|private|protected)?\s*(?:static)?\s*(?:void|int|long|double|float|boolean|String|char|int\[\])\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g;

  let match: RegExpExecArray | null;
  while ((match = methodRe.exec(source)) !== null) {
    const name = match[1];
    const rawParams = match[2].trim();
    const openBraceIdx = match.index + match[0].length - 1;
    const closeBraceIdx = findMatchingBrace(source, openBraceIdx);
    if (closeBraceIdx === -1) continue;

    const params = rawParams
      ? splitTopLevelArgs(rawParams).map((p) => p.trim().split(/\s+/).pop()!.replace(/\[\]/g, ''))
      : [];

    methods[name] = {
      name,
      params,
      body: source.slice(openBraceIdx + 1, closeBraceIdx),
    };
  }
  return methods;
};

const translateJavaExprToJs = (expr: string): string => {
  return expr
    .replace(/new\s+StringBuilder\(([^)]*)\)\.reverse\(\)\.toString\(\)/g, 'String($1).split("").reverse().join("")')
    .replace(/Arrays\.toString\(([^)]+)\)/g, 'JSON.stringify($1)')
    .replace(/(\w+)\.equals\(([^)]+)\)/g, '($1 === $2)')
    .replace(/(\w+)\.length\(\)/g, '$1.length')
    .replace(/new\s+(?:int|long|double|float|boolean|String)\s*\[([^\]]+)\]/g, 'new Array($1).fill(0)')
    .replace(/^\s*\{([\s\S]*)\}\s*$/, '[$1]')
    .replace(/\(\s*(?:int|double|float|long)\s*\)/g, '');
};

const translateJavaBlockToJs = (body: string): string => {
  let code = body;

  // Replace System.out.println / print / printf
  code = code.replace(/System\.out\.println\s*\(/g, '__println(');
  code = code.replace(/System\.out\.print\s*\(/g, '__print(');
  code = code.replace(/System\.out\.printf\s*\(/g, '__printf(');

  // Replace enhanced for-each: for (int v : values) {
  code = code.replace(
    /for\s*\(\s*(?:final\s+)?[A-Za-z_][\w<>\[\]]*\s+([A-Za-z_]\w*)\s*:\s*([^)]+)\)/g,
    'for (let $1 of $2)'
  );

  // Replace array initializers: int[] arr = {1, 2, 3};
  code = code.replace(
    /\b(?:int|long|double|float|boolean|String|char)\s*\[\s*\]\s*([A-Za-z_]\w*)\s*=\s*\{([^}]*)\}\s*;/g,
    'let $1 = [$2];'
  );

  // Replace empty array declarations: int[] arr = new int[5];
  code = code.replace(
    /\b(?:int|long|double|float|boolean|String|char)\s*\[\s*\]\s*([A-Za-z_]\w*)\s*=\s*new\s+\w+\[([^\]]+)\]\s*;/g,
    'let $1 = new Array($2).fill(0);'
  );

  // Replace primitive/String variable declarations (including inside for loops)
  code = code.replace(
    /\b(?:final\s+)?(?:int|long|double|float|boolean|String|char)\s+/g,
    'let '
  );

  // Translate common Java standard helpers
  code = code.replace(/new\s+StringBuilder\(([^)]*)\)\.reverse\(\)\.toString\(\)/g, 'String($1).split("").reverse().join("")');
  code = code.replace(/Arrays\.toString\(([^)]+)\)/g, 'JSON.stringify($1)');
  code = code.replace(/([A-Za-z_]\w*)\.equals\(([^)]+)\)/g, '($1 === $2)');
  code = code.replace(/([A-Za-z_]\w*)\.length\(\)/g, '$1.length');
  code = code.replace(/\(\s*(?:int|double|float|long)\s*\)\s*/g, '');

  // Inject iteration guard into while/for loops
  code = code.replace(/(for\s*\([^)]*\)\s*\{|while\s*\([^)]*\)\s*\{)/g, '$1 __tick();');

  return code;
};

export const runJavaSubset = (fileName: string, rawSource: string): ExecutionRecord => {
  const start = performance.now();
  const id = `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  if (/\bScanner\b|\bBufferedReader\b/.test(rawSource)) {
    return {
      id,
      fileName,
      languageLabel: 'Java',
      status: 'unsupported',
      stdout: '',
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      exitCode: null,
      timestamp: Date.now(),
      note: 'Interactive stdin (Scanner / BufferedReader) is not supported in the browser Java subset runner. Replace input with variables (e.g. int a = 12; int b = 8;) and press Run.',
    };
  }

  const cleaned = stripJavaComments(rawSource);
  const methods = extractMethods(cleaned);
  const mainMethod = methods.main;

  if (!mainMethod) {
    return {
      id,
      fileName,
      languageLabel: 'Java',
      status: 'error',
      stdout: '',
      stderr: 'Error: Main method not found. Please define: public static void main(String[] args) { ... }',
      durationMs: Math.round(performance.now() - start),
      exitCode: 1,
      timestamp: Date.now(),
      note: 'Browser Java subset runner',
    };
  }

  const helperDefs = Object.values(methods)
    .filter((m) => m.name !== 'main')
    .map((m) => `function ${m.name}(${m.params.join(', ')}) {\n${translateJavaBlockToJs(m.body)}\n}`)
    .join('\n\n');

  const mainBodyJs = translateJavaBlockToJs(mainMethod.body);

  const outputChunks: string[] = [];
  let ticks = 0;

  const __tick = () => {
    ticks += 1;
    if (ticks > MAX_ITERATIONS) {
      throw new Error(`Execution stopped after ${MAX_ITERATIONS} loop iterations (possible infinite loop).`);
    }
  };

  const __println = (...args: unknown[]) => {
    outputChunks.push((args.length === 0 ? '' : args.map((a) => String(a)).join(' ')) + '\n');
  };

  const __print = (...args: unknown[]) => {
    outputChunks.push(args.map((a) => String(a)).join(' '));
  };

  const __printf = (fmt: string, ...args: unknown[]) => {
    let idx = 0;
    const formatted = String(fmt)
      .replace(/\\n/g, '\n')
      .replace(/%[sdif]/g, () => (idx < args.length ? String(args[idx++]) : ''));
    outputChunks.push(formatted);
  };

  try {
    // Integer division helper not needed for basic ints except Math.floor if used; keep standard JS eval
    const fullScript = `
      "use strict";
      ${helperDefs}
      ${mainBodyJs}
    `;
    const fn = new Function('__println', '__print', '__printf', '__tick', 'Math', fullScript);
    fn(__println, __print, __printf, __tick, Math);

    return {
      id,
      fileName,
      languageLabel: 'Java',
      status: 'success',
      stdout: outputChunks.join('').replace(/\n$/, ''),
      stderr: '',
      durationMs: Math.round(performance.now() - start),
      exitCode: 0,
      timestamp: Date.now(),
      note: 'Executed in browser Java subset runner (variables, loops, arrays, conditionals, static methods, System.out).',
    };
  } catch (err) {
    return {
      id,
      fileName,
      languageLabel: 'Java',
      status: 'error',
      stdout: outputChunks.join('').replace(/\n$/, ''),
      stderr: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - start),
      exitCode: 1,
      timestamp: Date.now(),
      note: 'Browser Java subset runner encountered an error. Note: only core Java syntax is supported in-browser.',
    };
  }
};

export { translateJavaExprToJs };
