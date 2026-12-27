const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { Script } = require('node:vm');
const { collectDraftDiagnostics } = require('../../src/draft-validation.js');
const { createMissionDraft, createMissionStarter } = require('../../src/mission-draft.js');
const { createRegistry } = require('../../src/content.js');
const { createTwoFloorMission } = require('../../src/two-floor-session.js');
const template = require('../../content/two-floor.json');
const registry = createRegistry(require('../../content/foundation.json'));
const validate = snapshot => createTwoFloorMission(snapshot, registry);

test('paint and erase preserve the built-in template and restore floor data on undo and redo', () => {
  const draft = createMissionDraft(template);
  assert.equal(draft.paint('ground', 0, 2, false), false);
  assert.equal(draft.paint('ground', -1, 2, true), false);
  assert.equal(draft.paint('ground', 2, 1, true), true);
  assert.equal(draft.dirty(), true);
  assert.equal(template.floors[0].tiles[1][2], '0');
  assert.equal(draft.snapshot().floors[0].tiles[1][2], '1');
  draft.undo();
  assert.equal(draft.dirty(), false);
  draft.redo();
  assert.equal(draft.snapshot().floors[0].tiles[1][2], '1');
  assert.equal(draft.paint('ground', 2, 1, false), true);
  assert.equal(draft.snapshot().floors[0].tiles[1][2], '0');
});

test('draft import allows a repairable draft and rejects malformed or unsupported input atomically', () => {
  const source = createMissionDraft(template);
  source.title('Community rescue');
  source.paint('upper', 4, 1, true);
  const target = createMissionDraft(template);
  target.replaceDraft(source.exportDraft());
  assert.deepEqual(target.snapshot(), source.snapshot());
  assert.equal(target.dirty(), false);
  assert.equal(target.canUndo(), false);
  const bad = JSON.parse(source.exportDraft());
  bad.formatVersion = 9;
  assert.throws(() => target.replaceDraft(JSON.stringify(bad)), /format version/);
  bad.formatVersion = 1;
  bad.mission.floors[0].tiles[2] = '1100001';
  target.replaceDraft(JSON.stringify(bad));
  assert.equal(target.snapshot().floors[0].tiles[2], '1100001');
  const blocked = collectDraftDiagnostics(target.snapshot(), validate);
  assert.equal(blocked.simulation, undefined);
  const spawn = blocked.issues.find(issue => issue.entityKey === 'spawn');
  assert.equal(spawn.severity, 'error');
  assert.deepEqual([spawn.floorId, spawn.x, spawn.y], ['ground', 1, 2]);
  target.paint('ground', 1, 2, false);
  assert.ok(collectDraftDiagnostics(target.snapshot(), validate).simulation);
  const repaired = target.snapshot();
  bad.mission.floors[0].tiles[2] = '11';
  assert.throws(() => target.replaceDraft(JSON.stringify(bad)), /rectangular/);
  assert.deepEqual(target.snapshot(), repaired);
});

test('testing an unsaved snapshot leaves editor state and undo history intact', () => {
  const draft = createMissionDraft(template);
  draft.title('Testing my changes');
  draft.paint('ground', 2, 1, true);
  const original = draft.exportDraft();
  const sim = validate(draft.snapshot());
  sim.start();
  for (let tick = 0; tick < 100; tick++) sim.step({ linear: 1 });
  sim.step({ elevator: true });
  for (let tick = 0; tick < 90; tick++) sim.step();
  assert.equal(sim.observe().floorLabel, 'Upper Floor');
  assert.equal(draft.exportDraft(), original);
  draft.undo();
  assert.equal(draft.snapshot().floors[0].tiles[1][2], '0');
  assert.equal(draft.snapshot().title, 'Testing my changes');
});

