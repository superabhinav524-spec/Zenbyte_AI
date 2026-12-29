import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeComplexityStatic, runStaticFallback } from '../src/utils/aiEngine.ts';
import type { WorkspaceFile } from '../src/types/workspace.ts';

const sampleFile: WorkspaceFile = {
  id: 'f1',
  name: 'demo.js',
  path: 'demo.js',
  content: 'for (let i = 0; i < 5; i++) {\n  console.log(i);\n}',
  savedContent: 'for (let i = 0; i < 5; i++) {\n  console.log(i);\n}',
  languageId: 'javascript',
  monacoLanguage: 'javascript',
  extension: '.js',
  updatedAt: Date.now(),
  origin: 'starter',
};

describe('ZENBYTE AI complexity & fallback analyzer', () => {
  it('estimates O(n) for single loop and O(n^2) for nested loops', () => {
    const single = analyzeComplexityStatic(sampleFile.content, 'javascript');
    assert.equal(single.worstCase, 'O(n)');
    assert.match(single.spaceComplexity, /O\(1\)/);

    const nested = analyzeComplexityStatic(
      'for (int i = 0; i < n; i++) {\n  for (int j = 0; j < n; j++) {\n    sum += i;\n  }\n}',
      'java'
    );
    assert.equal(nested.worstCase, 'O(n^2)');
  });

  it('answers complexity questions using active editor code without hardcoded limits', () => {
    const res = runStaticFallback({
      prompt: 'What is the time complexity of my code?',
      mode: 'Beginner',
      voiceLang: 'en-IN',
      activeFile: sampleFile,
      selectedCode: '',
      latestResult: null,
    });
    assert.equal(res.source, 'static-analyzer');
    assert.match(res.text, /O\(n\)/);
  });
});
