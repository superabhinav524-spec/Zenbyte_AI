import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createZipBlob, readZipBuffer } from '../src/utils/zip.ts';

describe('ZIP project export and import', () => {
  it('round-trips multi-file projects safely', async () => {
    const blob = createZipBlob([
      { path: 'Main.java', content: 'public class Main {}' },
      { path: 'Student.java', content: 'public class Student {}' },
    ]);
    const buf = await blob.arrayBuffer();
    const files = await readZipBuffer(buf);
    assert.equal(files.length, 2);
    assert.equal(files[0].path, 'Main.java');
    assert.equal(files[1].content, 'public class Student {}');
  });
});