test('bundled editor paints, tests, and opens an incomplete draft for repair', async () => {
  const html = readFileSync('dist/foundation/index.html', 'utf8');
  const source = html.match(/<script>\n([\s\S]*)<\/script>/)[1];
  const nodes = new Map();
  function makeNode(id) {
    return {
      id, value: id === 'edit-tool' ? 'wall' : '', hidden: id === 'editor', style: { setProperty() {} },
      dataset: {}, options: [], children: [], listeners: {}, scrollLeft: 0, scrollTop: 0,
      addEventListener(event, fn) { this.listeners[event] = fn; },
      classList: { add() {}, remove() {} },
      contains(child) { return this.children.includes(child); },
      closest() { return this; },
      setPointerCapture(id) { this.capture = id; },
      hasPointerCapture(id) { return this.capture === id; },
      releasePointerCapture() { this.capture = null; }, setAttribute(key, value) { this[key] = value; }, removeAttribute(key) { delete this[key]; },
      add(option) { this.options.push(option); this.value ||= option.value; },
      replaceChildren(...children) { this.options = []; this.children = children; this.value = ''; },
      append(...children) { this.children.push(...children); },
      querySelectorAll() { return this.children.flatMap(child => child.children ?? []).filter(child => child.checked); }, before() {}, insertBefore() {}, focus() { this.focused = true; },
      getContext: () => ({})
    };
  }
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, makeNode(id));
    return nodes.get(id);
  }
  let hoveredTile;
  let approveDiscard = false;
  const confirmations = [];
  const environment = {
    structuredClone, performance: { now: () => 0 },
    document: {
      body: makeNode('body'), getElementById: node, querySelectorAll: () => [],
      createElement: tag => makeNode(tag), createTextNode: text => ({ textContent: text }), elementFromPoint: () => hoveredTile, addEventListener() {}
    },
    window: { addEventListener() {}, confirm(message) { confirmations.push(message); return approveDiscard; } }, navigator: {}, requestAnimationFrame() {},
    Option: class { constructor(text, value) { Object.assign(this, { text, value }); } }
  };
  new Script(source).runInNewContext(environment);
  node('create-mission').onclick();
  assert.equal(node('editor').hidden, false);
  const grid = node('edit-grid');
  const width = 7;
  const first = grid.children[width + 1];
  assert.equal(first.tabIndex, 0);
  grid.listeners.keydown({ key: 'ArrowRight', target: first, preventDefault() {} });
  assert.equal(first.tabIndex, -1);
  assert.equal(grid.children[width + 2].tabIndex, 0);
  assert.equal(grid.children[width + 2].focused, true);
  node('edit-tool').value = 'inspect';
  node('edit-tool').onchange();
  grid.children[2 * width + 1].onclick();
  assert.equal(node('inspect-selection').textContent, 'Selected: Robot start');
  assert.equal(grid.children[2 * width + 1].dataset.inspected, 'true');
  assert.equal(node('edit-dirty').textContent, '');
  node('edit-tool').value = 'wall';
  node('edit-tool').onchange();
  node('edit-floor').value = 'upper';
  node('edit-floor').onchange();
  const tile = () => node('edit-grid').children[9];
  assert.equal(tile().className, 'floor-tile');
  tile().onclick();
  assert.equal(tile().className, 'wall-tile');
  node('edit-test').onclick();
  assert.equal(node('editor').hidden, true);
  assert.equal(node('exit-test').hidden, false);
  node('exit-test').onclick();
  assert.equal(node('editor').hidden, false);
  assert.equal(node('edit-floor').value, 'upper');
  assert.equal(tile().className, 'wall-tile');
  node('edit-undo').onclick();
  assert.equal(tile().className, 'floor-tile');
  node('edit-floor-name').value = 'Annex';
  node('edit-floor-width').value = '7';
  node('edit-floor-height').value = '5';
  node('edit-add-floor').onclick();
  const annex = node('edit-floor').value;
  assert.equal(node('edit-floor').options.at(-1).text, 'Annex');
  node('edit-tool').value = 'target';
  tile().onclick();
  assert.equal(tile().textContent, 'T');
  node('edit-tool').value = 'elevator';
  node('edit-grid').children[8].onclick();
  assert.match(node('edit-status').textContent, /First endpoint/);
  node('edit-floor').value = 'ground';
  node('edit-floor').onchange();
  node('edit-grid').children[8].onclick();
  assert.equal(node('edit-grid').children[8].textContent, 'E');
  node('edit-floor').value = annex;
  node('edit-floor').onchange();
  assert.equal(node('edit-grid').children[8].textContent, 'E');
  node('edit-undo').onclick();
  assert.equal(node('edit-grid').children[8].textContent, '·');
  node('resize-width').value = 8;
  node('resize-height').value = 6;
  node('apply-resize').onclick();
  assert.equal(node('edit-grid').children.length, 48);
  node('inspect-entity').value = node('inspect-entity').options[0].value;
  node('inspect-entity').onchange();
  node('inspect-art').value = 'core/marker';
  node('apply-entity').onclick();
  assert.equal(node('inspect-art').value, 'core/marker');
  node('objective-title').value = 'Recover one';
  node('objective-state').value = 'secured';
  node('objective-count').value = 1;
  node('apply-objective').onclick();
  assert.equal(node('objective-title').value, 'Recover one');
  assert.equal(node('objective-state').value, 'secured');
  node('new-mission').onclick();
  node('new-one-floor').onclick();
  assert.match(confirmations.at(-1), /Discard unsaved edits/);
  assert.equal(node('edit-floor').options.length, 3);
  assert.equal(node('edit-objective').options[0].text, 'Recover one');
  approveDiscard = true;
  node('new-one-floor').onclick();
  assert.equal(node('edit-floor').options.length, 1);
  assert.equal(node('edit-undo').disabled, true);
  assert.match(node('guide-step').textContent, /Step 1 of 4/);
  node('guide-next').onclick();
  node('guide-next').onclick();
  node('guide-next').onclick();
  assert.match(node('guide-step').textContent, /Test and save/);
  node('edit-test').onclick();
  assert.equal(node('lift').hidden, true);
  node('exit-test').onclick();
  assert.match(node('guide-step').textContent, /Test and save/);

  node('new-mission').onclick();
  node('new-two-floor').onclick();
  assert.equal(node('edit-floor').options.length, 2);
  node('guide-next').onclick();
  node('guide-next').onclick();
  assert.match(node('guide-step').textContent, /Connect the floors/);
  node('guide-next').onclick();
  assert.match(node('edit-status').textContent, /Place a linked elevator/);
  node('edit-test').onclick();
  assert.equal(node('editor').hidden, false);
  assert.match(node('edit-status').textContent, /Place a linked elevator/);
  node('edit-grid').children[18].onclick();
  node('edit-floor').value = 'upper';
  node('edit-floor').onchange();
  node('edit-grid').children[18].onclick();
  node('guide-next').onclick();
  assert.match(node('guide-step').textContent, /Review objectives/);
  node('guide-next').onclick();
  node('edit-test').onclick();
  assert.equal(node('lift').hidden, false);

});

