import type { FlowEventType, FlowStep, FlowTraceResult } from '../types/workspace.ts';

const MAX_STEPS = 140;

const stringifyVal = (val: unknown): string => {
  if (val === undefined) return 'undefined';
  if (val === null) return 'null';
  if (typeof val === 'string') return `"${val}"`;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
};

const evaluateExpr = (expr: string, env: Record<string, unknown>): unknown => {
  const keys = Object.keys(env);
  const values = keys.map((k) => env[k]);
  const fn = new Function(...keys, `"use strict"; return (${expr});`);
  return fn(...values);
};

class TraceRecorder {
  steps: FlowStep[] = [];
  warnings: string[] = [];
  output: string[] = [];
  env: Record<string, unknown> = {};
  callStack: string[] = ['main'];
  fileName: string;
  private prevSnap: Record<string, string> = {};

  constructor(fileName: string) {
    this.fileName = fileName;
  }

  snapshotEnv(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.env)) {
      out[k] = stringifyVal(v);
    }
    return out;
  }

  record(
    line: number,
    eventType: FlowEventType,
    statement: string,
    explanation: string,
    iteration?: { label: string; value: number }
  ) {
    if (this.steps.length >= MAX_STEPS) return;
    const currSnap = this.snapshotEnv();
    const changedVars = Object.keys(currSnap).filter((k) => currSnap[k] !== this.prevSnap[k]);
    this.steps.push({
      index: this.steps.length,
      fileName: this.fileName,
      line,
      eventType,
      statement,
      explanation,
      variables: currSnap,
      prevVariables: { ...this.prevSnap },
      changedVars,
      outputSoFar: [...this.output],
      callStack: [...this.callStack],
      iteration,
    });
    this.prevSnap = currSnap;
  }
}

