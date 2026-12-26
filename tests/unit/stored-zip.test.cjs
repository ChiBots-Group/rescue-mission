const assert = require('node:assert/strict');
const { test } = require('node:test');
const { writeArtworkZip, readArtworkZip } = require('../portable/stored-zip.js');

test('ZIP round-trips image bytes', () => {
  const bytes = Uint8Array.of(137, 80, 78, 71);
  assert.deepEqual(readArtworkZip(writeArtworkZip(bytes)), bytes);
});

test('rejects a changed name, payload, central directory or trailer', () => {
  const bytes = writeArtworkZip(Uint8Array.of(137, 80, 78, 71));
  for (const offset of [30, 41, 46, bytes.length - 1]) {
    const corrupted = bytes.slice();
    corrupted[offset] ^= 1;
    assert.throws(() => readArtworkZip(corrupted), /expected format/);
  }
  assert.throws(() => readArtworkZip(bytes.subarray(0, 10)), /size/);
});
