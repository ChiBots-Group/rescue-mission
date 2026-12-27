const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { Script } = require('node:vm');
const { createRegistry } = require('../../src/content.js');
const { createTwoFloorMission } = require('../../src/two-floor-session.js');
const registry = createRegistry(require('../../content/foundation.json'));
const data = require('../../content/two-floor.json');

function runRescue(read, advance) {
  function drive(linear, ticks) {
    for (let tick = 0; tick < ticks; tick++) advance({ linear });
  }
  function ride(origin, destination, cargo) {
    advance({ elevator: true });
    assert.equal(read().floorLabel, origin);
    assert.equal(read().inTransit, true);
    assert.equal(read().liftAvailable, false);
    assert.equal(read().carrying, cargo);
    let ticks = 0;
    while (read().inTransit && ticks++ < 180) advance({ linear: 1, recover: true, elevator: true });
    assert.equal(read().inTransit, false);
    assert.equal(read().floorLabel, destination);
    assert.equal(read().carrying, cargo);
    assert.equal(ticks, 90);
  }
  advance({ elevator: true });
  assert.equal(read().floorLabel, 'Ground Floor');
  for (const [index, upstairsSteps] of [35, 78].entries()) {
    drive(1, 100);
    assert.equal(read().liftAvailable, true);
    assert.equal(read().liftDestination, 'Upper Floor');
    ride('Ground Floor', 'Upper Floor', false);
    drive(1, upstairsSteps);
    advance({ recover: true });
    assert.equal(read().carrying, true);
    advance({ recover: true });
    assert.equal(read().delivered, index);
    drive(-1, upstairsSteps);
    ride('Upper Floor', 'Ground Floor', true);
    drive(-1, 100);
    advance({ recover: true });
    assert.equal(read().carrying, false);
    assert.equal(read().delivered, index + 1);
  }
  assert.equal(read().phase, 'complete');
}

test('playable mission uses one-slot cargo and completes two elevator round trips', () => {
  const sim = createTwoFloorMission(data, registry);
  sim.start();
  runRescue(sim.observe, sim.step);
  sim.reset();
  assert.equal(sim.observe().delivered, 0);
  assert.equal(sim.observe().floorLabel, 'Ground Floor');
  assert.equal(sim.observe().phase, 'ready');
});

