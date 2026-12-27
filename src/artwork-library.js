'use strict';

const builtInArtwork = typeof module === 'object' ? require('../content/artwork-library.json') : builtInArtworkData;
const libraryItems = new Map(builtInArtwork.assets.map(asset => [asset.id, Object.freeze(asset)]));
const libraryKinds = Object.freeze(['wall', 'floor', 'target', 'elevator', 'obstacle', 'door',
  'zone', 'robot', 'window', 'furniture', 'object']);

function resolveMissionArtwork(input) {
  const mission = structuredClone(input);
  if (!mission.artLibraryRef) {
    if (Object.keys(mission.artLibraryOverrides ?? {}).length) throw Error('Choose a base artwork library first.');
    for (const fixture of mission.fixtures ?? []) {
      if (['closed-door', 'window', 'furniture', 'object'].includes(fixture.type)) {
        fixture.artworkRef ??= 'generic-starter/' + (fixture.type === 'closed-door' ? 'door' : fixture.type);
      }
    }
    return mission;
  }
  if (!builtInArtwork.libraries.some(library => library.id === mission.artLibraryRef)) {
    throw Error('Unknown artwork library: ' + mission.artLibraryRef);
  }
  const overrides = mission.artLibraryOverrides ?? {};
  const custom = new Set((mission.artwork ?? []).map(entry => entry.id));
  for (const [kind, ref] of Object.entries(overrides)) {
    if (!libraryKinds.includes(kind) || !custom.has(ref)) throw Error('Invalid library override: ' + kind);
  }
  const ref = kind => overrides[kind] ?? mission.artLibraryRef + '/' + kind;
  for (const floor of mission.floors) {
    const defaultWall = floor.wallArtRef === undefined && !overrides.wall;
    floor.wallArtRef ??= ref('wall');
    const theme = builtInArtwork.libraries.find(item => item.id === mission.artLibraryRef);
    if (defaultWall && theme.wallVariants) floor.wallArtVariants = theme.wallVariants;
    floor.floorArtRef ??= ref('floor');
  }
  for (const target of mission.targets) target.appearanceRef ??= ref('target');
  for (const endpoint of mission.endpoints) endpoint.artworkRef ??= ref('elevator');
  for (const fixture of mission.fixtures ?? []) {
    fixture.artworkRef ??= ref(fixture.type === 'closed-door' ? 'door' : fixture.type);
  }
  mission.zone.artworkRef ??= ref('zone');
  mission.robotArtRef ??= ref('robot');
  return mission;
}

function getLibraryArtwork(ref, usage) {
  const record = libraryItems.get(ref);
  if (!record || record.usage !== usage) throw Error('Unknown or incompatible ' + usage + ' artwork: ' + ref);
  return record;
}

function missionLibraryArtwork(mission) {
  mission = resolveMissionArtwork(mission);
  const used = new Map();
  function include(ref, usage) {
    if (ref === undefined) return;
    if (String(ref).startsWith('user-art/') && (mission.artwork ?? []).some(item => item.id === ref)) return;
    if (usage === 'target' && (ref === 'core/person' || ref === 'core/marker' || String(ref).startsWith('user-art/'))) return;
    const record = getLibraryArtwork(ref, usage);
    used.set(record.id, record);
  }
  for (const floor of mission.floors) {
    include(floor.wallArtRef, 'wall');
    for (const ref of floor.wallArtVariants ?? []) include(ref, 'wall');
    include(floor.floorArtRef, 'floor');
  }
  for (const target of mission.targets) include(target.appearanceRef, 'target');
  for (const endpoint of mission.endpoints) include(endpoint.artworkRef, 'elevator');
  for (const fixture of mission.fixtures ?? []) include(fixture.artworkRef, fixture.type === 'closed-door' ? 'door' : fixture.type);
  include(mission.zone.artworkRef, 'zone');
  include(mission.robotArtRef, 'robot');
  return used;
}

if (typeof module === 'object') module.exports = { builtInArtwork, getLibraryArtwork, missionLibraryArtwork, resolveMissionArtwork, libraryKinds };