test('authored floor, rescue target, and paired elevator work in the shared simulator', () => {
  const draft = createMissionDraft(template);
  assert.throws(() => draft.addFloor('', 7, 5), /name/);
  assert.throws(() => draft.addFloor('Bad dimensions', 4, 5), /width/);
  const annex = draft.addFloor('Annex', 8, 6);
  assert.equal(draft.snapshot().floors.at(-1).tiles[0], '11111111');
  draft.place('spawn', 'ground', 2, 1, 0);
  draft.place('zone', 'ground', 2, 1);
  assert.throws(() => draft.place('target', annex, 0, 1), /open interior/);
  draft.place('target', annex, 3, 1);
  draft.remove('upper', 2, 2);
  draft.remove('upper', 1, 2);
  const ground = { floorId: 'ground', x: 2, y: 1, heading: 0 };
  const upstairs = { floorId: annex, x: 2, y: 1, heading: 0 };
  assert.throws(() => draft.placePair(ground, { ...ground, y: 2 }, 0), /another floor/);
  draft.placePair(ground, upstairs, 0);
  const saved = draft.exportDraft();
  draft.undo();
  assert.equal(draft.snapshot().endpoints.length, 2);
  draft.redo();
  assert.equal(draft.exportDraft(), saved);

  const restored = createMissionDraft(template);
  restored.replaceDraft(saved, validate);
  const sim = validate(restored.snapshot());
  sim.start();
  function useElevator() {
    sim.step({ elevator: true });
    for (let tick = 0; tick < 90; tick++) sim.step();
  }
  useElevator();
  assert.equal(sim.observe().floorLabel, 'Annex');
  for (let tick = 0; tick < 10; tick++) sim.step({ linear: 1 });
  sim.step({ recover: true });
  assert.equal(sim.observe().carrying, true);
  useElevator();
  assert.equal(sim.observe().floorLabel, 'Ground Floor');
  sim.step({ recover: true });
  assert.equal(sim.observe().phase, 'complete');

  restored.remove(annex, 2, 1);
  assert.equal(restored.snapshot().endpoints.length, 2);
  restored.undo();
  assert.equal(restored.exportDraft(), saved);
});

