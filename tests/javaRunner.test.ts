import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runJavaSubset } from '../src/utils/javaRunner.ts';

describe('in-browser Java subset runner', () => {
  it('executes the standard Main.java loop & sum template accurately', () => {
    const code = `
// ZENBYTE AI — Java Template
public class Main {
    public static void main(String[] args) {
        int sum = 0;
        for (int i = 1; i <= 5; i++) {
            sum += i;
            System.out.println("i = " + i + ", sum = " + sum);
        }
        System.out.println("Total: " + sum);
    }
}
`;
    const res = runJavaSubset('Main.java', code);
    assert.equal(res.status, 'success');
    assert.equal(res.exitCode, 0);
    assert.equal(
      res.stdout,
      [
        'i = 1, sum = 1',
        'i = 2, sum = 3',
        'i = 3, sum = 6',
        'i = 4, sum = 10',
        'i = 5, sum = 15',
        'Total: 15',
      ].join('\n')
    );
  });

  it('executes enhanced for-each loops and arrays', () => {
    const code = `
public class Abhi {
    public static void main(String[] args) {
        int[] values = {4, 8, 15, 16, 23, 42};
        int sum = 0;
        for (int v : values) {
            sum += v;
        }
        System.out.println("Sum: " + sum);
    }
}
`;
    const res = runJavaSubset('abhi.java', code);
    assert.equal(res.status, 'success');
    assert.equal(res.stdout, 'Sum: 108');
  });

  it('guards against infinite loops cleanly', () => {
    const code = `
public class Loop {
    public static void main(String[] args) {
        while (true) {
            int x = 1;
        }
    }
}
`;
    const res = runJavaSubset('loop.java', code);
    assert.equal(res.status, 'error');
    assert.match(res.stderr, /infinite loop/i);
  });
});
