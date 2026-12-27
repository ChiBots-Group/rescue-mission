'use strict';

const rescueEventByProgress = Object.freeze({
  located: 'targetLocated',
  secured: 'targetSecured',
  delivered: 'targetDelivered'
});

function resolveTargetGroups(groups, targetIds) {
  if (!Array.isArray(groups) || groups.length > 12) throw Error('A mission can have up to 12 target groups.');
  const byId = new Map();
  for (const group of groups) {
    if (!group || typeof group.id !== 'string' || !group.id || byId.has(group.id) ||
        typeof group.title !== 'string' || !group.title.trim() || !Array.isArray(group.targets) ||
        new Set(group.targets).size !== group.targets.length || group.targets.some(id => !targetIds.has(id))) {
      throw Error('Invalid target group: ' + (group?.id ?? 'unknown'));
    }
    byId.set(group.id, group.targets);
  }
  return byId;
}

function validateObjectives(objectives, targetIds, zoneIds, groups = []) {
  const targetGroups = resolveTargetGroups(groups, targetIds);
  const known = new Map();
  for (const objective of objectives) {
    const { id, requiredCount, countState, zoneId, prerequisites = [],
      type = 'rescue', groupId } = objective;
    if (typeof id !== 'string' || !id || known.has(id)) throw Error('Invalid or duplicate objective ID.');
    let resolved = objective;
    if (type === 'rescue') {
      const targets = groupId === undefined ? objective.targets : targetGroups.get(groupId);
      if (!Object.hasOwn(rescueEventByProgress, countState) || !Array.isArray(targets) ||
          new Set(targets).size !== targets.length || targets.some(target => !targetIds.has(target)) ||
          !Number.isInteger(requiredCount) || requiredCount < 0 || requiredCount > targets.length) {
        throw Error(id + ': invalid objective progress, target group, or target count.');
      }
      if (zoneId !== undefined && (countState !== 'delivered' || !zoneIds.has(zoneId))) {
        throw Error(id + ': invalid objective delivery zone.');
      }
      resolved = { ...objective, targets };
    } else if (type === 'visit-zone') {
      if (!zoneIds.has(zoneId)) throw Error(id + ': choose a valid zone to visit.');
    } else if (type === 'survive') {
      if (!Number.isInteger(objective.seconds) || objective.seconds < 1 || objective.seconds > 3600) {
        throw Error(id + ': survival time must be a whole number from 1 to 3600 seconds.');
      }
    } else throw Error(id + ': unknown objective type.');
    if (!Array.isArray(prerequisites)) throw Error(id + ': invalid prerequisites.');
    known.set(id, resolved);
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
  return [...known.values()];
}

function resolveObjectives(objectives, events, elapsed = 0) {
  const results = new Map();
  for (const objective of objectives) {
    if (objective.type === 'visit-zone') {
      const visited = events.some(event => event.type === 'zoneVisited' && event.zoneId === objective.zoneId);
      results.set(objective.id, { count: Number(visited), complete: false });
      continue;
    }
    if (objective.type === 'survive') {
      results.set(objective.id, { count: Math.floor(elapsed), complete: false });
      continue;
    }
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
      const required = objective.type === 'visit-zone' ? 1 :
        objective.type === 'survive' ? objective.seconds : objective.requiredCount;
      progress.complete = progress.count >= required &&
        (objective.prerequisites ?? []).every(id => complete(byId.get(id)));
    }
    return progress.complete;
  }
  const byId = new Map(objectives.map(objective => [objective.id, objective]));
  for (const objective of objectives) complete(objective);
  return Object.fromEntries(results);
}

if (typeof module === 'object') module.exports = { validateObjectives, resolveObjectives };
