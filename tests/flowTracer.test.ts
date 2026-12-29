import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { traceWorkspaceCode } from '../src/utils/flowTracer.ts';

describe('ZENBYTE Flow tracer', () => {
  it('traces a simple JavaScript for loop accurately', () => {
    const source = `
let total = 0;
for (let i = 0; i < 4; i++) {
  total += i;
  console.log(i);
}
`.trim();

    const result = traceWorkspaceCode('javascript', source);
    assert.equal(result.supported, true);
    const last = result.steps[result.steps.length - 1];
    assert.equal(last.variables.total, '6');
    assert.deepEqual(last.outputSoFar, ['0', '1', '2', '3']);
  });

  it('traces Java loops and System.out.println', () => {
    const javaCode = `
public class Main {
    public static void main(String[] args) {
        int sum = 0;
        for (int i = 1; i <= 3; i++) {
            sum += i;
            System.out.println("sum=" + sum);
        }
    }
}
`.trim();
    const result = traceWorkspaceCode('java', javaCode);
    assert.equal(result.supported, true);
    const last = result.steps[result.steps.length - 1];
    assert.equal(last.variables.sum, '6');
    assert.deepEqual(last.outputSoFar, ['sum=1', 'sum=3', 'sum=6']);
  });

  it('traces Python loops and print()', () => {
    const pyCode = `
total = 0
for i in range(4):
    total += i
    print(i)
`.trim();
    const result = traceWorkspaceCode('python', pyCode);
    assert.equal(result.supported, true);
    const last = result.steps[result.steps.length - 1];
    assert.equal(last.variables.total, '6');
    assert.deepEqual(last.outputSoFar, ['0', '1', '2', '3']);
  });

  it('traces simple Python print("Hello") with start, output, and completion events', () => {
    const result = traceWorkspaceCode('python', 'print("Hello")', 'main.py');
    assert.equal(result.supported, true);
    assert.ok(result.steps.length >= 3);
    assert.equal(result.steps[0].eventType, 'start');
    const outputStep = result.steps.find((s) => s.eventType === 'output');
    assert.ok(outputStep);
    assert.deepEqual(outputStep!.outputSoFar, ['Hello']);
    assert.equal(result.steps[result.steps.length - 1].eventType, 'complete');
  });

  it('reports non-imperative languages honestly', () => {
    const result = traceWorkspaceCode('html', '<h1>Hello</h1>');
    assert.equal(result.supported, false);
    assert.deepEqual(result.steps, []);
  });
});