test('the generated HTML starts the two-floor scenario and preserves live state across layout, skin and orientation changes', () => {
  const html = readFileSync('dist/foundation/index.html', 'utf8');
  assert.match(html, /href="https:\/\/chicagobots\.org"[^>]*>CHIBOTS - CHICAGO AREA ROBOTICS GROUP/);
  assert.match(html, /href="https:\/\/chicagobots\.org\/2026\/12\/05\/chibots-rescue-mission-intro\/"[^>]*>ChiBots: RESCUE MISSION/);
  assert.match(html, /id="telemetry"[^]*?id="timer"[^]*?id="view"[^]*?id="map-panel"[^]*?class="mission-feedback"[^]*?id="hint"/);
  assert.match(html, /#hud\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(html, /-webkit-user-select:none/);
  const source = html.match(/<script>\n([\s\S]*)<\/script>/)[1];
  const nodes = new Map();
  const keyboard = {};
  let orient;
  let confirmText;
  const gamepad = { axes: [0, 0], buttons: [] };
  const canvas = {
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText() {}, fillRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    fill() {}, stroke() {}, save() {}, translate() {}, rotate() {}, scale() {}, restore() {}
  };
  function makeNode(id) {
    return {
      width: 800, height: 450, hidden: ['editor', 'play-screen'].includes(id), value: '', style: {},
      children: [{ style: {} }, { style: {} }],
      handlers: {},
      add() {}, addEventListener(type, handler) { this.handlers[type] = handler; },
      insertBefore(element) { element.parent = 'camera'; },
      setAttribute(key, value) { this[key] = value; }, getContext: () => canvas,
      focus() {}, removeAttribute(key) { delete this[key]; },
      contains(target) { return target === this; },
      append(...children) { this.children.push(...children); children.forEach(child => { child.parent = id; }); },
      classList: { toggle() {} },
      replaceChildren(...children) { this.children = children; }
    };
  }
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, makeNode(id));
    return nodes.get(id);
  }
  let frame;
  const environment = {
    structuredClone, performance: { now: () => 0 },
    document: {
      body: { dataset: {}, style: { setProperty(name, value) { this[name] = value; } } },
      getElementById: node, createElement: makeNode, addEventListener() {}, querySelectorAll: () => []
    },
    window: {
      addEventListener: (event, handler) => { keyboard[event] = handler; },
      matchMedia: () => ({ addEventListener: (_, handler) => { orient = handler; } }),
      confirm(text) { confirmText = text; return true; }
    },
    navigator: { getGamepads: () => [gamepad] }, Option: class {},
    requestAnimationFrame: callback => { frame = callback; }
  };
  const state = new Script(source + '\n(() => simulation.snapshot())').runInNewContext(environment);
  const mode = node('display-mode');
  assert.equal(mode.value, 'classic');
  assert.equal(node('hud').parent, 'camera');
  mode.value = 'classic';
  mode.handlers.change();
  assert.equal(node('hud').parent, 'camera');
  mode.value = 'console';
  mode.handlers.change();
  assert.equal(node('hud').parent, 'telemetry');
  assert.equal(node('dashboard-skin').value, 'ems');
  assert.equal(node('dashboard-accent').value, '#f1ac48');
  const skin = node('dashboard-skin');
  const accent = node('dashboard-accent');
  skin.value = 'night';
  skin.handlers.change();
  assert.equal(accent.value, '#bda4ff');
  accent.value = '#abcdef';
  accent.handlers.input();
  assert.equal(environment.document.body.style['--panel-accent'], '#abcdef');
  node('reset-skin').onclick();
  assert.equal(accent.value, '#bda4ff');
  mode.value = 'touch';
  mode.handlers.change();
  node('mission-cards').children[1].onclick();
  assert.equal(node('headline').textContent, data.title);
  assert.equal(node('lift').hidden, false);
  assert.match(node('intro').textContent, /one target per trip/);
  node('show-map').checked = true;
  node('briefing-start').onclick();
  const event = { key: 'w', target: node('operator-panel'), preventDefault() {} };
  node('lift').onclick();
  frame(2 * 1000 / 60);
  assert.match(node('status').textContent, /Drive onto the purple elevator pad/);
  assert.match(node('objective').textContent, /Deliver targets \(0\/2\)/);
  keyboard.keydown(event);
  for (let tick = 3; tick <= 102; tick++) frame(tick * 1000 / 60);
  keyboard.keyup(event);
  assert.equal(node('hint').textContent, 'Ride to Upper Floor (F).');
  assert.equal(node('lift').textContent, 'Ride to Upper Floor / F');
  assert.equal(node('lift')['data-ready'], 'true');
  node('lift').onclick();
  frame(103 * 1000 / 60);
  const inTransit = state();
  mode.value = 'console';
  mode.handlers.change();
  assert.deepEqual(state(), inTransit);
  assert.match(node('cargo').textContent, /^Ground Floor/);
  assert.equal(node('lift-doors').hidden, false);
  assert.equal(node('lift').disabled, true);
  for (let tick = 104; tick <= 195; tick++) frame(tick * 1000 / 60);
  assert.match(node('cargo').textContent, /^Upper Floor/);
  assert.equal(node('lift-doors').hidden, true);
  assert.equal(node('lift').disabled, false);
  assert.match(node('status').textContent, /Elevator arrived/);
  keyboard.keydown(event);
  for (let tick = 196; tick <= 230; tick++) frame(tick * 1000 / 60);
  node('grab').onclick();
  frame(231 * 1000 / 60);
  assert.match(node('cargo').textContent, /Cargo 1\/1/);
  node('show-map').checked = false;
  node('show-map').onchange();
  const carrying = state();
  skin.value = 'ems';
  skin.handlers.change();
  mode.value = 'classic';
  mode.handlers.change();
  keyboard.keydown(event);
  gamepad.axes[1] = -1;
  orient();
  assert.deepEqual(state(), carrying);
  assert.equal(node('map-panel').hidden, true);
  for (let tick = 232; tick <= 237; tick++) frame(tick * 1000 / 60);
  assert.equal(state().x, carrying.x);
  assert.equal(state().y, carrying.y);
  assert.match(node('cargo').textContent, /Upper Floor.*Cargo 1\/1/);
  node('grab').onclick();
  frame(239 * 1000 / 60);
  assert.match(node('status').textContent, /Delivery unavailable.*green delivery zone/);
  assert.equal(state().carrying, true);
  gamepad.axes[1] = 0;
  keyboard.keydown({ ...event, key: 'r' });
  assert.match(confirmText, /Current progress will be lost/);
  assert.equal(state().phase, 'ready');
  assert.equal(state().carrying, false);
  assert.equal(node('overlay').hidden, false);
});
