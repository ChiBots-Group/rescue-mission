'use strict';

const builtInArtwork = typeof module === 'object' ? require('../content/artwork-library.json') : builtInArtworkData;
const libraryItems = new Map(builtInArtwork.assets.map(asset => [asset.id, Object.freeze(asset)]));

function getLibraryArtwork(ref, usage) {
  const record = libraryItems.get(ref);
  if (!record || record.usage !== usage) throw Error('Unknown or incompatible ' + usage + ' artwork: ' + ref);
  return record;
}

function missionLibraryArtwork(mission) {
  const used = new Map();
  function include(ref, usage) {
    if (ref === undefined) return;
    if (usage === 'target' && (ref === 'core/person' || ref === 'core/marker' || String(ref).startsWith('user-art/'))) return;
    const record = getLibraryArtwork(ref, usage);
    used.set(record.id, record);
  }
  for (const floor of mission.floors) {
    include(floor.wallArtRef, 'wall');
    include(floor.floorArtRef, 'floor');
  }
  for (const target of mission.targets) include(target.appearanceRef, 'target');
  for (const endpoint of mission.endpoints) include(endpoint.artworkRef, 'elevator');
  for (const fixture of mission.fixtures ?? []) include(fixture.artworkRef, fixture.type);
  include(mission.zone.artworkRef, 'zone');
  include(mission.robotArtRef, 'robot');
  return used;
}

if (typeof module === 'object') module.exports = { builtInArtwork, getLibraryArtwork, missionLibraryArtwork };
