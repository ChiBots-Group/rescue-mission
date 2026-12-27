const assert = require('node:assert/strict');
const { test } = require('node:test');
const { builtInArtwork, libraryKinds, resolveMissionArtwork } = require('../../src/artwork-library.js');
const { createMissionDraft } = require('../../src/mission-draft.js');
const { normalizeArtwork, artworkFromBase64, validateMissionArtwork } = require('../../src/mission-artwork.js');
const { exportMissionPackage, importMissionPackage } = require('../../src/mission-package.js');
const { createTwoFloorMission } = require('../../src/two-floor-session.js');
const { createRegistry } = require('../../src/content.js');
const registry = createRegistry(require('../../content/foundation.json'));
const classic = require('../../content/provisional-classic.json');

test('each theme supplies every slot and resolves across the whole Classic mission', () => {
  for (const library of builtInArtwork.libraries) {
    for (const kind of libraryKinds) {
      assert.ok(builtInArtwork.assets.some(asset => asset.id === library.id + '/' + kind));
    }
    const mission = { ...structuredClone(classic), artLibraryRef: library.id };
    const resolved = resolveMissionArtwork(mission);
    assert.equal(resolved.floors[0].wallArtRef, library.id + '/wall');
    assert.equal(resolved.targets[0].appearanceRef, library.id + '/target');
    assert.equal(resolved.fixtures.find(item => item.type === 'closed-door').artworkRef, library.id + '/door');
    const sim = createTwoFloorMission(mission, registry);
    assert.equal(sim.cameraScene().robotArtRef, library.id + '/robot');
    assert.ok(sim.libraryArtwork().has(library.id + '/window'));
    assert.ok(sim.libraryArtwork().has(library.id + '/furniture'));
    assert.ok(sim.libraryArtwork().has(library.id + '/object'));
  }
});

test('library editor overrides survive package export, import and reuse', () => {
  const draft = createMissionDraft(classic);
  draft.setArtLibrary('warehouse', builtInArtwork.libraries);
  const bytes = artworkFromBase64(builtInArtwork.assets.find(asset => asset.id === 'garage/wall').data);
  draft.setLibraryImage('wall', { title: 'Workshop wall', creator: 'Tester', license: 'CC0-1.0' },
    bytes, normalizeArtwork, validateMissionArtwork, libraryKinds);
  const mission = draft.snapshot();
  const id = mission.artLibraryOverrides.wall;
  assert.equal(resolveMissionArtwork(mission).floors[1].wallArtRef, id);
  const imported = importMissionPackage(exportMissionPackage(mission));
  assert.equal(imported.mission.artLibraryOverrides.wall, id);
  assert.equal(imported.mission.artwork[0].title, 'Workshop wall');
  const bundle = { format: 'chibots-art-library-v1', base: mission.artLibraryRef,
    overrides: mission.artLibraryOverrides, artwork: mission.artwork };
  const other = createMissionDraft(classic);
  other.importArtLibrary(bundle, builtInArtwork.libraries, libraryKinds, normalizeArtwork, artworkFromBase64, validateMissionArtwork);
  assert.equal(other.snapshot().artLibraryRef, 'warehouse');
  assert.equal(resolveMissionArtwork(other.snapshot()).floors[0].wallArtRef, other.snapshot().artLibraryOverrides.wall);
  other.resetLibraryImage('wall');
  assert.equal(resolveMissionArtwork(other.snapshot()).floors[0].wallArtRef, 'warehouse/wall');
  other.setArtLibrary('garage', builtInArtwork.libraries);
  assert.equal(resolveMissionArtwork(other.snapshot()).floors[0].wallArtRef, 'garage/wall');
});

test('invalid libraries and overrides are rejected without changing the draft', () => {
  const draft = createMissionDraft(classic);
  assert.throws(() => draft.setArtLibrary('missing', builtInArtwork.libraries));
  assert.throws(() => resolveMissionArtwork({ ...classic, artLibraryRef: 'missing' }));
  assert.throws(() => resolveMissionArtwork({ ...classic, artLibraryOverrides: { wall: 'user-art/art-99' } }));
  assert.equal(draft.snapshot().artLibraryRef, 'classic-inspired');
});
