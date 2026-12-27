const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { builtInArtwork, resolveMissionArtwork, missionLibraryArtwork } = require('../../src/artwork-library.js');
const { createMissionDraft, createMissionStarter } = require('../../src/mission-draft.js');
const { normalizeArtwork, validateMissionArtwork, artworkFromBase64 } = require('../../src/mission-artwork.js');
const { writeArtworkLibraryZip, readArtworkLibraryZip, exportMissionPackage, importMissionPackage } = require('../../src/mission-package.js');
const twoFloor = require('../../content/two-floor.json');
const navigation = require('../../content/navigation-challenge.json');

test('built-in missions and new starters use industrial themes with distinct wall panels', () => {
  assert.equal(twoFloor.artLibraryRef, 'warehouse');
  assert.equal(navigation.artLibraryRef, 'garage');
  for (const [mode, theme] of [['two-floor', 'warehouse'], ['navigation', 'garage']]) {
    const mission = createMissionStarter(twoFloor, mode);
    assert.equal(mission.artLibraryRef, theme);
    const variants = resolveMissionArtwork(mission).floors[0].wallArtVariants;
    assert.equal(variants.length, 3);
    const art = missionLibraryArtwork(mission);
    assert.equal(new Set(variants.map(id => art.get(id).data)).size, 3);
  }
});

test('standalone ZIP and mission ZIP retain custom library artwork', () => {
  const draft = createMissionDraft(twoFloor);
  const bytes = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64'));
  draft.setLibraryImage('wall', { title: 'Test', creator: 'Artist', license: 'CC0-1.0' }, bytes,
    normalizeArtwork, validateMissionArtwork, ['wall']);
  const mission = draft.snapshot();
  const bundle = { format: 'chibots-art-library-v1', name: 'Test', base: 'warehouse',
    overrides: mission.artLibraryOverrides, artwork: mission.artwork };
  const loaded = readArtworkLibraryZip(writeArtworkLibraryZip(bundle));
  const other = createMissionDraft(navigation);
  other.importArtLibrary(loaded, builtInArtwork.libraries, ['wall'], normalizeArtwork, artworkFromBase64, validateMissionArtwork);
  assert.equal(other.snapshot().artLibraryRef, 'warehouse');
  assert.deepEqual(artworkFromBase64(other.snapshot().artwork[0].data), bytes);
  const reopened = importMissionPackage(exportMissionPackage(other.snapshot())).mission;
  assert.deepEqual(reopened.artLibraryOverrides, other.snapshot().artLibraryOverrides);
  assert.equal(resolveMissionArtwork(reopened).floors[0].wallArtVariants, undefined);
});

test('editor sections include help and library transfer controls', () => {
  const html = readFileSync(require.resolve('../../src/foundation.template.html'), 'utf8');
  for (const tab of ['layout', 'library', 'robots', 'objectives', 'help']) {
    assert.ok(html.includes('data-editor-tab="' + tab + '"'));
  }
  assert.ok(html.includes('id="export-art-library-zip"'));
});
