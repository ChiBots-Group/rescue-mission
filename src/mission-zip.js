'use strict';

// Stage 5 exchange uses standard ZIP STORE entries. Keeping the data stored
// makes the extracted byte count known before allocation and requires no
// inflater in the portable browser bundle.
const missionZipLimit = 16 * 1024 * 1024;
const missionZipEntryLimit = 64;

function zipChecksum(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function safeZipPath(path) {
  return typeof path === 'string' && path.length <= 120 &&
    /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.(?:json|png|webp)$/.test(path);
}

function writeMissionZip(entries) {
  if (!(entries instanceof Map) || !entries.size || entries.size > missionZipEntryLimit) {
    throw Error('The package has too many or too few files.');
  }
  const zipEncoder = new TextEncoder();
  const files = [...entries].map(([path, data]) => {
    if (!safeZipPath(path) || !(data instanceof Uint8Array)) throw Error('Invalid package file: ' + path);
    return { name: zipEncoder.encode(path), data };
  });
  const localLength = files.reduce((total, file) => total + 30 + file.name.length + file.data.length, 0);
  const centralLength = files.reduce((total, file) => total + 46 + file.name.length, 0);
  if (localLength + centralLength + 22 > missionZipLimit) throw Error('Mission ZIP exceeds 16 MB.');
  const bytes = new Uint8Array(localLength + centralLength + 22);
  const view = new DataView(bytes.buffer);
  const word = (offset, value) => view.setUint16(offset, value, true);
  const long = (offset, value) => view.setUint32(offset, value, true);
  let local = 0;
  let central = localLength;
  for (const { name, data } of files) {
    const checksum = zipChecksum(data);
    long(local, 0x04034b50);
    word(local + 4, 20);
    word(local + 12, 33);
    long(local + 14, checksum);
    long(local + 18, data.length);
    long(local + 22, data.length);
    word(local + 26, name.length);
    bytes.set(name, local + 30);
    bytes.set(data, local + 30 + name.length);

    long(central, 0x02014b50);
    word(central + 4, 20);
    word(central + 6, 20);
    word(central + 14, 33);
    long(central + 16, checksum);
    long(central + 20, data.length);
    long(central + 24, data.length);
    word(central + 28, name.length);
    long(central + 42, local);
    bytes.set(name, central + 46);
    local += 30 + name.length + data.length;
    central += 46 + name.length;
  }
  long(central, 0x06054b50);
  word(central + 8, files.length);
  word(central + 10, files.length);
  long(central + 12, centralLength);
  long(central + 16, localLength);
  return bytes;
}

function readMissionZip(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 22 || bytes.length > missionZipLimit) {
    throw Error('Mission ZIP is truncated or exceeds 16 MB.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = offset => view.getUint16(offset, true);
  const long = offset => view.getUint32(offset, true);
  const end = bytes.length - 22;
  const centralStart = long(end + 16);
  const count = word(end + 10);
  const invalid = () => { throw Error('Invalid, compressed, or unsupported mission ZIP.'); };
  if (long(end) !== 0x06054b50 || word(end + 4) || word(end + 6) || word(end + 20) ||
      word(end + 8) !== count || !count || count > missionZipEntryLimit ||
      centralStart > end || long(end + 12) !== end - centralStart) invalid();

  const zipDecoder = new TextDecoder('utf-8', { fatal: true });
  const files = new Map();
  let local = 0;
  let central = centralStart;
  for (let index = 0; index < count; index++) {
    if (central + 46 > end || local + 30 > centralStart ||
        long(central) !== 0x02014b50 || long(local) !== 0x04034b50 ||
        word(central + 8) || word(central + 10) || word(central + 30) ||
        word(central + 32) || word(central + 34) || long(central + 42) !== local ||
        word(local + 6) || word(local + 8) || word(local + 28)) invalid();
    const length = long(central + 24);
    const nameLength = word(central + 28);
    const checksum = long(central + 16);
    const nameEnd = central + 46 + nameLength;
    const dataStart = local + 30 + nameLength;
    if (!nameLength || nameLength > 120 || nameEnd > end || dataStart + length > centralStart ||
        word(local + 26) !== nameLength || long(central + 20) !== length ||
        long(local + 18) !== length || long(local + 22) !== length || long(local + 14) !== checksum) invalid();
    const name = zipDecoder.decode(bytes.subarray(central + 46, nameEnd));
    if (!safeZipPath(name) || files.has(name) ||
        zipDecoder.decode(bytes.subarray(local + 30, dataStart)) !== name) invalid();
    const data = bytes.subarray(dataStart, dataStart + length);
    if (zipChecksum(data) !== checksum) invalid();
    files.set(name, data);
    local = dataStart + length;
    central = nameEnd;
  }
  if (local !== centralStart || central !== end) invalid();
  return files;
}

if (typeof module === 'object') module.exports = { writeMissionZip, readMissionZip, missionZipLimit };
