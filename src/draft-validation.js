'use strict';

const inspectDraftEntities = typeof module === 'object' ? require('./mission-draft.js').entitiesOf : entitiesOf;
const inspectDraftObjectives = typeof module === 'object' ? require('./rescue-events.js').validateObjectives : validateObjectives;

function collectDraftDiagnostics(mission, validate, robotRef, references = {}) {
  const issues = [];
  const report = (severity, code, message, location = {}) => issues.push({ severity, code, message, ...location });
  const error = (code, message, location) => report('error', code, message, location);
  const warning = (code, message, location) => report('warning', code, message, location);
  const catalogAssetIds = typeof module === 'object'
    ? require('./artwork-library.js').builtInArtwork.assets.map(asset => asset.id)
    : builtInArtwork.assets.map(asset => asset.id);
  const floors = new Map(mission.floors.map(floor => [floor.id, floor]));
  const endpoints = new Map(mission.endpoints.map(endpoint => [endpoint.id, endpoint]));
  const solidTypes = ['obstacle', 'closed-door', 'furniture', 'object'];
  const obstacles = new Set((mission.fixtures ?? []).filter(entry => solidTypes.includes(entry.type))
    .map(entry => entry.floorId + ':' + Math.floor(entry.x) + ':' + Math.floor(entry.y)));
  let simulation;

  if (!mission.title.trim()) error('TITLE_REQUIRED', 'Enter a mission title.', { field: 'edit-title' });

  for (const { key, type, entity } of inspectDraftEntities(mission)) {
    const floor = floors.get(entity.floorId);
    const x = Math.floor(entity.x);
    const y = Math.floor(entity.y);
    const label = { spawn: 'Robot start', zone: 'Mission zone', elevator: 'Elevator',
      target: 'Target', obstacle: 'Obstacle', door: 'Decorative door', 'closed-door': 'Closed door',
      window: 'Window', furniture: 'Furniture', object: 'Object' }[type];
    const name = label + (entity.id ? ' ' + entity.id : '');
    const location = { entityKey: key, floorId: floor?.id, x, y };
    if (!floor || floor.tiles[y]?.[x] === undefined) {
      error('ENTITY_OFF_MAP', name + ' is outside a floor plan. Move it to an open interior tile.', location);
    } else if (floor.tiles[y][x] !== '0' ||
        (!solidTypes.includes(type) && obstacles.has(floor.id + ':' + x + ':' + y))) {
      error('ENTITY_BLOCKED', name + ' is on a wall or solid obstacle. Clear the tile or move the entity.', location);
    }
    if (type === 'elevator') {
      const destination = endpoints.get(entity.destinationId);
      if (!destination || destination.floorId === entity.floorId ||
          (entity.bidirectional && destination.destinationId !== entity.id)) {
        error('ELEVATOR_LINK', name + ' needs a valid endpoint on another floor. Remove the broken endpoint and place a linked pair.', location);
      }
    }
    if (type === 'target' && ((references.targetIds && !references.targetIds.includes(entity.definitionRef)) ||
        (entity.appearanceRef && references.assetIds && !references.assetIds.includes(entity.appearanceRef) && !catalogAssetIds.includes(entity.appearanceRef) && !(mission.artwork ?? []).some(record => record.id === entity.appearanceRef)))) {
      error('TARGET_ASSET', name + ' references missing target content. Select a built-in appearance or replace the target.', location);
    }
  }

  if (!mission.objectives.length) {
    error('OBJECTIVE_REQUIRED', 'Add at least one mission objective.', { field: 'add-objective', panel: 'objective-panel' });
  } else {
    try {
      inspectDraftObjectives(mission.objectives, new Set(mission.targets.map(target => target.id)),
        new Set([mission.zone.id]), mission.targetGroups ?? []);
    } catch (issue) {
      const id = issue.message.split(':')[0];
      const objective = mission.objectives.find(entry => entry.id === id);
      error('OBJECTIVE_INVALID', issue.message, {
        objectiveId: objective?.id,
        panel: objective ? 'objective-panel' : 'target-group-panel',
        field: objective ? (objective.type === 'survive' ? 'objective-duration' :
          objective.type === 'visit-zone' ? 'objective-type' : 'objective-count') : 'edit-target-group'
      });
    }
  }

  const allowed = mission.allowedRobotRefs ?? [mission.robotRef];
  const customRobotIds = (mission.customRobots ?? []).map(robot => robot.id);
  if (!allowed.includes(mission.robotRef) || allowed.some(id => references.robotIds && !references.robotIds.includes(id) && !customRobotIds.includes(id))) {
    error('ROBOT_SELECTION', 'Choose an available default robot and include it in the allowed list.',
      { field: 'default-robot', panel: 'mission-settings' });
  }

  if (!issues.some(issue => issue.severity === 'error')) {
    try {
      simulation = validate(mission, robotRef);
    } catch (issue) {
      const settings = /timer|countdown|missed recovery|allowed robot/i.test(issue.message);
      const floor = /spawn/i.test(issue.message) ? mission.spawn.floorId : undefined;
      error('PLAY_RULES', issue.message, settings ? { field: 'mission-timer', panel: 'mission-settings' } :
        floor ? { floorId: floor, entityKey: 'spawn', x: Math.floor(mission.spawn.x), y: Math.floor(mission.spawn.y) } : {});
    }
  }

  if (floors.has(mission.spawn.floorId)) {
    const reached = new Set([mission.spawn.floorId]);
    const queue = [mission.spawn.floorId];
    for (let index = 0; index < queue.length; index++) {
      for (const endpoint of mission.endpoints) {
        const destination = endpoints.get(endpoint.destinationId);
        if (endpoint.floorId === queue[index] && destination && !reached.has(destination.floorId)) {
          reached.add(destination.floorId);
          queue.push(destination.floorId);
        }
      }
    }
    for (const floor of floors.values()) {
      if (!reached.has(floor.id)) {
        warning('UNLINKED_FLOOR', floor.label + ' has no elevator route from the robot start. Link it if the mission uses it.',
          { floorId: floor.id });
      }
    }
  }
  return { issues, simulation };
}

if (typeof module === 'object') module.exports = { collectDraftDiagnostics };
