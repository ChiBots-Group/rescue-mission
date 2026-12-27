const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createPortals } = require('../../src/floor-transitions.js');
const { createCustody } = require('../../src/rescue-custody.js');
const { validateObjectives, resolveObjectives } = require('../../src/rescue-events.js');

const floors = new Map(['ground', 'upper'].map(id => [id, { tiles: ['11111', '10001', '10001', '11111'] }]));
const endpoints = [
  { id: 'g', floorId: 'ground', x: 1.5, y: 1.5, destinationId: 'u' },
  { id: 'u', floorId: 'upper', x: 2.5, y: 1.5, destinationId: 'g' }
].map(entry => ({ ...entry, range: .5, capacity: 1, arrivalHeading: 0, bidirectional: true }));
const spawn = { floorId: 'ground', x: 1.5, y: 1.5, heading: 0 };

test('lift links are explicit and reject missing reverse links and obstructed arrivals', () => {
  assert.throws(() => createPortals(floors, [endpoints[0]], .19), /invalid elevator link/i);
  assert.throws(() => createPortals(floors, endpoints.map((e, i) => i ? { ...e, x: 0 } : e), .19), /invalid elevator endpoint/i);
  const lift = createPortals(floors, endpoints, .19);
  assert.equal(lift.transition(spawn, 'u', 1).code, 'out-of-range');
  assert.equal(lift.transition(spawn, 'g', 2).code, 'capacity');
  assert.equal(lift.transition(spawn, 'g', 1, () => true).code, 'blocked-arrival');
  assert.deepEqual(spawn, { floorId: 'ground', x: 1.5, y: 1.5, heading: 0 });
});

test('two one-slot trips preserve secured cargo through the lift and deliver each target once', () => {
  const lift = createPortals(floors, endpoints, .19);
  const events = [];
  const custody = createCustody([{ id: 'a', units: 1 }, { id: 'b', units: 1 }], 1, event => events.push(event));
  const objectives = [
    { id: 'find', targets: ['a', 'b'], countState: 'located', requiredCount: 2 },
    { id: 'return', targets: ['a', 'b'], countState: 'delivered', requiredCount: 2, zoneId: 'home', prerequisites: ['find'] }
  ];
  validateObjectives(objectives, new Set(['a', 'b']), new Set(['home']));
  let pose = spawn;
  for (const id of ['a', 'b']) {
    pose = lift.transition(pose, 'g', 1).pose;
    assert.equal(pose.floorId, 'upper');
    assert.equal(custody.grasp(id, false).code, 'grasp-ineligible');
    assert.equal(custody.grasp(id, true).ok, true);
    if (id === 'a') assert.equal(custody.grasp('b', true).code, 'cargo-full');
    assert.equal(lift.transition(pose, 'u', 1, () => true).code, 'blocked-arrival');
    assert.equal(custody.snapshot().find(target => target.id === id).custody, 'secured');
    pose = lift.transition(pose, 'u', 1).pose;
    assert.equal(pose.floorId, 'ground');
    assert.equal(custody.deliver(id, 'home', true).ok, true);
    assert.equal(custody.deliver(id, 'home', true).ok, false);
  }
  assert.deepEqual(resolveObjectives(objectives, events), {
    find: { count: 2, complete: true },
    return: { count: 2, complete: true }
  });
});

test('release and regrasp do not regress or double count historical progress', () => {
  const events = [];
  const custody = createCustody([{ id: 'a', units: 1 }], 1, event => events.push(event));
  const objective = { id: 'secured', targets: ['a'], countState: 'secured', requiredCount: 1 };
  custody.grasp('a', true);
  custody.release('a', { floorId: 'upper', x: 2.5, y: 1.5 });
  assert.deepEqual(resolveObjectives([objective], events).secured, { count: 1, complete: true });
  custody.grasp('a', true);
  assert.deepEqual(resolveObjectives([objective], events).secured, { count: 1, complete: true });
});

test('objective validation rejects impossible counts and cycles', () => {
  const objective = { id: 'a', targets: ['target'], countState: 'located', requiredCount: 1 };
  const ids = new Set(['target']);
  assert.throws(() => validateObjectives([{ ...objective, requiredCount: 2 }], ids, new Set()), /count/);
  assert.throws(() => validateObjectives([{ ...objective, prerequisites: ['a'] }], ids, new Set()), /cycle/);
});
