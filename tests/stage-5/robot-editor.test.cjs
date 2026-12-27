const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createMissionDraft } = require('../../src/mission-draft.js');
const { createTwoFloorMission } = require('../../src/two-floor-session.js');
const { createRegistry } = require('../../src/content.js');
const { exportMissionPackage, importMissionPackage } = require('../../src/mission-package.js');
const { readMissionZip } = require('../../src/mission-zip.js');
const { validateRobotProfile, robotTransfer, readRobotTransfer, writeRobotZip, readRobotZip } = require('../../src/robot-library.js');
const records = require('../../content/foundation.json');
const template = require('../../content/two-floor.json');

test('custom robots drive in missions and survive standalone and mission ZIPs', () => {
  const draft = createMissionDraft(template);
  const preset = records.find(record => record.id === 'core/prototype-rover');
  const id = draft.saveRobotProfile({ ...preset, title: 'Fast rover', speed: 2.5 });
  const snapshot = draft.snapshot();
  snapshot.robotRef = id;
  const profile = snapshot.customRobots[0];
  assert.deepEqual(readRobotTransfer(robotTransfer(profile)), profile);
  assert.deepEqual(readRobotZip(writeRobotZip(profile)), profile);
  const bytes = exportMissionPackage(snapshot);
  assert.ok(readMissionZip(bytes).has('robots/robot-1.json'));
  const mission = importMissionPackage(bytes).mission;
  const sim = createTwoFloorMission(mission, createRegistry(records));
  sim.start();
  for (let i = 0; i < 15; i++) sim.step({ linear: 1 });
  assert.equal(sim.observe().robotTitle, 'Fast rover');
  assert.ok(sim.snapshot().x > snapshot.spawn.x);
  draft.saveRobotProfile({ ...profile, speed: 3 }, id);
  assert.equal(draft.snapshot().customRobots[0].speed, 3);
  draft.removeRobotProfile(id);
  assert.equal(draft.snapshot().customRobots.length, 0);
  draft.undo();
  assert.equal(draft.snapshot().customRobots[0].speed, 3);
});

test('robot validation rejects invalid profiles and built-ins remain immutable', () => {
  const preset = records.find(record => record.id === 'core/scout-rover');
  assert.throws(() => validateRobotProfile({ ...preset, speed: Infinity }));
  assert.throws(() => validateRobotProfile({ ...preset, radius: -1 }));
  assert.throws(() => validateRobotProfile(preset, true));
  const draft = createMissionDraft(template);
  assert.throws(() => draft.removeRobotProfile(preset.id));
  assert.throws(() => draft.saveRobotProfile(preset, preset.id));
  assert.throws(() => readRobotTransfer({ format: 'wrong', robot: preset }));
});

test('four built-in robots carry distinct presentation settings and custom graphics round-trip', () => {
  const robots = records.filter(record => record.kind === 'robot');
  assert.equal(robots.length, 4);
  assert.deepEqual(new Set(robots.map(robot => robot.presentation.skin)), new Set(['ems', 'workshop', 'night']));
  for (const robot of robots) assert.equal(validateRobotProfile(robot), robot);
  const preset = robots[0];
  const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC';
  const image = { mime: 'image/png', width: 1, height: 1, data };
  const draft = createMissionDraft(template);
  draft.saveRobotProfile({ ...preset, presentation: { ...preset.presentation, gripperImages: { open: image, closed: image } } });
  const snapshot = draft.snapshot();
  const reopened = importMissionPackage(exportMissionPackage(snapshot)).mission;
  assert.deepEqual(reopened.customRobots, snapshot.customRobots);
  assert.deepEqual(readRobotZip(writeRobotZip(snapshot.customRobots[0])), snapshot.customRobots[0]);
  assert.throws(() => validateRobotProfile({ ...preset, presentation: { ...preset.presentation, accent: 'red' } }));
});
