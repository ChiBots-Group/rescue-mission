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
  for (const tab of ['mission', 'maps', 'library', 'robots', 'files', 'help']) {
    assert.ok(html.includes('data-editor-tab="' + tab + '"'));
  }
  assert.ok(html.includes('id="export-art-library-zip"'));
});
const { inflateSync } = require('node:zlib');

test('architectural features stay on fixed wall faces as the robot moves', () => {
  const { createTwoFloorMission } = require('../../src/two-floor-session.js');
  const { createRegistry } = require('../../src/content.js');
  const registry = createRegistry(require('../../content/foundation.json'));
  const mission = structuredClone(twoFloor);
  mission.fixtures = [{ id: 'window-test', type: 'window', floorId: 'ground', x: 2.5, y: 1.5 }];
  const sim = createTwoFloorMission(mission, registry);
  const surfaces = sim.cameraScene().world.wallSurfaces;
  assert.ok([...surfaces.values()].some(feature => feature.type === 'window'));
  assert.ok([...surfaces.values()].some(feature => feature.destinationId));
  const keys = [...surfaces.keys()].sort();
  sim.start();
  for (let i = 0; i < 30; i++) sim.step({ linear: 1 });
  assert.deepEqual([...sim.cameraScene().world.wallSurfaces.keys()].sort(), keys);
  assert.equal(sim.cameraScene().doors.length, 0);
});

test('Garage and Warehouse wall PNGs contain only opaque pixels', () => {
  for (const theme of ['garage', 'warehouse']) {
    for (const suffix of ['wall', 'wall-2', 'wall-3']) {
      const asset = builtInArtwork.assets.find(item => item.id === theme + '/' + suffix);
      const png = Buffer.from(asset.data, 'base64');
      const compressed = [];
      for (let offset = 8; offset < png.length;) {
        const size = png.readUInt32BE(offset);
        if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') compressed.push(png.subarray(offset + 8, offset + 8 + size));
        offset += size + 12;
      }
      const rows = inflateSync(Buffer.concat(compressed));
      for (let y = 0; y < 128; y++) {
        assert.equal(rows[y * 513], 0);
        for (let x = 0; x < 128; x++) assert.equal(rows[y * 513 + 1 + x * 4 + 3], 255);
      }
    }
  }
});
const { runInNewContext } = require('node:vm');

test('layout defaults follow pointer type and preferences tolerate blocked storage', () => {
  const source = readFileSync(require.resolve('../../src/browser.js'), 'utf8');
  const helpers = source.slice(source.indexOf('function readPreference('), source.indexOf('function applyDisplay('));
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const context = { window: { matchMedia: () => ({ matches: true }) }, localStorage: storage };
  const api = runInNewContext(helpers + ';({defaultDisplay, readPreference, savePreference})', context);
  assert.equal(api.defaultDisplay(), 'touch');
  context.window.matchMedia = () => ({ matches: false });
  assert.equal(api.defaultDisplay(), 'classic');
  api.savePreference('layout', 'console');
  assert.equal(api.readPreference('layout'), 'console');
  const blocked = { window: context.window, get localStorage() { throw Error('blocked'); } };
  const blockedApi = runInNewContext(helpers + ';({readPreference, savePreference})', blocked);
  assert.equal(blockedApi.readPreference('layout'), null);
  assert.doesNotThrow(() => blockedApi.savePreference('layout', 'touch'));
});

test('main navigation and Create tabs have accessible vector icons', () => {
  const html = readFileSync(require.resolve('../../src/foundation.template.html'), 'utf8');
  const main = html.match(/<nav class="app-nav"[^]*?<\/nav>/)[0];
  const tabs = html.match(/<nav class="options editor-tabs"[^]*?<\/nav>/)[0];
  assert.equal((main.match(/<svg /g) ?? []).length, 4);
  assert.equal((tabs.match(/<svg /g) ?? []).length, 6);
  assert.equal((main.match(/aria-hidden="true"/g) ?? []).length, 4);
});
