import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { suggestUniqueName, isLikelyBinary, formatBytes } from '../src/utils/fileImport.ts';

describe('file import helpers', () => {
  it('suggests unique filenames without clobbering duplicates', () => {
    const existing = new Set(['main.py', 'main (1).py']);
    assert.equal(suggestUniqueName('main.py', existing), 'main (2).py');
    assert.equal(suggestUniqueName('notes.txt', existing), 'notes.txt');
  });

  it('detects binary content safely', () => {
    assert.equal(isLikelyBinary('console.log("hello");'), false);
    assert.equal(isLikelyBinary('PNG\u0000\u0001\u0002'), true);
  });

  it('formats byte sizes readably', () => {
    assert.equal(formatBytes(512), '512 B');
    assert.equal(formatBytes(2048), '2.0 KB');
  });
});
