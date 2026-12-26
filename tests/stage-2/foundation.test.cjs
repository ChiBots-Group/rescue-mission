const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { Script } = require('node:vm');
const { clearAt, createRegistry } = require('../../src/content.js');
const { castRay, createSimulation, fixedDt } = require('../../src/simulation.js');
const records = require('../../content/foundation.json');

const registry = createRegistry(records);
const prototype = registry.mission('prototype/rescue');
const training = registry.mission('training/recovery');

test('both missions resolve distinct immutable data through the same registry', () => {
  assert.equal(prototype.world.tiles[0].length, 13);
  assert.equal(training.world.tiles[0].length, 7);
  assert.notEqual(prototype.asset.id, training.asset.id);
  assert.ok(Object.isFrozen(prototype.world.tiles));
  assert.ok(Object.isFrozen(training.asset.colors));
  assert.equal(registry.get('training/example-draft', 'draft').missionRef, 'training/recovery');
});

test('rejects duplicate IDs, bad maps, missing references, blocked spawns and unknown versions', () => {
  assert.throws(() => createRegistry([...records, records[0]]), /Duplicate/);
  for (const [mutate, error] of [
    [data => { data.find(r => r.kind === 'world').tiles[0] = '1'; }, /map rows/],
    [data => { data.find(r => r.kind === 'mission').robotRef = 'missing'; }, /Missing robot/],
    [data => { data.find(r => r.kind === 'world').spawn.x = 0; }, /blocked spawn/],
    [data => { data.find(r => r.kind === 'asset').formatVersion = 2; }, /formatVersion/]
  ]) {
    const data = structuredClone(records);
    mutate(data);
    assert.throws(() => createRegistry(data), error);
  }
});

test('DDA matches the prototype camera ray and circle/box clearance is enforced', () => {
  const ray = castRay(prototype.world, 2.5, 10.2, -Math.PI / 2);
  assert.ok(Math.abs(ray.d - 1.2) < 1e-8);
  const world = { ...training.world, obstacles: [
    { shape: 'circle', x: 3, y: 2, radius: .3 },
    { shape: 'box', x: 4.5, y: 2.5, width: .5, height: .5 }
  ] };
  assert.equal(clearAt(world, 2.6, 2, .19), false);
  assert.equal(clearAt(world, 4.1, 2.5, .19), false);
  assert.equal(clearAt(world, 1.5, 2.5, .19), true);
  assert.equal(clearAt(world, .95, 2.5, .19), false);
});

test('training mission recovers and delivers with bounded movement and no privileged pose in observation', () => {
  const run = command => {
    const sim = createSimulation(training);
    sim.start();
    assert.throws(() => sim.step({}, .02), /fixed timestep/);
    assert.equal(sim.step({ recover: true }).code, 'out-of-reach');
    for (let tick = 0; tick < 77; tick++) sim.step({ linear: command });
    assert.equal(sim.observe().recoveryAvailable, true);
    assert.equal(sim.step({ recover: true }).code, 'secured');
    assert.equal(sim.observe().carrying, true);
    for (let tick = 0; tick < 80; tick++) sim.step({ linear: -1 });
    assert.equal(sim.observe().phase, 'complete');
    assert.ok(!('x' in sim.observe()));
    assert.ok(!('heading' in sim.observe()));
    assert.equal(sim.snapshot().elapsed, sim.snapshot().tick * fixedDt);
    return sim.snapshot();
  };
  assert.deepEqual(run(99), run(1));
  assert.deepEqual(run(1), run(1));
});