test('resize preserves interiors, reports lost walls and rejects clipping entities', () => {
  const draft = createMissionDraft(template);
  draft.paint('upper', 5, 1, true);
  assert.deepEqual(draft.assessResize('upper', 6, 5), { changed: true, removedWalls: 1 });
  assert.throws(() => draft.resizeFloor('upper', 5, 5), /Move or remove.*elevator/);
  draft.resizeFloor('upper', 6, 5);
  assert.equal(draft.snapshot().floors[1].tiles[1].length, 6);
  draft.undo();
  assert.equal(draft.snapshot().floors[1].tiles[1][5], '1');
  draft.resizeFloor('upper', 8, 6);
  assert.equal(draft.snapshot().floors[1].tiles[1][5], '1');
  assert.equal(draft.snapshot().floors[1].tiles[1][6], '0');
  validate(draft.snapshot());
});

test('entity inspector preserves sub-tile pose and separates visual overrides from recovery behavior', () => {
  const draft = createMissionDraft(template);
  draft.setEntity('target:blue', { x: 2, y: 2, appearance: 'core/person' });
  assert.equal(draft.snapshot().targets[0].x, 2.9);
  assert.equal(draft.snapshot().targets[0].definitionRef, 'core/marker-target');
  assert.equal(draft.snapshot().targets[0].appearanceRef, 'core/person');
  draft.setEntity('elevator:upper-lift', { x: 5, y: 2, angle: Math.PI, radius: .8 });
  assert.equal(draft.snapshot().endpoints[1].destinationId, 'ground-lift');
  assert.equal(draft.snapshot().endpoints[1].x, 5.5);
  assert.throws(() => draft.setEntity('zone', { x: 0, y: 0, radius: 1 }), /open interior/);
  validate(draft.snapshot());
});

test('edited objective updates the playable win condition and rejects cycles atomically', () => {
  const { validateObjectives } = require('../../src/rescue-events.js');
  const draft = createMissionDraft(template);
  const values = { title: 'Recover the first target', targets: ['blue'], countState: 'secured',
    requiredCount: 1, prerequisites: [] };
  draft.setObjective('deliver-both', values, validateObjectives);
  const extra = draft.addObjective();
  draft.setObjective(extra, { ...values, title: 'Confirm recovery', prerequisites: ['deliver-both'] }, validateObjectives);
  assert.throws(() => draft.setObjective('deliver-both', { ...values, prerequisites: [extra] },
    validateObjectives), /cycle/);
  assert.throws(() => draft.setObjective(extra, { ...values, requiredCount: 2 }, validateObjectives), /count/);
  const restored = createMissionDraft(template);
  restored.replaceDraft(draft.exportDraft(), validate);
  const sim = validate(restored.snapshot());
  sim.start();
  for (let tick = 0; tick < 100; tick++) sim.step({ linear: 1 });
  sim.step({ elevator: true });
  for (let tick = 0; tick < 90; tick++) sim.step();
  for (let tick = 0; tick < 35; tick++) sim.step({ linear: 1 });
  sim.step({ recover: true });
  assert.equal(sim.observe().phase, 'complete');
  assert.equal(sim.observe().delivered, 0);
});

test('one-floor starter is winnable and a new starter clears the prior edit history', () => {
  const draft = createMissionDraft(template);
  draft.paint('ground', 2, 1, true);
  draft.newDraft(createMissionStarter(template, 'one-floor'));
  assert.equal(draft.canUndo(), false);
  assert.equal(draft.dirty(), false);
  const sim = validate(draft.snapshot());
  assert.equal(sim.observe().hasElevators, false);
  sim.start();
  for (let tick = 0; tick < 75; tick++) sim.step({ linear: 1 });
  sim.step({ recover: true });
  assert.equal(sim.observe().carrying, true);
  for (let tick = 0; tick < 75; tick++) sim.step({ linear: -1 });
  sim.step({ recover: true });
  assert.equal(sim.observe().phase, 'complete');
});

