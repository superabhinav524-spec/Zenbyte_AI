import type { FlowStep, FlowTraceResult } from '../types/workspace.ts';

const MAX_STEPS = 120;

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
  private prevSnap: Record<string, string> = {};

  snapshotEnv(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.env)) {
      out[k] = stringifyVal(v);
    }
    return out;
  }

  record(
    line: number,
    statement: string,
    explanation: string,
    iteration?: { label: string; value: number }
  ) {
    if (this.steps.length >= MAX_STEPS) return;
    const currSnap = this.snapshotEnv();
    const changedVars = Object.keys(currSnap).filter((k) => currSnap[k] !== this.prevSnap[k]);
    this.steps.push({
      index: this.steps.length,
      line,
      statement,
      explanation,
      variables: currSnap,
      prevVariables: { ...this.prevSnap },
      changedVars,
      outputSoFar: [...this.output],
      iteration,
    });
    this.prevSnap = currSnap;
  }
}

/**
 * Shared tracer for JavaScript, TypeScript (stripped annotations), Java, and C/C++
 * core statements: variables, 1D arrays, for/for-each/while/if, and print/log calls.
 */
const traceBraceLanguage = (
  source: string,
  lang: 'javascript' | 'java' | 'c' | 'cpp'
): FlowTraceResult => {
  const lines = source.split(/\r?\n/);
  const rec = new TraceRecorder();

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
      stmt === '{' ||
      /^return\b/.test(stmt)
    ) {
      return;
    }

    // Output statements: console.log / System.out.println / printf / std::cout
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
        rec.record(lineNum, stmt, `Printed "${rendered}" to output.`, iter);
      } catch (err) {
        rec.warnings.push(`Line ${lineNum}: could not evaluate print (${String(err)}).`);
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
        rec.record(lineNum, stmt, `Printed "${fmt}" to output.`, iter);
      } catch (err) {
        rec.warnings.push(`Line ${lineNum}: could not evaluate printf (${String(err)}).`);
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
        rec.record(lineNum, stmt, `Printed "${rendered}" to output.`, iter);
      } catch (err) {
        rec.warnings.push(`Line ${lineNum}: could not evaluate cout (${String(err)}).`);
      }
      return;
    }

    // Typed or JS variable declaration
    const declMatch = stmt.match(
      /^(?:let|const|var|int|long|double|float|boolean|bool|String|char|auto|std::vector<\w+>|(?:int|String|double)\[\])\s+([A-Za-z_$][\w$]*)\s*=\s*(.+)$/
    );
    if (declMatch) {
      const [, name, rawExpr] = declMatch;
      try {
        const val = evaluateExpr(normalizeExpr(rawExpr), rec.env);
        rec.env[name] = val;
        rec.record(lineNum, stmt, `Initialized ${name} to ${stringifyVal(val)}.`, iter);
      } catch (err) {
        rec.warnings.push(`Line ${lineNum}: could not evaluate "${rawExpr}" (${String(err)}).`);
      }
      return;
    }

    // arr.push(...) / arr.pop()
    const pushMatch = stmt.match(/^([A-Za-z_$][\w$]*)\.push\((.+)\)$/);
    if (pushMatch) {
      const [, name, expr] = pushMatch;
      if (Array.isArray(rec.env[name])) {
        const val = evaluateExpr(expr, rec.env);
        (rec.env[name] as unknown[]).push(val);
        rec.record(lineNum, stmt, `Pushed ${stringifyVal(val)} into array ${name}.`, iter);
      }
      return;
    }

    const popMatch = stmt.match(/^([A-Za-z_$][\w$]*)\.pop\(\)$/);
    if (popMatch) {
      const [, name] = popMatch;
      if (Array.isArray(rec.env[name])) {
        const popped = (rec.env[name] as unknown[]).pop();
        rec.record(lineNum, stmt, `Popped ${stringifyVal(popped)} from array ${name}.`, iter);
      }
      return;
    }

    // compound assignment: x += expr, x -= expr, x *= expr
    const compMatch = stmt.match(/^([A-Za-z_$][\w$]*)\s*([+\-*])=\s*(.+)$/);
    if (compMatch) {
      const [, name, op, expr] = compMatch;
      try {
        const rhs = Number(evaluateExpr(normalizeExpr(expr), rec.env));
        const curr = Number(rec.env[name] ?? 0);
        const next = op === '+' ? curr + rhs : op === '-' ? curr - rhs : curr * rhs;
        rec.env[name] = next;
        rec.record(lineNum, stmt, `Updated ${name}: ${curr} ${op}= ${rhs} → ${next}.`, iter);
      } catch (err) {
        rec.warnings.push(`Line ${lineNum}: could not evaluate "${stmt}" (${String(err)}).`);
      }
      return;
    }

    // x++ / x--
    const incMatch = stmt.match(/^([A-Za-z_$][\w$]*)(\+\+|--)$/);
    if (incMatch) {
      const [, name, op] = incMatch;
      const curr = Number(rec.env[name] ?? 0);
      const next = op === '++' ? curr + 1 : curr - 1;
      rec.env[name] = next;
      rec.record(lineNum, stmt, `${op === '++' ? 'Incremented' : 'Decremented'} ${name} from ${curr} to ${next}.`, iter);
      return;
    }

    // reassignment: x = expr
    const assignMatch = stmt.match(/^([A-Za-z_$][\w$]*)\s*=\s*(.+)$/);
    if (assignMatch) {
      const [, name, expr] = assignMatch;
      try {
        const next = evaluateExpr(normalizeExpr(expr), rec.env);
        rec.env[name] = next;
        rec.record(lineNum, stmt, `Assigned ${stringifyVal(next)} to ${name}.`, iter);
      } catch (err) {
        rec.warnings.push(`Line ${lineNum}: could not evaluate "${expr}" (${String(err)}).`);
      }
      return;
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

      // Skip class / main wrapper headers and trace inside their bodies
      if (/^(?:public\s+)?class\s+\w+\s*\{$/.test(trimmed) || /^(?:public\s+static\s+)?(?:void|int)\s+main\s*\([^)]*\)\s*\{$/.test(trimmed)) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx !== -1) {
          runBlock(i + 1, closeIdx - 1, iter);
          i = closeIdx + 1;
          continue;
        }
      }

      // Enhanced for-each: for (int v : values) {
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
            rec.record(lineNum, trimmed, `Loop item ${varName} = ${stringifyVal(list[idx])}.`, {
              label: varName,
              value: idx,
            });
            runBlock(i + 1, closeIdx - 1, { label: varName, value: idx });
          }
        }
        i = closeIdx + 1;
        continue;
      }

      // Standard for loop
      const forMatch = trimmed.match(
        /^for\s*\(\s*(?:let|var|int|long|double)\s+([A-Za-z_$][\w$]*)\s*=\s*([^;]+);\s*([^;]+);\s*([^)]+)\)\s*\{$/
      );
      if (forMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) {
          rec.warnings.push(`Line ${lineNum}: unmatched "{" in for loop.`);
          break;
        }
        const [, varName, initExpr, condExpr, stepExpr] = forMatch;
        rec.env[varName] = evaluateExpr(normalizeExpr(initExpr), rec.env);
        rec.record(lineNum, trimmed, `Entered for-loop with ${varName} = ${stringifyVal(rec.env[varName])}.`);

        let guard = 0;
        while (guard < 40 && rec.steps.length < MAX_STEPS) {
          const ok = Boolean(evaluateExpr(normalizeExpr(condExpr), rec.env));
          if (!ok) {
            rec.record(lineNum, trimmed, `Condition "${condExpr}" is false — exiting loop.`);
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
            rec.warnings.push(`Line ${lineNum}: unsupported loop update "${stepTrim}".`);
            break;
          }
          rec.record(lineNum, stepTrim, `Updated loop variable ${varName} to ${stringifyVal(rec.env[varName])}.`);
          guard++;
        }
        i = closeIdx + 1;
        continue;
      }

      // Simple if block
      const ifMatch = trimmed.match(/^if\s*\((.+)\)\s*\{$/);
      if (ifMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) break;
        const cond = Boolean(evaluateExpr(normalizeExpr(ifMatch[1]), rec.env));
        rec.record(lineNum, trimmed, `Condition "${ifMatch[1]}" evaluated to ${cond}.`, iter);
        if (cond) {
          runBlock(i + 1, closeIdx - 1, iter);
        }
        i = closeIdx + 1;
        continue;
      }

      // Simple while block
      const whileMatch = trimmed.match(/^while\s*\((.+)\)\s*\{$/);
      if (whileMatch) {
        const closeIdx = findMatchingBrace(i);
        if (closeIdx === -1) break;
        let guard = 0;
        while (guard < 40 && rec.steps.length < MAX_STEPS) {
          const cond = Boolean(evaluateExpr(normalizeExpr(whileMatch[1]), rec.env));
          rec.record(lineNum, trimmed, `While "${whileMatch[1]}" is ${cond}.`);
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

  if (rec.steps.length >= MAX_STEPS) {
    rec.warnings.push(`Trace capped at ${MAX_STEPS} steps to keep the workspace responsive.`);
  }

  if (rec.steps.length === 0) {
    return {
      supported: false,
      steps: [],
      warnings: rec.warnings,
      reason: `No traceable statements found in this ${lang.toUpperCase()} file. ZENBYTE Flow traces variables, arrays, for/while loops, if blocks, and print statements.`,
    };
  }

  return { supported: true, steps: rec.steps, warnings: rec.warnings };
};

/**
 * Python step-by-step indentation-aware tracer for variables, lists,
 * for-range / for-in loops, while loops, if blocks, and print() calls.
 */
const tracePython = (source: string): FlowTraceResult => {
  const lines = source.split(/\r?\n/);
  const rec = new TraceRecorder();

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

      // Skip `if __name__ == "__main__":` wrapper or `def main():`
      if (/^if\s+__name__\s*==\s*['"]__main__['"]\s*:$/.test(trimmed) || /^def\s+main\s*\(\s*\)\s*:$/.test(trimmed)) {
        const bEnd = findBlockEnd(i);
        runPyBlock(i + 1, bEnd, iter);
        i = bEnd + 1;
        continue;
      }

      // Skip other def blocks cleanly (or record definition)
      if (/^def\s+\w+/.test(trimmed)) {
        const bEnd = findBlockEnd(i);
        i = bEnd + 1;
        continue;
      }

      // for x in range(...) or for x in list:
      const forMatch = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/);
      if (forMatch) {
        const bEnd = findBlockEnd(i);
        const [, varName, iterExpr] = forMatch;
        const rangeMatch = iterExpr.trim().match(/^range\((.+)\)$/);
        const items = rangeMatch ? expandRange(rangeMatch[1]) : (evalPy(iterExpr) as unknown[]);

        if (Array.isArray(items)) {
          for (let idx = 0; idx < items.length && idx < 40 && rec.steps.length < MAX_STEPS; idx++) {
            rec.env[varName] = items[idx];
            rec.record(lineNum, trimmed, `Loop iteration with ${varName} = ${stringifyVal(items[idx])}.`, {
              label: varName,
              value: idx,
            });
            runPyBlock(i + 1, bEnd, { label: varName, value: idx });
          }
        }
        i = bEnd + 1;
        continue;
      }

      // while cond:
      const whileMatch = trimmed.match(/^while\s+(.+):$/);
      if (whileMatch) {
        const bEnd = findBlockEnd(i);
        let guard = 0;
        while (guard < 40 && rec.steps.length < MAX_STEPS) {
          const cond = Boolean(evalPy(whileMatch[1]));
          rec.record(lineNum, trimmed, `While "${whileMatch[1]}" is ${cond}.`);
          if (!cond) break;
          runPyBlock(i + 1, bEnd, { label: 'iteration', value: guard });
          guard++;
        }
        i = bEnd + 1;
        continue;
      }

      // if cond:
      const ifMatch = trimmed.match(/^if\s+(.+):$/);
      if (ifMatch) {
        const bEnd = findBlockEnd(i);
        const cond = Boolean(evalPy(ifMatch[1]));
        rec.record(lineNum, trimmed, `Condition "${ifMatch[1]}" evaluated to ${cond}.`, iter);
        if (cond) runPyBlock(i + 1, bEnd, iter);
        i = bEnd + 1;
        continue;
      }

      // print(...)
      const printMatch = trimmed.match(/^print\((.*)\)$/);
      if (printMatch) {
        try {
          const args = evalPy(`[${printMatch[1]}]`) as unknown[];
          const rendered = args
            .map((a) => (typeof a === 'string' ? a : stringifyVal(a)))
            .join(' ');
          rec.output.push(rendered);
          rec.record(lineNum, trimmed, `Printed "${rendered}" to output.`, iter);
        } catch (err) {
          rec.warnings.push(`Line ${lineNum}: could not evaluate print (${String(err)}).`);
        }
        i++;
        continue;
      }

      // list.append(x)
      const appendMatch = trimmed.match(/^([A-Za-z_]\w*)\.append\((.+)\)$/);
      if (appendMatch) {
        const [, name, expr] = appendMatch;
        if (Array.isArray(rec.env[name])) {
          const val = evalPy(expr);
          (rec.env[name] as unknown[]).push(val);
          rec.record(lineNum, trimmed, `Appended ${stringifyVal(val)} to ${name}.`, iter);
        }
        i++;
        continue;
      }

      // compound assignment: x += expr
      const compMatch = trimmed.match(/^([A-Za-z_]\w*)\s*([+\-*])=\s*(.+)$/);
      if (compMatch) {
        const [, name, op, expr] = compMatch;
        const rhs = Number(evalPy(expr));
        const curr = Number(rec.env[name] ?? 0);
        const next = op === '+' ? curr + rhs : op === '-' ? curr - rhs : curr * rhs;
        rec.env[name] = next;
        rec.record(lineNum, trimmed, `Updated ${name}: ${curr} ${op}= ${rhs} → ${next}.`, iter);
        i++;
        continue;
      }

      // assignment: x = expr (or x, y = 0, 1)
      const assignMatch = trimmed.match(/^([A-Za-z_][\w,\s]*)\s*=\s*(.+)$/);
      if (assignMatch) {
        const [, lhs, rhs] = assignMatch;
        const names = lhs.split(',').map((s) => s.trim()).filter(Boolean);
        try {
          if (names.length === 1) {
            const val = evalPy(rhs);
            rec.env[names[0]] = val;
            rec.record(lineNum, trimmed, `Set ${names[0]} = ${stringifyVal(val)}.`, iter);
          } else {
            const vals = evalPy(`[${rhs}]`) as unknown[];
            names.forEach((n, idx) => {
              rec.env[n] = vals[idx];
            });
            rec.record(lineNum, trimmed, `Assigned ${names.join(', ')}.`, iter);
          }
        } catch (err) {
          rec.warnings.push(`Line ${lineNum}: could not evaluate "${rhs}" (${String(err)}).`);
        }
        i++;
        continue;
      }

      i++;
    }
  };

  runPyBlock(0, lines.length - 1);

  if (rec.steps.length === 0) {
    return {
      supported: false,
      steps: [],
      warnings: rec.warnings,
      reason: 'No traceable Python statements found. ZENBYTE Flow traces variables, lists, for/while loops, if conditions, and print() calls.',
    };
  }

  return { supported: true, steps: rec.steps, warnings: rec.warnings };
};

export const traceWorkspaceCode = (languageId: string, source: string): FlowTraceResult => {
  if (languageId === 'javascript' || languageId === 'typescript') {
    return traceBraceLanguage(source, 'javascript');
  }
  if (languageId === 'java') {
    return traceBraceLanguage(source, 'java');
  }
  if (languageId === 'c') {
    return traceBraceLanguage(source, 'c');
  }
  if (languageId === 'cpp') {
    return traceBraceLanguage(source, 'cpp');
  }
  if (languageId === 'python') {
    return tracePython(source);
  }
  return {
    supported: false,
    steps: [],
    warnings: [],
    reason: `Step-by-step tracing supports JavaScript, TypeScript, Python, Java, C, and C++. (${languageId} is not an imperative execution language.)`,
  };
};
