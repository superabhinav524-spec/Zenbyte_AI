import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseDiagnostics } from '../src/utils/diagnostics.ts';

describe('compiler and runtime diagnostics parser', () => {
  it('parses javac multi-file errors with exact filename and line', () => {
    const raw = `Student.java:7: error: cannot find symbol\n        System.out.println(total);\n                           ^\n1 error`;
    const diags = parseDiagnostics(raw, 'Main.java', 'java');
    assert.equal(diags.length, 1);
    assert.equal(diags[0].fileName, 'Student.java');
    assert.equal(diags[0].line, 7);
    assert.equal(diags[0].severity, 'error');
    assert.match(diags[0].message, /cannot find symbol/);
  });

  it('parses Python tracebacks accurately', () => {
    const raw = `Traceback (most recent call last):\n  File "main.py", line 4, in <module>\n    print(total)\nNameError: name 'total' is not defined`;
    const diags = parseDiagnostics(raw, 'main.py', 'python');
    assert.equal(diags[0].fileName, 'main.py');
    assert.equal(diags[0].line, 4);
    assert.match(diags[0].message, /NameError/);
  });

  it('parses GCC/G++ line and column diagnostics', () => {
    const raw = `main.c:5:12: error: expected ';' before 'return'`;
    const diags = parseDiagnostics(raw, 'main.c', 'c');
    assert.equal(diags[0].fileName, 'main.c');
    assert.equal(diags[0].line, 5);
    assert.equal(diags[0].column, 12);
  });
});