test('renaming and reordering preserve elevator references and are undoable', () => {
  const draft = createMissionDraft(template);
  const before = draft.snapshot();
  draft.renameFloor('upper', 'Mezzanine');
  assert.equal(draft.moveFloor('upper', -1), true);
  const changed = draft.snapshot();
  assert.deepEqual(changed.floors.map(floor => floor.id), ['upper', 'ground']);
  assert.equal(changed.floors[0].label, 'Mezzanine');
  assert.deepEqual(changed.endpoints, before.endpoints);
  validate(changed);
  draft.undo();
  assert.equal(draft.snapshot().floors[1].label, 'Mezzanine');
  draft.undo();
  assert.deepEqual(draft.snapshot(), before);
});

test('a wall stroke is one history entry and ignores boundary tiles', () => {
  const { wallLine } = require('../../src/editor-plan.js');
  const draft = createMissionDraft(template);
  const line = wallLine({ x: 0, y: 1 }, { x: 4, y: 1 });
  assert.equal(draft.paintStroke('upper', line, true), true);
  assert.equal(draft.snapshot().floors[1].tiles[1], '1111101');
  assert.equal(draft.undo(), true);
  assert.deepEqual(draft.snapshot(), template);
  assert.equal(draft.canUndo(), false);
  assert.equal(draft.redo(), true);
  assert.equal(draft.snapshot().floors[1].tiles[1], '1111101');
});

test('cross-floor moves preserve IDs and duplication gives a reusable entity its own ID', () => {
  const draft = createMissionDraft(template);
  const before = draft.snapshot().objectives;
  draft.setEntity('target:blue', { floorId: 'ground', x: 2, y: 1, appearance: 'core/marker' });
  const moved = draft.snapshot();
  assert.equal(moved.targets.find(entry => entry.id === 'blue').floorId, 'ground');
  assert.deepEqual(moved.objectives, before);
  const key = draft.duplicateEntity('target:blue', 'upper', 3, 1);
  const copy = draft.snapshot().targets.find(target => 'target:' + target.id === key);
  assert.notEqual(copy.id, 'blue');
  assert.equal(copy.appearanceRef, 'core/marker');
  assert.equal(copy.floorId, 'upper');
  assert.throws(() => draft.setEntity('elevator:upper-lift',
    { floorId: 'ground', x: 3, y: 1, angle: 0, radius: .8 }), /different floors/);
  const restored = createMissionDraft(template);
  restored.replaceDraft(draft.exportDraft(), validate);
  assert.deepEqual(restored.snapshot(), draft.snapshot());
  draft.undo();
  assert.deepEqual(draft.snapshot(), moved);
});

test('solid obstacles block driving and vision, and decorative doors allow passage', () => {
  const draft = createMissionDraft(createMissionStarter(template, 'one-floor'));
  assert.throws(() => draft.place('obstacle', 'ground', 1, 2), /empty tile/);
  draft.place('obstacle', 'ground', 3, 2);
  draft.place('door', 'ground', 2, 2);
  const sim = validate(draft.snapshot());
  sim.start();
  for (let tick = 0; tick < 100; tick++) sim.step({ linear: 1 });
  assert.ok(sim.snapshot().x > 2.5, 'robot drives past the decorative doorway');
  assert.ok(sim.snapshot().x < 3, 'robot stops before the obstacle');
  const scene = sim.cameraScene();
  assert.equal(scene.world.tiles[2][3], '1');
  assert.equal(scene.world.tiles[2][2], '0');
  assert.equal(scene.world.obstacleTiles.has('3:2'), true);
  assert.equal(scene.doors.length, 1);
  const { castRay } = require('../../src/simulation.js');
  assert.equal(castRay(scene.world, 2.5, 2.5, 0).mx, 3);
  sim.step({ recover: true });
  assert.equal(sim.observe().carrying, false);
  draft.remove('ground', 3, 2);
  assert.equal(validate(draft.snapshot()).cameraScene().world.tiles[2][3], '0');
});