test('portable artifact is a self-contained, syntactically valid classic script', () => {
  const html = readFileSync(path.join(__dirname, '../../dist/foundation/index.html'), 'utf8');
  const script = html.match(/<script>\n([\s\S]*)<\/script>/)[1];
  assert.doesNotThrow(() => new Script(script));
  assert.match(html, /<a[^>]+href="https:\/\/chicagobots\.org\/"[^>]*>[\s\S]*?<h1>RESCUE MISSION<\/h1>\s*<\/a>/);
  assert.match(html, /<a[^>]+href="https:\/\/github\.com\/ChiBots-Group\/rescue-mission"[^>]*>V0\.2 FOUNDATION<\/a>/);
  assert.doesNotMatch(html, /<script[^>]+\bsrc=|\bfetch\s*\(|<link[^>]+\brel="stylesheet"/);
});

test('portable entry point renders and switches missions with browser adapters attached', () => {
  const { runInNewContext } = require('node:vm');
  const html = readFileSync(path.join(__dirname, '../../dist/foundation/index.html'), 'utf8');
  const script = html.match(/<script>\n([\s\S]*)<\/script>/)[1];
  const nodes = new Map();
  let rectangles = 0;
  const gradient = { addColorStop() {} };
  const canvas = {
    createLinearGradient: () => gradient,
    fillRect() { rectangles++; },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {},
    save() {}, translate() {}, rotate() {}, restore() {}
  };
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, {
      width: 800, height: 450, hidden: false, style: {}, value: '', events: {},
      getContext: () => canvas,
      add(option) { this.value ||= option.value; },
      addEventListener(type, handler) { this.events[type] = handler; }
    });
    return nodes.get(id);
  }
  let pendingFrame;
  const environment = {
    structuredClone,
    performance: { now: () => 0 },
    document: { getElementById: node, addEventListener() {}, querySelectorAll: () => [] },
    window: { addEventListener() {} },
    navigator: {},
    Option: class { constructor(text, value) { Object.assign(this, { text, value }); } },
    requestAnimationFrame: callback => { pendingFrame = callback; }
  };
  runInNewContext(script, environment);
  assert.equal(node('headline').textContent, 'Prototype 0.1 compatibility mission');
  node('start').onclick();
  pendingFrame(20);
  assert.ok(rectangles > 0);
  assert.equal(node('overlay').hidden, true);
  node('mission').value = 'training/recovery';
  node('mission').events.change();
  pendingFrame(40);
  assert.equal(node('headline').textContent, 'Training Room');
  assert.equal(node('overlay').hidden, false);
  assert.equal(node('timer').textContent, 'TIME 00:00');
});

test('legacy-compatible content still supports the complete prototype route', () => {
  const sim = createSimulation(prototype);
  sim.start();
  const positionTolerance = .09;
  function face(angle) {
    const difference = angle - sim.snapshot().heading;
    const delta = Math.atan2(Math.sin(difference), Math.cos(difference));
    const increment = prototype.robot.turnSpeed * fixedDt;
    const steps = Math.ceil(Math.abs(delta) / increment);
    for (let i = 0; i < steps; i++) sim.step({ angular: delta / (increment * steps) });
  }
  function waypoint(x, y) {
    const previous = sim.snapshot();
    const distance = Math.hypot(x - previous.x, y - previous.y);
    face(Math.atan2(y - previous.y, x - previous.x));
    const increment = prototype.robot.speed * fixedDt;
    const steps = Math.ceil(distance / increment);
    for (let i = 0; i < steps; i++) sim.step({ linear: distance / (increment * steps) });
    if (sim.observe().phase === 'running') {
      const actual = sim.snapshot();
      assert.ok(Math.hypot(actual.x - x, actual.y - y) < positionTolerance);
    }
  }
  for (const [x, y] of [[2.5, 9.5], [11.5, 9.5], [11.5, 7.5], [9.5, 7.5], [9.5, 1.7]]) waypoint(x, y);
  face(0);
  assert.equal(sim.step({ recover: true }).code, 'secured');
  for (const [x, y] of [[9.5, 7.5], [11.5, 7.5], [11.5, 9.5], [3.5, 9.5], [3.5, 10.2], [2.5, 10.2]]) waypoint(x, y);
  assert.equal(sim.observe().phase, 'complete');
});
