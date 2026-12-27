'use strict';

const contentTypes = ['world', 'mission', 'robot', 'target', 'asset', 'manifest', 'draft'];
const identifier = /^[a-z0-9][a-z0-9.-]*(?:\/[a-z0-9][a-z0-9.-]*)*$/;
const validId = value => typeof value === 'string' && identifier.test(value);
const finite = Number.isFinite;

function clearAt(world, x, y, radius) {
  const insideTiles = [[-radius, -radius], [-radius, radius], [radius, -radius], [radius, radius], [0, 0]]
    .every(([dx, dy]) => world.tiles[Math.floor(y + dy)]?.[Math.floor(x + dx)] === '0');
  if (!insideTiles) return false;
  return !(world.obstacles ?? []).some(obstacle => {
    if (obstacle.shape === 'circle') {
      return Math.hypot(x - obstacle.x, y - obstacle.y) < radius + obstacle.radius;
    }
    const dx = Math.max(0, Math.abs(x - obstacle.x) - obstacle.width / 2);
    const dy = Math.max(0, Math.abs(y - obstacle.y) - obstacle.height / 2);
    return (dx === 0 && dy === 0) || Math.hypot(dx, dy) < radius;
  });
}

function validateRecord(record) {
  if (!record || record.formatVersion !== 1 || !contentTypes.includes(record.kind) || !validId(record.id)) {
    throw Error('Expected a supported content kind, ID, and formatVersion 1.');
  }
  const requireFields = (condition, message) => {
    if (!condition) throw Error(record.id + ': ' + message);
  };
  switch (record.kind) {
    case 'world':
      requireFields(Array.isArray(record.tiles) && record.tiles.length > 0, 'world needs tiles');
      requireFields(typeof record.tiles[0] === 'string' && record.tiles.every(row =>
        typeof row === 'string' && /^[01]+$/.test(row) && row.length === record.tiles[0].length),
      'map rows must have equal widths and contain only 0 and 1');
      requireFields([record.home?.x, record.home?.y, record.spawn?.x, record.spawn?.y,
        record.spawn?.heading, record.target?.x, record.target?.y].every(finite), 'invalid entity coordinates');
      requireFields(record.obstacles === undefined || (Array.isArray(record.obstacles) &&
        record.obstacles.every(obstacle => obstacle && finite(obstacle.x) && finite(obstacle.y) &&
          (obstacle.shape === 'circle' ? finite(obstacle.radius) && obstacle.radius > 0 :
            obstacle.shape === 'box' && finite(obstacle.width) && obstacle.width > 0 &&
            finite(obstacle.height) && obstacle.height > 0))), 'invalid solid obstacle');
      requireFields(validId(record.target?.definitionRef), 'invalid target definition reference');
      break;
    case 'mission':
      requireFields(typeof record.title === 'string' && record.title.trim().length > 0, 'mission needs a title');
      requireFields([record.worldRef, record.robotRef].every(validId), 'invalid mission references');
      requireFields(finite(record.deliveryRadius) && record.deliveryRadius > 0, 'invalid delivery radius');
      break;
    case 'robot':
      requireFields([record.radius, record.speed, record.turnSpeed].every(value => finite(value) && value > 0),
        'invalid robot radius or movement parameters');
      requireFields(record.title === undefined || (typeof record.title === 'string' && record.title.trim()),
        'robot name must be a nonempty string');
      requireFields(record.gripperReach === undefined || (finite(record.gripperReach) && record.gripperReach >= 0),
        'invalid gripper reach');
      break;
    case 'target':
      requireFields(validId(record.assetRef), 'invalid asset reference');
      requireFields(finite(record.reach) && record.reach > 0 && finite(record.facing) &&
        record.facing > 0 && record.facing <= Math.PI, 'invalid recovery range or facing tolerance');
      break;
    case 'asset':
      requireFields(record.source === 'procedural' && Array.isArray(record.colors) &&
        record.colors.length === 3 && record.colors.every(color => typeof color === 'string' &&
          /^#[0-9a-f]{6}$/i.test(color)), 'expected a procedural asset with three RGB colors');
      break;
    case 'manifest':
      requireFields(typeof record.packageVersion === 'string' &&
        /^\d+\.\d+\.\d+$/.test(record.packageVersion) &&
        Array.isArray(record.entryMissionRefs) && record.entryMissionRefs.length > 0 &&
        record.entryMissionRefs.every(validId) && new Set(record.entryMissionRefs).size === record.entryMissionRefs.length,
      'invalid built-in manifest version or entry missions');
      break;
    case 'draft':
      requireFields(validId(record.missionRef), 'invalid draft mission reference');
      break;
  }
}

function freezeContent(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freezeContent);
    Object.freeze(value);
  }
  return value;
}

function createRegistry(records) {
  const byId = new Map();
  for (const input of records) {
    const record = structuredClone(input);
    validateRecord(record);
    if (byId.has(record.id)) throw Error('Duplicate content ID: ' + record.id);
    byId.set(record.id, freezeContent(record));
  }

  function get(id, kind) {
    const record = byId.get(id);
    if (!record || record.kind !== kind) throw Error('Missing ' + kind + ' reference: ' + id);
    return record;
  }

  function mission(id) {
    const definition = get(id, 'mission');
    const world = get(definition.worldRef, 'world');
    const robot = get(definition.robotRef, 'robot');
    const target = get(world.target.definitionRef, 'target');
    const asset = get(target.assetRef, 'asset');
    if (!clearAt(world, world.spawn.x, world.spawn.y, robot.radius)) {
      throw Error(world.id + ': blocked spawn');
    }
    for (const point of [world.home, world.target]) {
      if (!clearAt(world, point.x, point.y, 0)) throw Error(world.id + ': blocked home or target');
    }
    return Object.freeze({ definition, world, robot, target, asset });
  }

  for (const record of byId.values()) {
    if (record.kind === 'mission') mission(record.id);
    if (record.kind === 'target') get(record.assetRef, 'asset');
    if (record.kind === 'world') get(record.target.definitionRef, 'target');
    if (record.kind === 'manifest') record.entryMissionRefs.forEach(id => get(id, 'mission'));
    if (record.kind === 'draft') get(record.missionRef, 'mission');
  }
  return Object.freeze({ get, mission });
}

if (typeof module === 'object') module.exports = { clearAt, createRegistry, validateRecord };