test('robot settings round-trip and enforce the allowed list, mobility and gripper', () => {
  const { resolveMissionRobots, resolveMissionRules } = require('../../src/two-floor-session.js');
  const draft = createMissionDraft(createMissionStarter(template, 'one-floor'));
  const settings = {
    robotRef: 'core/compact-rover', allowedRobotRefs: ['core/compact-rover', 'core/scout-rover'],
    rules: { timerMode: 'hidden', missLimit: 1 }
  };
  const validateSettings = mission => {
    resolveMissionRobots(mission, registry);
    resolveMissionRules(mission);
  };
  assert.throws(() => draft.setMissionSettings({ ...settings, allowedRobotRefs: ['core/scout-rover'] },
    validateSettings), /default robot/);
  draft.setMissionSettings(settings, validateSettings);
  const restored = createMissionDraft(template);
  restored.replaceDraft(draft.exportDraft(), validate);
  assert.deepEqual(restored.snapshot(), draft.snapshot());
  const snapshot = restored.snapshot();
  assert.throws(() => createTwoFloorMission(snapshot, registry, 'core/prototype-rover'), /allowed/);
  const compact = validate(snapshot);
  const scout = createTwoFloorMission(snapshot, registry, 'core/scout-rover');
  assert.equal(compact.observe().robotTitle, 'Compact Rover');
  assert.equal(compact.observe().timerMode, 'hidden');
  compact.start();
  scout.start();
  for (let tick = 0; tick < 77; tick++) {
    compact.step({ linear: 1 });
    scout.step({ linear: 1 });
  }
  assert.ok(scout.snapshot().x > compact.snapshot().x);
  assert.equal(scout.observe().recoveryAvailable, false);
  scout.step({ recover: true });
  assert.equal(scout.observe().notice, 'miss-limit');
  assert.equal(scout.observe().phase, 'failed');
  scout.start();
  assert.equal(scout.observe().missedRecoveries, 0);
});

test('countdown can be advisory or fail before processing a command at the deadline', () => {
  const mission = createMissionStarter(template, 'one-floor');
  mission.rules = { timerMode: 'countdown', timeLimitSeconds: 5, failOnTimeout: true };
  const timed = validate(mission);
  timed.start();
  for (let tick = 0; tick < 75; tick++) timed.step({ linear: 1 });
  timed.step({ recover: true });
  for (let tick = 0; tick < 75; tick++) timed.step({ linear: -1 });
  for (let tick = 151; tick < 299; tick++) timed.step();
  assert.equal(timed.observe().phase, 'running');
  timed.step({ recover: true });
  assert.equal(timed.observe().phase, 'failed');
  assert.equal(timed.observe().notice, 'time-expired');
  assert.equal(timed.observe().remainingSeconds, 0);
  assert.equal(timed.observe().delivered, 0);
  timed.start();
  assert.equal(timed.observe().remainingSeconds, 5);
  mission.rules.failOnTimeout = false;
  const advisory = validate(mission);
  advisory.start();
  for (let tick = 0; tick < 301; tick++) advisory.step();
  assert.equal(advisory.observe().phase, 'running');
  assert.equal(advisory.observe().remainingSeconds, 0);
  assert.throws(() => validate({ ...mission, rules: { timerMode: 'count-up', failOnTimeout: true } }), /countdown/);
});

test('target groups resolve eligible members and reject edits that make counts impossible', () => {
  const { validateObjectives, resolveObjectives } = require('../../src/rescue-events.js');
  const draft = createMissionDraft(template);
  const group = draft.addTargetGroup();
  draft.setTargetGroup(group, { title: 'Priority targets', targets: ['blue'] }, validateObjectives);
  draft.setObjective('deliver-both', {
    title: 'Deliver a priority target', type: 'rescue', groupId: group,
    countState: 'delivered', requiredCount: 1
  }, validateObjectives);
  const saved = draft.exportDraft();
  assert.throws(() => draft.setTargetGroup(group, { title: 'Priority', targets: [] }, validateObjectives), /count/);
  assert.throws(() => draft.removeTargetGroup(group), /objectives/);
  assert.equal(draft.exportDraft(), saved);
  const restored = createMissionDraft(template);
  restored.replaceDraft(saved, validate);
  const data = restored.snapshot();
  const objectives = validateObjectives(data.objectives, new Set(['blue', 'gold']), new Set(['home']), data.targetGroups);
  assert.equal(resolveObjectives(objectives, [{ type: 'targetDelivered', targetId: 'gold', zoneId: 'home' }])['deliver-both'].complete, false);
  assert.equal(resolveObjectives(objectives, [
    { type: 'targetDelivered', targetId: 'blue', zoneId: 'home' },
    { type: 'targetDelivered', targetId: 'blue', zoneId: 'home' }
  ])['deliver-both'].count, 1);
});

