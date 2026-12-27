const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { createMissionDraft, createMissionStarter } = require('../../src/mission-draft.js');
const { inspectArtwork, normalizeArtwork, validateMissionArtwork } = require('../../src/mission-artwork.js');
const { exportMissionPackage, importMissionPackage } = require('../../src/mission-package.js');
const { writeMissionZip, readMissionZip } = require('../../src/mission-zip.js');
const { createTwoFloorMission } = require('../../src/two-floor-session.js');
const { createRegistry } = require('../../src/content.js');

const records = require('../../content/foundation.json');
const sample = Uint8Array.from(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', 'base64'));
const template = require('../../content/two-floor.json');

function addArt(draft, targetId = 'blue') {
  draft.attachArtwork(targetId, { title: 'Red test pixel', creator: 'Test author', license: 'CC0' },
    sample, normalizeArtwork, validateMissionArtwork);
}

test('validates artwork headers and rejects oversized dimensions and arbitrary data', () => {
  assert.deepEqual(inspectArtwork(sample), { mime: 'image/png', extension: 'png', width: 1, height: 1 });
  const oversized = sample.slice();
  new DataView(oversized.buffer).setUint32(16, 2048);
  assert.throws(() => inspectArtwork(oversized), /1024/);
  assert.throws(() => inspectArtwork(new Uint8Array(32)), /malformed/);
});

test('custom art, attribution, and exact bytes survive a ZIP and use the shared simulator', () => {
  const draft = createMissionDraft(template);
  addArt(draft);
  const mission = draft.snapshot();
  const formatted = exportMissionPackage(mission);
  const { kind, mission: reopened } = importMissionPackage(formatted);
  assert.equal(kind, 'missionPackage');
  assert.deepEqual(reopened, mission);
  const files = readMissionZip(formatted);
  assert.deepEqual(files.get('artwork/art-1.png'), sample);
  assert.equal(JSON.parse(new TextDecoder().decode(files.get('manifest.json'))).artwork[0].license, 'CC0');

  const sim = createTwoFloorMission(reopened, createRegistry(records));
  sim.start();
  for (let tick = 0; tick < 100; tick++) sim.step({ linear: 1 });
  sim.step({ elevator: true });
  for (let tick = 0; tick < 90; tick++) sim.step();
  assert.equal(sim.cameraScene().sprites[0].asset.artworkId, 'user-art/art-1');
  assert.equal(sim.artwork().get('user-art/art-1').creator, 'Test author');
  for (let tick = 0; tick < 35; tick++) sim.step({ linear: 1 });
  sim.step({ recover: true });
  assert.equal(sim.observe().carrying, true);
  assert.equal(sim.cameraScene().asset.artworkId, 'user-art/art-1');
});

test('art-bearing drafts remain editable and publishing excludes unused artwork', () => {
  const draft = createMissionDraft(template);
  addArt(draft);
  addArt(draft);
  const mission = draft.snapshot();
  const editable = importMissionPackage(exportMissionPackage(mission, 'artworkDraft'));
  assert.equal(editable.kind, 'artworkDraft');
  assert.equal(editable.mission.artwork.length, 2);
  const restored = createMissionDraft(template);
  restored.openDraft(editable.mission);
  assert.deepEqual(restored.snapshot(), mission);
  assert.throws(() => restored.replaceDraft(restored.exportDraft()), /ZIP/);
  const published = importMissionPackage(exportMissionPackage(mission));
  assert.deepEqual(published.mission.artwork.map(record => record.id), ['user-art/art-2']);
  assert.equal(published.mission.targets[0].appearanceRef, 'user-art/art-2');
  draft.undo();
  assert.equal(draft.snapshot().artwork.length, 1);
});

test('packages reject unsafe names, undeclared files, corrupt bytes and missing artwork', () => {
  assert.throws(() => writeMissionZip(new Map([['../mission.json', sample]])), /Invalid package file/);
  const draft = createMissionDraft(template);
  addArt(draft);
  const archive = exportMissionPackage(draft.snapshot());
  const corrupt = archive.slice();
  corrupt[50] ^= 1;
  assert.throws(() => importMissionPackage(corrupt), /ZIP/);
  const entries = readMissionZip(archive);
  entries.set('extra.json', new Uint8Array(1));
  assert.throws(() => importMissionPackage(writeMissionZip(entries)), /undeclared/);
  entries.delete('extra.json');
  entries.delete('artwork/art-1.png');
  assert.throws(() => importMissionPackage(writeMissionZip(entries)), /Missing/);
  const mission = draft.snapshot();
  mission.artwork.pop();
  assert.throws(() => exportMissionPackage(mission), /Missing custom artwork/);
});

test('an independent target-free course packages and loads with no artwork', () => {
  const mission = createMissionStarter(template, 'navigation');
  const { mission: reopened } = importMissionPackage(exportMissionPackage(mission));
  assert.deepEqual(reopened, mission);
  assert.equal(createTwoFloorMission(reopened, createRegistry(records)).observe().total, 0);
});

test('WebP file metadata is accepted and preserved byte for byte', () => {
  const bytes = Uint8Array.from(Buffer.from('UklGRhwAAABXRUJQVlA4TA8AAAAvAAAAAAcQ/Y/+ByKi/wEA', 'base64'));
  assert.deepEqual(inspectArtwork(bytes), { mime: 'image/webp', extension: 'webp', width: 1, height: 1 });
  const draft = createMissionDraft(template);
  draft.attachArtwork('blue', { title: 'WebP pixel', creator: 'Test author', license: 'CC0' },
    bytes, normalizeArtwork, validateMissionArtwork);
  const archive = exportMissionPackage(draft.snapshot());
  assert.deepEqual(readMissionZip(archive).get('artwork/art-1.webp'), bytes);
  assert.equal(importMissionPackage(archive).mission.artwork[0].mime, 'image/webp');
});

test('portable game opens a mission ZIP and exposes the imported artwork credits', async () => {
  const { Script } = require('node:vm');
  const draft = createMissionDraft(template);
  addArt(draft);
  const archive = exportMissionPackage(draft.snapshot());

  const nodes = new Map();
  function makeNode() {
    return { value: '', options: [], children: [], dataset: {}, style: { setProperty() {} },
      add(option) { this.options.push(option); },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      focus() {}, setAttribute() {}, removeAttribute() {},
      before() {}, insertBefore() {}, addEventListener() {}, getContext: () => ({})
    };
  }
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, { ...makeNode(), hidden: id === 'editor' });
    return nodes.get(id);
  }
  const env = {
    structuredClone, Uint8Array, TextEncoder, TextDecoder, atob, btoa, Blob, URL,
    Image: class { async decode() { this.naturalWidth = this.naturalHeight = 1; } },
    Option: class { constructor(text, value) { Object.assign(this, { text, value }); } },
    requestAnimationFrame() {}, navigator: {}, performance: { now: () => 0 },
    window: { addEventListener() {}, confirm() { throw Error("Unexpected confirmation"); } },
    document: { body: makeNode(), getElementById: node, createElement: makeNode, querySelectorAll: () => [],
      addEventListener() {} }
  };
  const html = readFileSync('dist/foundation/index.html', 'utf8');
  new Script(html.match(/<script>\n([\s\S]*)<\/script>/)[1]).runInNewContext(env);
  node('open-mission-package').files = [{ size: archive.length, arrayBuffer: async () => archive.buffer }];
  await node('open-mission-package').onchange();
  assert.equal(node('briefing-title').textContent, template.title);
  assert.equal(node('briefing').hidden, false);
  assert.equal(node('play-screen').hidden, true);
  assert.equal(node('package-attribution').hidden, false);
  assert.match(node('package-credits').children[0].textContent, /Test author.*CC0/);
  assert.match(node('package-status').textContent, /Mission ZIP opened/);
});

