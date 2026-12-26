'use strict';

// Portability experiment only. One canonical, uncompressed entry with a fixed
// name. A production importer needs a reviewed ZIP library and package validator.
const entryName = new TextEncoder().encode('artwork.bin');
const maxImageBytes = 4 * 1024 * 1024;
const localSize = 30 + entryName.length;
const centralSize = 46 + entryName.length;
const zipOverhead = localSize + centralSize + 22;

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeArtworkZip(image) {
  if (!image.length || image.length > maxImageBytes) throw Error('Image size outside experiment limits.');
  const bytes = new Uint8Array(zipOverhead + image.length);
  const view = new DataView(bytes.buffer);
  const word = (offset, value) => view.setUint16(offset, value, true);
  const long = (offset, value) => view.setUint32(offset, value, true);
  const checksum = crc32(image);
  const central = localSize + image.length;
  const end = central + centralSize;

  long(0, 0x04034b50);
  word(4, 20);
  word(12, 33); // DOS date 1980-01-01.
  long(14, checksum);
  long(18, image.length);
  long(22, image.length);
  word(26, entryName.length);
  bytes.set(entryName, 30);
  bytes.set(image, localSize);

  long(central, 0x02014b50);
  word(central + 4, 20);
  word(central + 6, 20);
  word(central + 14, 33);
  long(central + 16, checksum);
  long(central + 20, image.length);
  long(central + 24, image.length);
  word(central + 28, entryName.length);
  bytes.set(entryName, central + 46);

  long(end, 0x06054b50);
  word(end + 8, 1);
  word(end + 10, 1);
  long(end + 12, centralSize);
  long(end + 16, central);
  return bytes;
}

function readArtworkZip(bytes) {
  if (bytes.length <= zipOverhead || bytes.length > zipOverhead + maxImageBytes) {
    throw Error('ZIP size outside experiment limits.');
  }

  // Rebuilding the canonical archive checks headers, entry names, sizes,
  // offsets and CRC before any payload can reach the image decoder.
  const image = bytes.slice(localSize, bytes.length - centralSize - 22);
  const expected = writeArtworkZip(image);
  if (!bytes.every((byte, index) => byte === expected[index])) {
    throw Error('Choose a ZIP made by this experiment. The archive did not match the expected format.');
  }
  return image;
}

if (typeof module === 'object') {
  module.exports = { writeArtworkZip, readArtworkZip };
}
