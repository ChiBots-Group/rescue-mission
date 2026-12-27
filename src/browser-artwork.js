'use strict';

async function decodeBrowserArtwork(bytes, record) {
  const url = URL.createObjectURL(new Blob([bytes], { type: record.mime }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth !== record.width || image.naturalHeight !== record.height) {
      throw Error('Decoded artwork dimensions do not match its file header.');
    }
    return image;
  } catch (error) {
    throw Error('Could not decode artwork "' + record.title + '". ' + error.message);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function downloadMissionFile(data, mime, filename) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const artworkCreatorKey = 'chibots.rescue.artwork.creator.v1';

function rememberArtworkCreator(value) {
  try {
    if (value !== undefined) {
      const name = value.trim().slice(0, 100);
      globalThis.localStorage?.setItem(artworkCreatorKey, name);
      return name;
    }
    return globalThis.localStorage?.getItem(artworkCreatorKey)?.slice(0, 100) ?? '';
  } catch {
    // The input still holds the name for the current page when storage is unavailable.
    return value?.trim().slice(0, 100) ?? '';
  }
}

function artworkLicenseValue(choice, details) {
  const recognized = new Set(['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0']);
  if (recognized.has(choice)) return choice;
  if (choice === 'other' && details.trim()) return details.trim().slice(0, 100);
  throw Error(choice === 'other' ? 'Enter the license name or permission terms.' : 'Choose an artwork license.');
}

if (typeof module === 'object') module.exports = { rememberArtworkCreator, artworkLicenseValue };

const libraryPixels = new WeakMap();

async function decodeSessionArtwork(simulation) {
  const imports = await decodeMissionArtwork(simulation.artwork(), decodeBrowserArtwork);
  const failures = [];
  function cachePixels(image, record) {
    const staging = document.createElement('canvas');
    staging.width = record.width;
    staging.height = record.height;
    const pixels = staging.getContext('2d', { willReadFrequently: true });
    pixels.drawImage(image, 0, 0);
    libraryPixels.set(image, pixels.getImageData(0, 0, record.width, record.height).data);
  }
  for (const [id, image] of imports) {
    try { cachePixels(image, simulation.artwork().get(id)); } catch { failures.push(id); }
  }
  await Promise.all([...simulation.libraryArtwork()].map(async ([id, record]) => {
    try {
      const image = await decodeBrowserArtwork(artworkFromBase64(record.data), record);
      cachePixels(image, record);
      imports.set(id, image);
    } catch {
      failures.push(id);
    }
  }));
  return { images: imports, failures };
}

function sampleLibraryPixel(image, x, y) {
  const pixels = image && libraryPixels.get(image);
  if (!pixels) return null;
  const column = Math.floor((x - Math.floor(x)) * image.naturalWidth);
  const row = Math.floor((y - Math.floor(y)) * image.naturalHeight);
  const start = (row * image.naturalWidth + column) * 4;
  return 'rgba(' + pixels[start] + ',' + pixels[start + 1] + ',' + pixels[start + 2] + ',' +
    pixels[start + 3] / 255 + ')';
}
