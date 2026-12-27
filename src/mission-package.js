'use strict';

const packageZip = typeof module === 'object' ? require('./mission-zip.js') : { writeMissionZip, readMissionZip };
const packageArt = typeof module === 'object' ? require('./mission-artwork.js') :
  { artworkFromBase64, normalizeArtwork, validateMissionArtwork };
const packageDraft = typeof module === 'object' ? require('./mission-draft.js').assertEditableDraft : assertEditableDraft;
const packageLibrary = typeof module === 'object' ? require('./artwork-library.js') : { builtInArtwork, missionLibraryArtwork };
const packageDependencyResolver = typeof module === 'object' ? require('./package-dependencies.js').resolvePackageDependencies
  : resolvePackageDependencies;
const packageTextLimit = 1024 * 1024;
const packageBuiltIns = { id: 'core/foundation', version: '0.2.0' };
const artworkDependency = { id: packageLibrary.builtInArtwork.id, version: packageLibrary.builtInArtwork.version };
const bundledPackageDependencies = new Map([
  [packageBuiltIns.id, packageBuiltIns],
  [artworkDependency.id, { ...artworkDependency, compatibleVersions: ['0.1.0'], dependencies: [packageBuiltIns] }]
]);

function packageIdentity(title) {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 64).replace(/^-|-$/g, '');
  return 'community/' + (slug || 'mission');
}

function packageDependencies(manifest) {
  if (Object.hasOwn(manifest, 'dependencies')) {
    if (typeof manifest.packageId !== 'string' || !/^community\/[a-z0-9][a-z0-9-]{0,63}$/.test(manifest.packageId) ||
        typeof manifest.packageVersion !== 'string' ||
        !/^(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})\.(0|[1-9][0-9]{0,8})$/.test(manifest.packageVersion) ||
        Object.hasOwn(manifest, 'builtIns') || Object.hasOwn(manifest, 'artworkLibrary')) {
      throw Error('Invalid public package identity or mixed dependency formats.');
    }
    return manifest.dependencies;
  }
  // Read packs exported before the public manifest was introduced.
  if (manifest.builtIns?.id !== packageBuiltIns.id) throw Error('Missing legacy built-in dependency.');
  const dependencies = [manifest.builtIns];
  if (Object.hasOwn(manifest, 'artworkLibrary')) dependencies.push(manifest.artworkLibrary);
  return dependencies;
}

function exportMissionPackage(mission, kind = 'missionPackage') {
  packageDraft(mission);
  if (!['missionPackage', 'artworkDraft'].includes(kind)) throw Error('Unsupported package type.');
  const art = packageArt.validateMissionArtwork(mission);
  const { artwork, customRobots, ...definition } = mission;
  const profiles = (typeof module === 'object' ? require('./robot-library.js').missionRobotProfiles : missionRobotProfiles)(mission);
  const library = packageLibrary.missionLibraryArtwork(mission);
  const files = new Map();
  const manifest = {
    formatVersion: 1, kind, packageId: packageIdentity(mission.title), packageVersion: '0.1.0',
    title: mission.title, entry: 'mission.json', dependencies: [packageBuiltIns], artwork: []
  };
  if (library.size) manifest.dependencies.push(artworkDependency);
  if (profiles.size) {
    manifest.robots = [];
    for (const robot of profiles.values()) {
      const path = 'robots/' + robot.id.split('/')[1] + '.json';
      manifest.robots.push(path);
      files.set(path, new TextEncoder().encode(JSON.stringify(robot, null, 2)));
    }
  }
  const usedArtwork = new Set([
    ...mission.targets.map(target => target.appearanceRef),
    ...Object.values(mission.artLibraryOverrides ?? {}),
    ...mission.floors.flatMap(floor => [floor.wallArtRef, floor.floorArtRef]),
    ...[...mission.endpoints, ...(mission.fixtures ?? []), mission.zone].map(entity => entity.artworkRef),
    mission.robotArtRef
  ]);
  for (const [id, record] of art) {
    if (kind === 'missionPackage' && !usedArtwork.has(id)) continue;
    const { data, ...metadata } = record;
    const path = 'artwork/' + id.split('/')[1] + '.' + record.extension;
    manifest.artwork.push({ ...metadata, path });
    files.set(path, packageArt.artworkFromBase64(data));
  }
  const encode = value => new TextEncoder().encode(JSON.stringify(value, null, 2));
  const definitionBytes = encode(definition);
  if (definitionBytes.length > packageTextLimit) throw Error('Mission definition exceeds 1 MB.');
  files.set('mission.json', definitionBytes);
  files.set('manifest.json', encode(manifest));
  return packageZip.writeMissionZip(files);
}