test('creator prefill survives page startup and works when storage is refused', () => {
  const { Script } = require('node:vm');
  const source = readFileSync('src/browser-artwork.js', 'utf8');
  const script = new Script(source + '\n({ rememberArtworkCreator, artworkLicenseValue })');
  const saved = new Map();
  const storage = { getItem: key => saved.get(key), setItem: (key, value) => saved.set(key, value) };
  const page = script.runInNewContext({ localStorage: storage });
  assert.equal(page.rememberArtworkCreator(), '');
  assert.equal(page.rememberArtworkCreator('  Sample Creator  '), 'Sample Creator');
  assert.equal(script.runInNewContext({ localStorage: storage }).rememberArtworkCreator(), 'Sample Creator');
  const blocked = script.runInNewContext({ get localStorage() { throw Error('Unavailable'); } });
  assert.equal(blocked.rememberArtworkCreator(), '');
  assert.equal(blocked.rememberArtworkCreator('Local credit'), 'Local credit');
});

test('license selection writes a standard identifier or explicit permission terms', () => {
  const { artworkLicenseValue } = require('../../src/browser-artwork.js');
  assert.equal(artworkLicenseValue('CC-BY-SA-4.0', 'ignored'), 'CC-BY-SA-4.0');
  assert.equal(artworkLicenseValue('other', '  Shared with explicit permission  '), 'Shared with explicit permission');
  assert.throws(() => artworkLicenseValue('', ''), /Choose/);
  assert.throws(() => artworkLicenseValue('other', ''), /Enter/);
});