const traceBraceLanguage = (
  source: string,
  lang: 'javascript' | 'java' | 'c' | 'cpp',
  fileName: string
): FlowTraceResult => {
  const lines = source.split(/\r?\n/);
  const rec = new TraceRecorder(fileName);

  const firstCodeLine = Math.max(
    1,
    lines.findIndex((l) => l.trim() && !l.trim().startsWith('//')) + 1
  );
  rec.record(firstCodeLine, 'start', `Start ${fileName}`, `Program execution begins in ${fileName}.`);

  const findMatchingBrace = (startIdx: number): number => {
    let depth = 0;
    for (let i = startIdx; i < lines.length; i++) {
      for (const ch of lines[i]) {
        if (ch === '{') depth++;
        if (ch === '}') {
          depth--;
          if (depth === 0) return i;
        }
      }
    }
    return -1;
  };

  const normalizeExpr = (expr: string): string => {
    if (lang === 'java' || lang === 'c' || lang === 'cpp') {
      return expr
        .replace(/(\w+)\.length\(\)/g, '$1.length')
        .replace(/^\s*\{([\s\S]*)\}\s*$/, '[$1]')
        .replace(/\(\s*(?:int|double|float|long)\s*\)/g, '');
    }
    return expr;
  };

  const executeStatement = (
    raw: string,
    lineNum: number,
    iter?: { label: string; value: number }
  ) => {
    const stmt = raw.trim().replace(/;$/, '').trim();
    if (
      !stmt ||
      stmt.startsWith('//') ||
      stmt.startsWith('#include') ||
      stmt.startsWith('import ') ||
      stmt.startsWith('package ') ||
      stmt === '}' ||
      stmt === '{'
    ) {
      return;
    }

    if (/^return\b/.test(stmt)) {
      rec.record(lineNum, 'return', stmt, `Function returns (${stmt}).`, iter);
      return;
    }

    const jsLog = stmt.match(/^console\.log\((.*)\)$/);
    const javaLog = stmt.match(/^System\.out\.println\((.*)\)$/);
    const cPrintf = stmt.match(/^printf\((.*)\)$/);
    const cppCout = stmt.match(/^(?:std::)?cout\s*<<\s*(.+)$/);

    if (jsLog || javaLog) {
      const inner = (jsLog ?? javaLog)![1];
      try {
        const args = evaluateExpr(`[${normalizeExpr(inner)}]`, rec.env) as unknown[];
        const rendered = args
          .map((a) => (typeof a === 'string' ? a : stringifyVal(a)))
          .join(' ');
        rec.output.push(rendered);
        rec.record(lineNum, 'output', stmt, `Printed "${rendered}" to standard output.`, iter);
      } catch (err) {
        rec.record(lineNum, 'error', stmt, `Runtime evaluation error: ${String(err)}`, iter);
      }
      return;
    }

    if (cPrintf) {
      try {
        const args = evaluateExpr(`[${cPrintf[1]}]`, rec.env) as unknown[];
        let fmt = String(args[0] ?? '').replace(/\\n/g, '');
        let idx = 1;
        fmt = fmt.replace(/%[sdif]/g, () => (idx < args.length ? String(args[idx++]) : ''));
        rec.output.push(fmt);
        rec.record(lineNum, 'output', stmt, `Printed "${fmt}" to standard output.`, iter);
      } catch (err) {
        rec.record(lineNum, 'error', stmt, `printf error: ${String(err)}`, iter);
      }
      return;
    }

    if (cppCout) {
      try {
        const parts = cppCout[1]
          .split('<<')
          .map((p) => p.trim())
          .filter((p) => p && p !== 'std::endl' && p !== 'endl');
        const rendered = parts
          .map((p) => String(evaluateExpr(normalizeExpr(p), rec.env)))
          .join('');
        rec.output.push(rendered);
        rec.record(lineNum, 'output', stmt, `Printed "${rendered}" to standard output.`, iter);
      } catch (err) {
        rec.record(lineNum, 'error', stmt, `cout error: ${String(err)}`, iter);
      }
      return;
    }

    const declMatch = stmt.match(
      /^(?:let|const|var|int|long|double|float|boolean|bool|String|char|auto|std::vector<\w+>|(?:int|String|double)\[\])\s+([A-Za-z_$][\w$]*)\s*=\s*(.+)$/
    );
    if (declMatch) {
      const [, name, rawExpr] = declMatch;
      try {
        const val = evaluateExpr(normalizeExpr(rawExpr), rec.env);
        rec.env[name] = val;
        rec.record(lineNum, 'var_create', stmt, `Created ${name} = ${stringifyVal(val)}.`, iter);
      } catch (err) {
        rec.record(lineNum, 'error', stmt, `Could not evaluate "${rawExpr}": ${String(err)}`, iter);
      }
      return;
    }

    const pushMatch = stmt.match(/^([A-Za-z_$][\w$]*)\.push\((.+)\)$/);
    if (pushMatch) {
      const [, name, expr] = pushMatch;
      if (Array.isArray(rec.env[name])) {
        const val = evaluateExpr(expr, rec.env);
        (rec.env[name] as unknown[]).push(val);
        rec.record(lineNum, 'var_update', stmt, `Pushed ${stringifyVal(val)} into ${name}.`, iter);
      }
      return;
    }

    const compMatch = stmt.match(/^([A-Za-z_$][\w$]*)\s*([+\-*])=\s*(.+)$/);
    if (compMatch) {
      const [, name, op, expr] = compMatch;
      try {
        const rhs = Number(evaluateExpr(normalizeExpr(expr), rec.env));
        const curr = Number(rec.env[name] ?? 0);
        const next = op === '+' ? curr + rhs : op === '-' ? curr - rhs : curr * rhs;
        rec.env[name] = next;
        rec.record(lineNum, 'var_update', stmt, `Updated ${name}: ${curr} ${op}= ${rhs} -> ${next}.`, iter);
      } catch (err) {
        rec.record(lineNum, 'error', stmt, `Evaluation error: ${String(err)}`, iter);
      }
      return;
    }

    const incMatch = stmt.match(/^([A-Za-z_$][\w$]*)(\+\+|--)$/);
    if (incMatch) {
      const [, name, op] = incMatch;
      const curr = Number(rec.env[name] ?? 0);
      const next = op === '++' ? curr + 1 : curr - 1;
      rec.env[name] = next;
      rec.record(lineNum, 'var_update', stmt, `${op === '++' ? 'Incremented' : 'Decremented'} ${name} to ${next}.`, iter);
      return;
    }

    const assignMatch = stmt.match(/^([A-Za-z_$][\w$]*)\s*=\s*(.+)$/);
    if (assignMatch) {
      const [, name, expr] = assignMatch;
      try {
        const next = evaluateExpr(normalizeExpr(expr), rec.env);
        rec.env[name] = next;
        rec.record(lineNum, 'var_update', stmt, `Updated ${name} = ${stringifyVal(next)}.`, iter);
      } catch (err) {
        rec.record(lineNum, 'error', stmt, `Evaluation error: ${String(err)}`, iter);
      }
    }
  };

  const runBlock = (startIdx: number, endIdx: number, iter?: { label: string; value: number }) => {
    let i = startIdx;
    while (i <= endIdx && rec.steps.length < MAX_STEPS) {
      const trimmed = lines[i].trim();
      const lineNum = i + 1;

      if (!trimmed || trimmed.startsWith('//') || trimmed === '}') {
        i++;
        continue;
      }

      if (
        /^(?:public\s+)?class\s+\w+\s*\{$/.test(trimmed) ||
        /^(?:public\s+static\s+)?(?:void|int)\s+main\s*\([^)]*\)\s*\{$/.test(trimmed)
      ) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx !== -1) {
          runBlock(i + 1, closeIdx - 1, iter);
          i = closeIdx + 1;
          continue;
        }
      }

      const forEachMatch = trimmed.match(
        /^for\s*\(\s*(?:let|const|var|int|long|double|float|String|auto)\s+([A-Za-z_$][\w$]*)\s*:\s*([^)]+)\)\s*\{$/
      );
      if (forEachMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) break;
        const [, varName, arrExpr] = forEachMatch;
        const list = evaluateExpr(normalizeExpr(arrExpr), rec.env);
        if (Array.isArray(list)) {
          for (let idx = 0; idx < list.length && idx < 40 && rec.steps.length < MAX_STEPS; idx++) {
            rec.env[varName] = list[idx];
            rec.record(lineNum, 'loop', trimmed, `Loop item ${varName} = ${stringifyVal(list[idx])}.`, {
              label: varName,
              value: idx,
            });
            runBlock(i + 1, closeIdx - 1, { label: varName, value: idx });
          }
        }
        i = closeIdx + 1;
        continue;
      }

      const forMatch = trimmed.match(
        /^for\s*\(\s*(?:let|var|int|long|double)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;]+);\s*([^;]+);\s*([^)]+)\)\s*\{$/
      );
      if (forMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) break;
        const [, varName, initExpr, condExpr, stepExpr] = forMatch;
        rec.env[varName] = evaluateExpr(normalizeExpr(initExpr), rec.env);
        rec.record(lineNum, 'loop', trimmed, `Entered for-loop with ${varName} = ${stringifyVal(rec.env[varName])}.`);

        let guard = 0;
        while (guard < 40 && rec.steps.length < MAX_STEPS) {
          const ok = Boolean(evaluateExpr(normalizeExpr(condExpr), rec.env));
          if (!ok) {
            rec.record(lineNum, 'condition', trimmed, `Condition "${condExpr}" is false — exiting loop.`);
            break;
          }
          const iterInfo = { label: varName, value: Number(rec.env[varName]) };
          runBlock(i + 1, closeIdx - 1, iterInfo);

          const stepTrim = stepExpr.trim();
          const incM = stepTrim.match(/^([A-Za-z_$][\w$]*)(\+\+|--)$/);
          const addM = stepTrim.match(/^([A-Za-z_$][\w$]*)\s*\+=\s*(.+)$/);
          if (incM) {
            rec.env[incM[1]] = Number(rec.env[incM[1]]) + (incM[2] === '++' ? 1 : -1);
          } else if (addM) {
            rec.env[addM[1]] = Number(rec.env[addM[1]]) + Number(evaluateExpr(addM[2], rec.env));
          } else {
            break;
          }
          rec.record(lineNum, 'var_update', stepTrim, `Loop update: ${varName} = ${stringifyVal(rec.env[varName])}.`);
          guard++;
        }
        i = closeIdx + 1;
        continue;
      }

      const ifMatch = trimmed.match(/^if\s*\((.+)\)\s*\{$/);
      if (ifMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) break;
        const cond = Boolean(evaluateExpr(normalizeExpr(ifMatch[1]), rec.env));
        rec.record(lineNum, 'condition', trimmed, `Condition "${ifMatch[1]}" evaluated to ${cond}.`, iter);
        if (cond) runBlock(i + 1, closeIdx - 1, iter);
        i = closeIdx + 1;
        continue;
      }

      const whileMatch = trimmed.match(/^while\s*\((.+)\)\s*\{$/);
      if (whileMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) break;
        let guard = 0;
        while (guard < 40 && rec.steps.length < MAX_STEPS) {
          const cond = Boolean(evaluateExpr(normalizeExpr(whileMatch[1]), rec.env));
          rec.record(lineNum, 'condition', trimmed, `While "${whileMatch[1]}" is ${cond}.`);
          if (!cond) break;
          runBlock(i + 1, closeIdx - 1, { label: 'iteration', value: guard });
          guard++;
        }
        i = closeIdx + 1;
        continue;
      }

      executeStatement(trimmed, lineNum, iter);
      i++;
    }
  };

  runBlock(0, lines.length - 1);
  const lastLine = Math.max(1, lines.length);
  rec.record(lastLine, 'complete', `End ${fileName}`, 'Program finished.');

  return { supported: true, steps: rec.steps, warnings: rec.warnings };
};

