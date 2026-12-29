// Zero-dependency standard ZIP (STORE method) writer & reader with path-traversal protection.

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

export interface ZipEntryInput {
  path: string;
  content: string;
}

export const createZipBlob = (entries: ZipEntryInput[]): Blob => {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const safePath = entry.path.replace(/^[/\\]+/, '').replace(/\\/g, '/');
    const nameBytes = encoder.encode(safePath);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    // Local file header (30 bytes + name)
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    localParts.push(local, dataBytes);

    // Central directory header (46 bytes + name)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const blobParts: BlobPart[] = [...localParts, ...centralParts, eocd].map(
    (part) => part.slice().buffer
  );
  return new Blob(blobParts, { type: 'application/zip' });
};

export interface ParsedZipFile {
  path: string;
  content: string;
}

export const readZipBuffer = async (buffer: ArrayBuffer): Promise<ParsedZipFile[]> => {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const results: ParsedZipFile[] = [];

  if (bytes.length < 22) {
    throw new Error('Archive is too small or malformed.');
  }

  let offset = 0;
  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;

    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);

    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;

    if (dataEnd > bytes.length) {
      throw new Error('Corrupted ZIP entry boundaries.');
    }

    const rawName = decoder.decode(bytes.subarray(nameStart, nameStart + nameLen));
    if (rawName.includes('..') || rawName.startsWith('/') || rawName.startsWith('\\')) {
      throw new Error(`Rejected unsafe archive path: ${rawName}`);
    }

    if (!rawName.endsWith('/')) {
      const payload = bytes.subarray(dataStart, dataEnd);
      let content = '';
      if (method === 0) {
        content = decoder.decode(payload);
      } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([payload]).stream().pipeThrough(ds);
        content = await new Response(stream).text();
      } else {
        throw new Error(`Unsupported ZIP compression method (${method}) for ${rawName}.`);
      }

      results.push({ path: rawName, content });
    }

    offset = dataEnd;
  }

  if (results.length === 0) {
    throw new Error('No readable files found in ZIP archive.');
  }

  return results;
};