test('target-free navigation and survival objectives complete in the simulator', () => {
  const { validateObjectives } = require('../../src/rescue-events.js');
  const data = createMissionStarter(template, 'navigation');
  const navigation = validate(data);
  navigation.start();
  assert.equal(navigation.observe().total, 0);
  assert.equal(navigation.observe().phase, 'running');
  for (let tick = 0; tick < 100; tick++) navigation.step({ linear: 1 });
  assert.equal(navigation.observe().phase, 'complete');

  const converted = createMissionDraft(createMissionStarter(template, 'one-floor'));
  converted.setObjective('deliver-both', { title: 'Stay active', type: 'survive', seconds: 2 }, validateObjectives);
  converted.remove('ground', 4, 2);
  assert.equal(converted.snapshot().targets.length, 0);
  const survival = validate(converted.snapshot());
  survival.start();
  for (let tick = 0; tick < 119; tick++) survival.step();
  assert.equal(survival.observe().phase, 'running');
  survival.step();
  assert.equal(survival.observe().phase, 'complete');
});

test('the built-in Navigation Challenge is winnable around both barriers', () => {
  const mission = require('../../content/navigation-challenge.json');
  const sim = validate(mission);
  sim.start();
  const robot = registry.get(mission.robotRef, 'robot');
  const { fixedDt } = require('../../src/simulation.js');
  function drive(action, distance, rate) {
    const steps = Math.ceil(Math.abs(distance) / (rate * fixedDt));
    for (let tick = 0; tick < steps; tick++) {
      sim.step({ [action]: distance / (steps * rate * fixedDt) });
    }
  }
  function waypoint(x, y) {
    const pose = sim.snapshot();
    const dx = x - pose.x, dy = y - pose.y;
    const delta = Math.atan2(dy, dx) - pose.heading;
    drive('angular', Math.atan2(Math.sin(delta), Math.cos(delta)), robot.turnSpeed);
    drive('linear', Math.hypot(dx, dy), robot.speed);
    if (sim.observe().phase === 'running') {
      const next = sim.snapshot();
      assert.ok(Math.hypot(next.x - x, next.y - y) < 1e-7);
    }
  }
  for (const [x, y] of [[1.5, 4.5], [4.5, 4.5], [4.5, 2.5], [7.5, 2.5], [7.5, 5.5]]) waypoint(x, y);
  assert.equal(sim.observe().phase, 'complete');
  assert.equal(sim.observe().total, 0);
});

test('diagnostics distinguish unreachable floors from broken links and impossible objectives', () => {
  const draft = createMissionDraft(template);
  const annex = draft.addFloor('Unlinked annex');
  const valid = collectDraftDiagnostics(draft.snapshot(), validate);
  assert.ok(valid.simulation);
  assert.ok(valid.issues.some(issue => issue.severity === 'warning' && issue.floorId === annex));
  const bad = JSON.parse(draft.exportDraft());
  bad.mission.endpoints[0].destinationId = 'missing-lift';
  bad.mission.objectives[0].requiredCount = 90;
  draft.replaceDraft(JSON.stringify(bad));
  const invalid = collectDraftDiagnostics(draft.snapshot(), validate);
  assert.equal(invalid.simulation, undefined);
  assert.ok(invalid.issues.some(issue => issue.code === 'ELEVATOR_LINK' && issue.floorId === 'ground'));
  assert.ok(invalid.issues.some(issue => issue.code === 'OBJECTIVE_INVALID' && issue.objectiveId === 'deliver-both'));
});
