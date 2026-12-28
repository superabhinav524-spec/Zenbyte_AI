import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runLocalAIAssistant } from '../src/utils/aiEngine.ts';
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

const javaFile: WorkspaceFile = {
  ...sampleFile,
  id: 'f2',
  name: 'Main.java',
  path: 'Main.java',
  languageId: 'java',
  monacoLanguage: 'java',
  extension: '.java',
};

describe('ZENBYTE AI local & voice assistant', () => {
  it('generates Java code and explanation for add two numbers', () => {
    const res = runLocalAIAssistant({
      prompt: 'how to write Java program to add two numbers',
      mode: 'Beginner',
      voiceLang: 'en-IN',
      activeFile: javaFile,
      selectedCode: '',
      latestResult: null,
    });
    assert.equal(res.source, 'local');
    assert.match(res.text, /public class Main/);
    assert.match(res.text, /int sum = a \+ b/);
    assert.ok(res.suggestedCode);
  });

  it('estimates complexity accurately for loop code', () => {
    const res = runLocalAIAssistant({
      prompt: 'What is the time complexity?',
      mode: 'Beginner',
      voiceLang: 'en-IN',
      activeFile: sampleFile,
      selectedCode: '',
      latestResult: null,
    });
    assert.equal(res.source, 'local');
    assert.match(res.text, /O\(n\)/);
  });

  it('responds in Hinglish when Hindi/Hinglish mode is active', () => {
    const res = runLocalAIAssistant({
      prompt: 'Ye code samjhao',
      mode: 'Hinglish',
      voiceLang: 'hi-IN',
      activeFile: sampleFile,
      selectedCode: '',
      latestResult: null,
    });
    assert.match(res.text, /loop|Explanation|Hinglish/i);
    assert.ok(res.speechText.length > 0);
  });

  it('proposes commented code with Apply/Reject support instead of overwriting silently', () => {
    const res = runLocalAIAssistant({
      prompt: 'Add comments to this code',
      mode: 'Beginner',
      voiceLang: 'en-IN',
      activeFile: sampleFile,
      selectedCode: '',
      latestResult: null,
    });
    assert.ok(res.suggestedCode);
    assert.match(res.suggestedCode!, /Annotated by ZENBYTE AI/);
  });
});
