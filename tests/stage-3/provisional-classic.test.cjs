const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createRegistry } = require('../../src/content.js');
const { createTwoFloorMission } = require('../../src/two-floor-session.js');
const { collectDraftDiagnostics } = require('../../src/draft-validation.js');
const { fixedDt } = require('../../src/simulation.js');
const registry = createRegistry(require('../../content/foundation.json'));
const mission = require('../../content/provisional-classic.json');

test('provisional Classic passes shared editor diagnostics', () => {
  const result = collectDraftDiagnostics(mission, data => createTwoFloorMission(data, registry));
  assert.deepEqual(result.issues, []);
  assert.ok(result.simulation);
});

test('provisional Classic completes the full rescue with cargo on the return lift', () => {
  const sim = createTwoFloorMission(mission, registry);
  sim.start();
  const robot = registry.get(mission.robotRef, 'robot');
  const angle = value => Math.atan2(Math.sin(value), Math.cos(value));
  function driveTo(x, y) {
    for (let tick = 0; tick < 5000; tick++) {
      const pose = sim.snapshot();
      const distance = Math.hypot(x - pose.x, y - pose.y);
      if (distance < 0.01) return;
      const delta = angle(Math.atan2(y - pose.y, x - pose.x) - pose.heading);
      if (Math.abs(delta) > 0.01) {
        sim.step({ angular: Math.max(-1, Math.min(1, delta / (robot.turnSpeed * fixedDt))) });
      } else {
        sim.step({ linear: Math.min(1, distance / (robot.speed * fixedDt)) });
      }
    }
    assert.fail('Robot could not reach waypoint ' + x + ', ' + y);
  }
  function ride(destination, carrying) {
    sim.step({ elevator: true });
    assert.equal(sim.observe().inTransit, true);
    let ticks = 0;
    while (sim.observe().inTransit && ticks++ < 300) sim.step({});
    assert.ok(ticks < 300);
    assert.equal(sim.snapshot().floorId, destination);
    assert.equal(sim.observe().carrying, carrying);
  }
  driveTo(7.5, 3.5);
  ride('upper', false);
  driveTo(2.5, 3.5);
  driveTo(2.5, 2.3);
  sim.step({ recover: true });
  assert.equal(sim.observe().carrying, true);
  driveTo(2.5, 3.5);
  driveTo(7.5, 3.5);
  ride('ground', true);
  driveTo(1.5, 3.5);
  sim.step({ recover: true });
  assert.equal(sim.observe().delivered, 1);
  assert.equal(sim.observe().phase, 'complete');
  sim.reset();
  assert.equal(sim.observe().phase, 'ready');
  assert.equal(sim.observe().carrying, false);
});
