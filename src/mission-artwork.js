'use strict';

const artworkByteLimit = 2 * 1024 * 1024;
const artworkCountLimit = 24;
const artworkDimensionLimit = 1024;
const customArtworkId = /^user-art\/art-[1-9][0-9]*$/;

function inspectArtwork(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 25 || bytes.length > artworkByteLimit) {
    throw Error('Choose a PNG or WebP image no larger than 2 MB.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  let mime, extension, width, height;
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a &&
      view.getUint32(8) === 13 && ascii(12, 4) === 'IHDR') {
    mime = 'image/png';
    extension = 'png';
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP' && view.getUint32(4, true) + 8 === bytes.length) {
    mime = 'image/webp';
    extension = 'webp';
    const type = ascii(12, 4);
    if (type === 'VP8X' && bytes.length >= 30 && !(bytes[20] & 2)) {
      width = 1 + bytes[24] + bytes[25] * 256 + bytes[26] * 65536;
      height = 1 + bytes[27] + bytes[28] * 256 + bytes[29] * 65536;
    } else if (type === 'VP8L' && bytes[20] === 0x2f) {
      const packed = view.getUint32(21, true);
      width = 1 + (packed & 0x3fff);
      height = 1 + ((packed >>> 14) & 0x3fff);
    } else if (type === 'VP8 ' && bytes.length >= 30 && ascii(23, 3) === '\x9d\x01\x2a') {
      width = view.getUint16(26, true) & 0x3fff;
      height = view.getUint16(28, true) & 0x3fff;
    }
  }
  if (!width || !height) throw Error('Unsupported or malformed PNG/WebP image.');
  if (width > artworkDimensionLimit || height > artworkDimensionLimit) {
    throw Error('Artwork must be at most 1024 × 1024 pixels.');
  }
  return { mime, extension, width, height };
}

function artworkToBase64(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

function artworkFromBase64(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(artworkByteLimit / 3) * 4) {
    throw Error('Artwork data exceeds the file limit.');
  }
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

function normalizeArtwork(record, bytes) {
  const { id, creator, license, title } = record ?? {};
  if (!customArtworkId.test(id) || ![creator, license, title].every(value =>
    typeof value === 'string' && value.trim() && value.length <= 100)) {
    throw Error('Artwork needs a valid ID, title, creator and license.');
  }
  return { id, title, creator, license, ...inspectArtwork(bytes), data: artworkToBase64(bytes) };
}

function validateMissionArtwork(mission) {
  const input = mission.artwork ?? [];
  if (!Array.isArray(input) || input.length > artworkCountLimit) throw Error('Use up to 24 custom images per mission.');
  const records = new Map();
  let total = 0;
  for (const record of input) {
    const bytes = artworkFromBase64(record?.data);
    total += bytes.length;
    if (total > 12 * 1024 * 1024) throw Error('Use no more than 12 MB of artwork per mission.');
    const normalized = normalizeArtwork(record, bytes);
    if (records.has(normalized.id)) throw Error('Duplicate artwork ID: ' + normalized.id);
    records.set(normalized.id, normalized);
  }
  for (const target of mission.targets ?? []) {
    if (target.appearanceRef?.startsWith('user-art/') && !records.has(target.appearanceRef)) {
      throw Error('Missing custom artwork for target ' + target.id + '.');
    }
  }
  return records;
}

async function decodeMissionArtwork(records, decode) {
  return new Map(await Promise.all([...records].map(async ([id, record]) =>
    [id, await decode(artworkFromBase64(record.data), record)])));
}

if (typeof module === 'object') {
  module.exports = { artworkByteLimit, inspectArtwork, artworkFromBase64, normalizeArtwork, validateMissionArtwork, decodeMissionArtwork };
}