test('built-in libraries contain sized PNGs with artwork and provenance metadata', () => {
  const { builtInArtwork, getLibraryArtwork } = require('../../src/artwork-library.js');
  for (const library of builtInArtwork.libraries) {
    for (const usage of ['wall', 'floor', 'target', 'elevator', 'obstacle', 'door', 'zone', 'robot']) {
      const art = getLibraryArtwork(library.id + '/' + usage, usage);
      assert.equal(art.library, library.id);
      assert.ok(art.creator && art.license && art.provenance);
      const header = inspectArtwork(Uint8Array.from(Buffer.from(art.data, 'base64')));
      assert.deepEqual([header.width, header.height], [art.width, art.height]);
      if (library.id !== 'generic-starter') assert.deepEqual([header.width, header.height], [128, 128]);
    }
  }
  assert.throws(() => getLibraryArtwork('generic-starter/target', 'floor'), /incompatible/);
});

test('library selections survive export and retain visual-only entity overrides', () => {
  const { getLibraryArtwork, builtInArtwork } = require('../../src/artwork-library.js');
  const draft = createMissionDraft(template);
  draft.applyLibraryArtwork('wall', 'ground', '', 'classic-inspired/wall', getLibraryArtwork);
  draft.applyLibraryArtwork('floor', 'ground', '', 'generic-starter/floor', getLibraryArtwork);
  draft.applyLibraryArtwork('target', 'upper', 'target:blue', 'classic-inspired/target', getLibraryArtwork);
  draft.applyLibraryArtwork('elevator', 'ground', 'elevator:ground-lift', 'classic-inspired/elevator', getLibraryArtwork);
  assert.throws(() => draft.applyLibraryArtwork('obstacle', 'upper', 'target:blue', 'generic-starter/obstacle',
    getLibraryArtwork), /Select an obstacle|Select a obstacle/);
  const mission = draft.snapshot();
  const zip = exportMissionPackage(mission);
  const manifest = JSON.parse(new TextDecoder().decode(readMissionZip(zip).get('manifest.json')));
  assert.deepEqual(manifest.dependencies, [
    { id: 'core/foundation', version: '0.2.0' },
    { id: builtInArtwork.id, version: builtInArtwork.version }
  ]);
  assert.deepEqual(manifest.artwork, []);
  const reloaded = importMissionPackage(zip).mission;
  const simulator = createTwoFloorMission(reloaded, createRegistry(records));
  assert.equal(simulator.cameraScene().floorArtRef, 'generic-starter/floor');
  assert.equal(simulator.cameraScene().wallArtRef, 'classic-inspired/wall');
  assert.equal(simulator.cameraScene().elevators[0].artworkRef, 'classic-inspired/elevator');
  assert.equal(reloaded.targets[0].definitionRef, template.targets[0].definitionRef);
  assert.deepEqual([...simulator.libraryArtwork().keys()].sort(), [
    'classic-inspired/wall', 'classic-inspired/elevator', 'classic-inspired/target', 'generic-starter/floor',
    'warehouse/elevator',
    'warehouse/wall', 'warehouse/wall-2', 'warehouse/wall-3',
    'warehouse/target', 'warehouse/floor', 'warehouse/zone', 'warehouse/robot'
  ].sort());
  const files = readMissionZip(zip);
  manifest.dependencies[1].version = '99.0.0';
  files.set('manifest.json', new TextEncoder().encode(JSON.stringify(manifest)));
  assert.throws(() => importMissionPackage(writeMissionZip(files)), /Incompatible dependency: chibots-artwork/);
  draft.undo();
  assert.equal(draft.snapshot().endpoints[0].artworkRef, undefined);
});

