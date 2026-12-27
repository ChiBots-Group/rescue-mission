'use strict';

const rescueEventByProgress = Object.freeze({
  located: 'targetLocated',
  secured: 'targetSecured',
  delivered: 'targetDelivered'
});

function validateObjectives(objectives, targetIds, zoneIds) {
  const known = new Map();
  for (const objective of objectives) {
    const { id, targets, requiredCount, countState, zoneId, prerequisites = [] } = objective;
    if (typeof id !== 'string' || !id || known.has(id)) throw Error('Invalid or duplicate objective ID.');
    if (!Object.hasOwn(rescueEventByProgress, countState) || !Array.isArray(targets) ||
        new Set(targets).size !== targets.length || targets.some(target => !targetIds.has(target)) ||
        !Number.isInteger(requiredCount) || requiredCount < 0 || requiredCount > targets.length) {
      throw Error(id + ': invalid objective progress or target count.');
    }
    if (zoneId !== undefined && (countState !== 'delivered' || !zoneIds.has(zoneId))) {
      throw Error(id + ': invalid objective delivery zone.');
    }
    if (!Array.isArray(prerequisites)) throw Error(id + ': invalid prerequisites.');
    known.set(id, objective);
  }
  const active = new Set();
  const visited = new Set();
  function visit(id) {
    if (active.has(id)) throw Error(id + ': objective prerequisite cycle.');
    if (visited.has(id)) return;
    if (!known.has(id)) throw Error(id + ': missing objective prerequisite.');
    active.add(id);
    for (const parent of known.get(id).prerequisites ?? []) visit(parent);
    active.delete(id);
    visited.add(id);
  }
  for (const id of known.keys()) visit(id);
}

function resolveObjectives(objectives, events) {
  const results = new Map();
  for (const objective of objectives) {
    const targets = new Set(objective.targets);
    const eventType = rescueEventByProgress[objective.countState];
    const matched = new Set(events.filter(event => event.type === eventType &&
      targets.has(event.targetId) && (objective.zoneId === undefined || event.zoneId === objective.zoneId))
      .map(event => event.targetId));
    results.set(objective.id, { count: matched.size, complete: false });
  }

  function complete(objective) {
    const progress = results.get(objective.id);
    if (!progress.complete) {
      progress.complete = progress.count >= objective.requiredCount &&
        (objective.prerequisites ?? []).every(id => complete(byId.get(id)));
    }
    return progress.complete;
  }
  const byId = new Map(objectives.map(objective => [objective.id, objective]));
  for (const objective of objectives) complete(objective);
  return Object.fromEntries(results);
}

if (typeof module === 'object') module.exports = { validateObjectives, resolveObjectives };
