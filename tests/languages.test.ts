import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectLanguageByFilename,
  isRecognizedExtension,
  validateFileName,
  RECOGNIZED_EXTENSIONS,
} from '../src/utils/languages.ts';

describe('language detection and filename validation', () => {
  it('recognizes all required extensions', () => {
    const required = [
      '.py', '.java', '.c', '.cpp', '.js', '.ts', '.jsx', '.tsx',
      '.html', '.css', '.sql', '.json', '.txt', '.md', '.csv',
      '.yaml', '.yml', '.ipynb',
    ];
    for (const ext of required) {
      assert.equal(RECOGNIZED_EXTENSIONS.includes(ext), true);
      assert.equal(isRecognizedExtension(`sample${ext}`), true);
    }
  });

  it('distinguishes sandbox, remote, preview, validate, and edit-only files', () => {
    assert.equal(detectLanguageByFilename('script.js').executionSupport, 'sandbox');
    assert.equal(detectLanguageByFilename('index.html').executionSupport, 'preview');
    assert.equal(detectLanguageByFilename('data.json').executionSupport, 'validate');
    assert.equal(detectLanguageByFilename('main.py').executionSupport, 'remote');
    assert.equal(detectLanguageByFilename('Main.java').executionSupport, 'remote');
    assert.equal(detectLanguageByFilename('query.sql').executionSupport, 'edit-only');
  });

  it('validates Java filenames without blocking custom names like abhi.java or hu.java', () => {
    assert.equal(validateFileName('Main.java').valid, true);
    assert.equal(validateFileName('abhi.java').valid, true);
    assert.equal(validateFileName('hu.java').valid, true);
    assert.match(validateFileName('abhi.java').warning ?? '', /allowed here/i);
    assert.equal(validateFileName('bad/name.py').valid, false);
  });

  it('generates Java template matching the filename', () => {
    const spec = detectLanguageByFilename('StudentApp.java');
    assert.match(spec.starterTemplate('StudentApp.java'), /public class StudentApp/);
  });
});