test('public manifests validate missing, duplicate, ranged and unsupported dependencies', () => {
  const files = readMissionZip(exportMissionPackage(createMissionStarter(template, 'navigation')));
  const seed = JSON.parse(new TextDecoder().decode(files.get('manifest.json')));
  const rewrite = edit => {
    const manifest = structuredClone(seed);
    edit(manifest);
    files.set('manifest.json', new TextEncoder().encode(JSON.stringify(manifest)));
    return writeMissionZip(files);
  };
  assert.throws(() => importMissionPackage(rewrite(manifest => { manifest.dependencies = []; })), /Missing declared dependency/);
  assert.throws(() => importMissionPackage(rewrite(manifest => {
    manifest.dependencies.push({ id: 'community/missing-art', version: '1.0.0' });
  })), /Missing dependency: community\/missing-art/);
  assert.throws(() => importMissionPackage(rewrite(manifest => manifest.dependencies.push(manifest.dependencies[0]))),
    /Duplicate dependency/);
  assert.throws(() => importMissionPackage(rewrite(manifest => {
    manifest.dependencies[0].version = '1.0.0';
  })), /requires 1.0.0, but this build has 0.2.0/);
  const compatible = importMissionPackage(rewrite(manifest => {
    manifest.dependencies[0] = { id: 'core/foundation', minVersion: '0.2.0', maxVersionExclusive: '0.3.0' };
    manifest.packageVersion = '1.0.1';
  }));
  assert.deepEqual(compatible.dependencies, [
    { id: 'core/foundation', version: '0.2.0' }, { id: 'chibots-artwork', version: '0.2.0' }
  ]);
  const legacy = importMissionPackage(rewrite(manifest => {
    manifest.builtIns = manifest.dependencies[0];
    manifest.artworkLibrary = manifest.dependencies[1];
    delete manifest.dependencies;
    delete manifest.packageId;
    delete manifest.packageVersion;
  }));
  assert.equal(legacy.kind, 'missionPackage');
});

test('dependency resolution detects conflicts and cycles in the bundled graph', () => {
  const { resolvePackageDependencies } = require('../../src/package-dependencies.js');
  const a = { id: 'test/a', version: '1.0.0' };
  const b = { id: 'test/b', version: '1.0.0' };
  const cycle = new Map([
    [a.id, { ...a, dependencies: [b] }],
    [b.id, { ...b, dependencies: [a] }]
  ]);
  assert.throws(() => resolvePackageDependencies([a], cycle), /Dependency cycle/);
  const conflict = new Map([
    [a.id, { ...a, dependencies: [{ ...b, version: '2.0.0' }] }],
    [b.id, b]
  ]);
  assert.throws(() => resolvePackageDependencies([a, b], conflict), /Incompatible dependency: test\/b/);
  assert.throws(() => resolvePackageDependencies([{ id: a.id, minVersion: '1.0.0', maxVersionExclusive: '1.0.0' }],
    conflict), /exclusive maximum/);
});

test('both schema files ship in the portable app and describe exported manifest fields', () => {
  const schema = require('../../content/schemas/mission-package-v1.schema.json');
  const definitionSchema = require('../../content/schemas/mission-definition-v1.schema.json');
  const html = readFileSync('dist/foundation/index.html', 'utf8');
  assert.match(html, /Download manifest schema/);
  assert.match(html, /Download mission schema/);
  assert.ok(html.includes(schema.$id));
  assert.ok(html.includes(definitionSchema.$id));
  const archive = readMissionZip(exportMissionPackage(template));
  const manifest = JSON.parse(new TextDecoder().decode(archive.get('manifest.json')));
  const definition = JSON.parse(new TextDecoder().decode(archive.get(manifest.entry)));
  for (const key of schema.required) assert.ok(Object.hasOwn(manifest, key), key);
  for (const key of definitionSchema.required) assert.ok(Object.hasOwn(definition, key), key);
  assert.equal(manifest.formatVersion, schema.properties.formatVersion.const);
  assert.equal(manifest.entry, schema.properties.entry.const);
});

test('mission artwork is reusable, credit edits are undoable, and unused art stays in the draft', () => {
  const draft = createMissionDraft(template);
  draft.attachArtwork(null, { title: 'Shared image', creator: 'Original credit', license: 'CC0-1.0' },
    sample, normalizeArtwork, validateMissionArtwork);
  const [image] = draft.snapshot().artwork;
  assert.ok(draft.snapshot().targets.every(target => target.appearanceRef !== image.id));
  assert.equal(importMissionPackage(exportMissionPackage(draft.snapshot(), 'artworkDraft')).mission.artwork.length, 1);
  draft.updateArtwork(normalizeArtwork({ ...image, creator: 'Updated credit' }, sample), validateMissionArtwork);
  draft.undo();
  assert.equal(draft.snapshot().artwork[0].creator, 'Original credit');
  draft.redo();
  for (const target of draft.snapshot().targets) {
    draft.setEntity('target:' + target.id, {
      x: Math.floor(target.x), y: Math.floor(target.y), appearance: image.id
    });
  }
  const { mission } = importMissionPackage(exportMissionPackage(draft.snapshot()));
  assert.equal(mission.artwork[0].creator, 'Updated credit');
  assert.ok(mission.targets.every(target => target.appearanceRef === image.id));
});