function importMissionPackage(bytes) {
  const files = packageZip.readMissionZip(bytes);
  function readJson(path) {
    const data = files.get(path);
    if (!data || data.length > packageTextLimit) throw Error('Missing or oversized package file: ' + path);
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data));
  }
  const manifest = readJson('manifest.json');
  if (!manifest || manifest.formatVersion !== 1 || !['missionPackage', 'artworkDraft'].includes(manifest.kind) ||
      typeof manifest.title !== 'string' || manifest.title.length > 80 || manifest.entry !== 'mission.json' ||
      !Array.isArray(manifest.artwork) || manifest.artwork.length > 24) throw Error('Unsupported mission package manifest.');
  const requested = packageDependencies(manifest);
  const dependencies = packageDependencyResolver(requested, bundledPackageDependencies);
  if (!requested.some(entry => entry.id === packageBuiltIns.id)) {
    throw Error('Missing declared dependency: ' + packageBuiltIns.id + '.');
  }
  const definition = readJson('mission.json');
  packageDraft(definition);
  if (Object.hasOwn(definition, 'artwork') || Object.hasOwn(definition, 'customRobots') || manifest.title !== definition.title) throw Error('Invalid package mission definition.');
  const expected = new Set(['manifest.json', 'mission.json']);
  const robotPaths = manifest.robots ?? [];
  if (!Array.isArray(robotPaths) || robotPaths.length > 12) throw Error('Invalid robot manifest.');
  const customRobots = robotPaths.map(path => {
    if (typeof path !== 'string' || !/^robots\/robot-[1-9][0-9]*\.json$/.test(path) || expected.has(path)) throw Error('Invalid robot path.');
    const robot = readJson(path);
    if (path !== 'robots/' + robot.id?.split('/')[1] + '.json') throw Error('Robot path does not match its ID.');
    expected.add(path);
    return robot;
  });
  (typeof module === 'object' ? require('./robot-library.js').missionRobotProfiles : missionRobotProfiles)({ customRobots });
  const artwork = manifest.artwork.map(record => {
    const path = record?.path;
    if (expected.has(path) || !files.has(path)) throw Error('Missing or duplicate artwork file.');
    const art = packageArt.normalizeArtwork(record, files.get(path));
    const expectedPath = 'artwork/' + art.id.split('/')[1] + '.' + art.extension;
    if (path !== expectedPath || art.mime !== record.mime || (record.extension !== undefined && art.extension !== record.extension) || art.width !== record.width || art.height !== record.height) {
      throw Error('Artwork does not match its manifest.');
    }
    expected.add(path);
    return art;
  });
  if (expected.size !== files.size) throw Error('The archive includes undeclared files.');
  const mission = { ...definition, ...(artwork.length ? { artwork } : {}), ...(customRobots.length ? { customRobots } : {}) };
  packageArt.validateMissionArtwork(mission);
  const library = packageLibrary.missionLibraryArtwork(mission);
  if (library.size && !requested.some(entry => entry.id === artworkDependency.id)) throw Error('Built-in artwork dependency is missing from the manifest.');
  return { kind: manifest.kind, mission, dependencies: [...dependencies.values()].map(({ id, version }) => ({ id, version })) };
}

// Standalone libraries use the same bounded, stored ZIP format as mission packages.
function writeArtworkLibraryZip(bundle) {
  if (bundle?.format !== 'chibots-art-library-v1' || !Array.isArray(bundle.artwork)) throw Error('Invalid library.');
  const files = new Map();
  const artwork = bundle.artwork.map(record => {
    const { data, ...metadata } = record;
    const path = 'artwork/' + record.id.split('/')[1] + '.' + record.extension;
    if (files.has(path)) throw Error('Duplicate library image.');
    files.set(path, packageArt.artworkFromBase64(data));
    return { ...metadata, path };
  });
  files.set('library.json', new TextEncoder().encode(JSON.stringify({ ...bundle, artwork }, null, 2)));
  return packageZip.writeMissionZip(files);
}

function readArtworkLibraryZip(bytes) {
  const files = packageZip.readMissionZip(bytes);
  const manifest = files.get('library.json');
  if (!manifest || manifest.length > packageTextLimit) throw Error('Missing or oversized library manifest.');
  const bundle = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifest));
  if (bundle?.format !== 'chibots-art-library-v1' || !Array.isArray(bundle.artwork) || bundle.artwork.length > 24) {
    throw Error('Unsupported artwork library.');
  }
  const expected = new Set(['library.json']);
  bundle.artwork = bundle.artwork.map(record => {
    const path = record.path;
    if (expected.has(path) || !files.has(path)) throw Error('Missing or duplicate library image.');
    const art = packageArt.normalizeArtwork(record, files.get(path));
    if (path !== 'artwork/' + art.id.split('/')[1] + '.' + art.extension) throw Error('Invalid library image path.');
    expected.add(path);
    return art;
  });
  if (expected.size !== files.size) throw Error('Library ZIP includes undeclared files.');
  return bundle;
}

if (typeof module === 'object') module.exports = { exportMissionPackage, importMissionPackage, writeArtworkLibraryZip, readArtworkLibraryZip };