const tracePython = (source: string, fileName: string): FlowTraceResult => {
  const lines = source.split(/\r?\n/);
  const rec = new TraceRecorder(fileName);

  const firstCodeLine = Math.max(
    1,
    lines.findIndex((l) => l.trim() && !l.trim().startsWith('#')) + 1
  );
  rec.record(firstCodeLine, 'start', `Start ${fileName}`, `Program execution begins in ${fileName}.`);

  const getIndent = (line: string): number => line.match(/^\s*/)?.[0].length ?? 0;

  const findBlockEnd = (headerIdx: number): number => {
    const baseIndent = getIndent(lines[headerIdx]);
    let last = headerIdx;
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t || t.startsWith('#')) continue;
      if (getIndent(lines[i]) <= baseIndent) break;
      last = i;
    }
    return last;
  };

  const evalPy = (expr: string): unknown => {
    const jsExpr = expr
      .replace(/\bTrue\b/g, 'true')
      .replace(/\bFalse\b/g, 'false')
      .replace(/\bNone\b/g, 'null')
      .replace(/\band\b/g, '&&')
      .replace(/\bor\b/g, '||')
      .replace(/\bnot\s+/g, '!')
      .replace(/(\w+)\s*\/\/\s*(\w+)/g, 'Math.floor($1 / $2)')
      .replace(/\blen\(([^)]+)\)/g, '($1).length');
    return evaluateExpr(jsExpr, rec.env);
  };

  const expandRange = (argsRaw: string): number[] => {
    const args = argsRaw.split(',').map((a) => Number(evalPy(a.trim())));
    let start = 0;
    let stop = 0;
    let step = 1;
    if (args.length === 1) stop = args[0];
    else if (args.length === 2) [start, stop] = args;
    else if (args.length >= 3) [start, stop, step] = args;
    const out: number[] = [];
    if (step > 0) {
      for (let v = start; v < stop && out.length < 40; v += step) out.push(v);
    }
    return out;
  };

  const runPyBlock = (startIdx: number, endIdx: number, iter?: { label: string; value: number }) => {
    let i = startIdx;
    while (i <= endIdx && rec.steps.length < MAX_STEPS) {
      const trimmed = lines[i].trim();
      const lineNum = i + 1;

      if (!trimmed || trimmed.startsWith('#')) {
        i++;
        continue;
      }

      if (/^if\s+__name__\s*==\s*['"]__main__['"]\s*:$/.test(trimmed) || /^def\s+main\s*\(\s*\)\s*:$/.test(trimmed)) {
        const bEnd = findBlockEnd(i);
        runPyBlock(i + 1, bEnd, iter);
        i = bEnd + 1;
        continue;
      }

      if (/^def\s+\w+/.test(trimmed)) {
        const bEnd = findBlockEnd(i);
        i = bEnd + 1;
        continue;
      }

      const forMatch = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/);
      if (forMatch) {
        const bEnd = findBlockEnd(i);
        const [, varName, iterExpr] = forMatch;
        const rangeMatch = iterExpr.trim().match(/^range\((.+)\)$/);
        const items = rangeMatch ? expandRange(rangeMatch[1]) : (evalPy(iterExpr) as unknown[]);

        if (Array.isArray(items)) {
          for (let idx = 0; idx < items.length && idx < 40 && rec.steps.length < MAX_STEPS; idx++) {
            rec.env[varName] = items[idx];
            rec.record(lineNum, 'loop', trimmed, `Loop iteration with ${varName} = ${stringifyVal(items[idx])}.`, {
              label: varName,
              value: idx,
            });
            runPyBlock(i + 1, bEnd, { label: varName, value: idx });
          }
        }
        i = bEnd + 1;
        continue;
      }

      const whileMatch = trimmed.match(/^while\s+(.+):$/);
      if (whileMatch) {
        const bEnd = findBlockEnd(i);
        let guard = 0;
        while (guard < 40 && rec.steps.length < MAX_STEPS) {
          const cond = Boolean(evalPy(whileMatch[1]));
          rec.record(lineNum, 'condition', trimmed, `While "${whileMatch[1]}" is ${cond}.`);
          if (!cond) break;
          runPyBlock(i + 1, bEnd, { label: 'iteration', value: guard });
          guard++;
        }
        i = bEnd + 1;
        continue;
      }

      const ifMatch = trimmed.match(/^if\s+(.+):$/);
      if (ifMatch) {
        const bEnd = findBlockEnd(i);
        const cond = Boolean(evalPy(ifMatch[1]));
        rec.record(lineNum, 'condition', trimmed, `Condition "${ifMatch[1]}" evaluated to ${cond}.`, iter);
        if (cond) runPyBlock(i + 1, bEnd, iter);
        i = bEnd + 1;
        continue;
      }

      const printMatch = trimmed.match(/^print\((.*)\)$/);
      if (printMatch) {
        try {
          const args = evalPy(`[${printMatch[1]}]`) as unknown[];
          const rendered = args
            .map((a) => (typeof a === 'string' ? a : stringifyVal(a)))
            .join(' ');
          rec.output.push(rendered);
          rec.record(lineNum, 'output', trimmed, `Executed print() — wrote "${rendered}" to standard output.`, iter);
        } catch (err) {
          rec.record(lineNum, 'error', trimmed, `print() error: ${String(err)}`, iter);
        }
        i++;
        continue;
      }

      const appendMatch = trimmed.match(/^([A-Za-z_]\w*)\.append\((.+)\)$/);
      if (appendMatch) {
        const [, name, expr] = appendMatch;
        if (Array.isArray(rec.env[name])) {
          const val = evalPy(expr);
          (rec.env[name] as unknown[]).push(val);
          rec.record(lineNum, 'var_update', trimmed, `Appended ${stringifyVal(val)} to ${name}.`, iter);
        }
        i++;
        continue;
      }

      const compMatch = trimmed.match(/^([A-Za-z_]\w*)\s*([+\-*])=\s*(.+)$/);
      if (compMatch) {
        const [, name, op, expr] = compMatch;
        const rhs = Number(evalPy(expr));
        const curr = Number(rec.env[name] ?? 0);
        const next = op === '+' ? curr + rhs : op === '-' ? curr - rhs : curr * rhs;
        rec.env[name] = next;
        rec.record(lineNum, 'var_update', trimmed, `Updated ${name}: ${curr} ${op}= ${rhs} -> ${next}.`, iter);
        i++;
        continue;
      }

      const assignMatch = trimmed.match(/^([A-Za-z_][\w,\s]*)\s*=\s*(.+)$/);
      if (assignMatch) {
        const [, lhs, rhs] = assignMatch;
        const names = lhs.split(',').map((s) => s.trim()).filter(Boolean);
        try {
          if (names.length === 1) {
            const val = evalPy(rhs);
            const existed = names[0] in rec.env;
            rec.env[names[0]] = val;
            rec.record(
              lineNum,
              existed ? 'var_update' : 'var_create',
              trimmed,
              `${existed ? 'Updated' : 'Created'} ${names[0]} = ${stringifyVal(val)}.`,
              iter
            );
          } else {
            const vals = evalPy(`[${rhs}]`) as unknown[];
            names.forEach((n, idx) => {
              rec.env[n] = vals[idx];
            });
            rec.record(lineNum, 'var_update', trimmed, `Assigned ${names.join(', ')}.`, iter);
          }
        } catch (err) {
          rec.record(lineNum, 'error', trimmed, `Evaluation error: ${String(err)}`, iter);
        }
        i++;
        continue;
      }

      i++;
    }
  };

  runPyBlock(0, lines.length - 1);
  const lastLine = Math.max(1, lines.length);
  rec.record(lastLine, 'complete', `End ${fileName}`, 'Program finished.');

  return { supported: true, steps: rec.steps, warnings: rec.warnings };
};

export const traceWorkspaceCode = (
  languageId: string,
  source: string,
  fileName = 'program'
): FlowTraceResult => {
  if (!source.trim()) {
    return {
      supported: false,
      steps: [],
      warnings: [],
      reason: 'File is empty. Write some statements (e.g., print("Hello")) to visualize execution.',
    };
  }
  if (languageId === 'javascript' || languageId === 'typescript') {
    return traceBraceLanguage(source, 'javascript', fileName);
  }
  if (languageId === 'java') {
    return traceBraceLanguage(source, 'java', fileName);
  }
  if (languageId === 'c') {
    return traceBraceLanguage(source, 'c', fileName);
  }
  if (languageId === 'cpp') {
    return traceBraceLanguage(source, 'cpp', fileName);
  }
  if (languageId === 'python') {
    return tracePython(source, fileName);
  }
  return {
    supported: false,
    steps: [],
    warnings: [],
    reason: `Step-by-step tracing supports JavaScript, TypeScript, Python, Java, C, and C++. (${languageId} is not an imperative execution language.)`,
  };
};
