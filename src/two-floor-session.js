'use strict';

const rescueCore = typeof module === 'object' ? require('./simulation.js') : { castRay, fixedDt };
const rescueClearAt = typeof module === 'object' ? require('./content.js').clearAt : clearAt;
const definePortals = typeof module === 'object' ? require('./floor-transitions.js').createPortals : createPortals;
const defineCustody = typeof module === 'object' ? require('./rescue-custody.js').createCustody : createCustody;
const rescueArt = typeof module === 'object' ? require('./mission-artwork.js').validateMissionArtwork : validateMissionArtwork;
const rescueLibrary = typeof module === 'object' ? require('./artwork-library.js').missionLibraryArtwork : missionLibraryArtwork;
const rescueObjectives = typeof module === 'object' ? require('./rescue-events.js') : { validateObjectives, resolveObjectives };

function resolveMissionRobots(mission, registry) {
  const profiles = (typeof module === 'object' ? require('./robot-library.js').missionRobotProfiles : missionRobotProfiles)(mission);
  const allowed = mission.allowedRobotRefs ?? [mission.robotRef];
  if (!Array.isArray(allowed) || !allowed.length || new Set(allowed).size !== allowed.length ||
      !allowed.includes(mission.robotRef)) throw Error('The default robot must be among the allowed robots.');
  return allowed.map(id => profiles.get(id) ?? registry.get(id, 'robot'));
}

function resolveMissionRules(mission) {
  const mode = mission.rules?.timerMode ?? 'count-up';
  const seconds = mission.rules?.timeLimitSeconds ?? 60;
  const failOnTimeout = mission.rules?.failOnTimeout ?? false;
  const missLimit = mission.rules?.missLimit ?? 0;
  if (!['hidden', 'count-up', 'countdown'].includes(mode)) throw Error('Choose a supported timer mode.');
  if (!Number.isInteger(seconds) || seconds < 5 || seconds > 3600) {
    throw Error('Countdown length must be a whole number from 5 to 3600 seconds.');
  }
  if (typeof failOnTimeout !== 'boolean' || (failOnTimeout && mode !== 'countdown')) {
    throw Error('Time-out failure requires a countdown timer.');
  }
  if (!Number.isInteger(missLimit) || missLimit < 0 || missLimit > 99) {
    throw Error('Missed recovery limit must be a whole number from 0 to 99.');
  }
  return { mode, seconds, failOnTimeout, missLimit };
}

function createTwoFloorMission(input, registry, selectedRobotRef = input.robotRef) {
  const mission = (typeof module === 'object' ? require('./artwork-library.js').resolveMissionArtwork : resolveMissionArtwork)(input);
  const { spawn, zone, endpoints, targets } = mission;
  const allowedRobots = resolveMissionRobots(mission, registry);
  const robot = allowedRobots.find(entry => entry.id === selectedRobotRef);
  if (!robot) throw Error('Choose a robot allowed by this mission.');
  const gripperReach = robot.gripperReach ?? Infinity;
  const rules = resolveMissionRules(mission);
  const floors = new Map();
  for (const floor of mission.floors) {
    const { id, tiles } = floor;
    if (!id || floors.has(id) || !tiles?.length ||
        !tiles.every(row => typeof row === 'string' && /^[01]+$/.test(row) && row.length === tiles[0].length)) {
      throw Error('Invalid mission floor: ' + id);
    }
    floor.renderTiles = floor.tiles.slice();
    floors.set(id, floor);
  }
  function traversable(point, radius = 0) {
    const floor = floors.get(point.floorId);
    return floor && [point.x, point.y].every(Number.isFinite) &&
      rescueClearAt(floor, point.x, point.y, radius);
  }
  const fixtures = mission.fixtures ?? [];
  if (!Array.isArray(fixtures) || fixtures.length > 256) throw Error('A mission can contain up to 256 fixtures.');
  const fixtureIds = new Set();
  for (const fixture of fixtures) {
    if (!fixture || typeof fixture.id !== 'string' || !fixture.id || fixtureIds.has(fixture.id) ||
        !['obstacle', 'door', 'closed-door', 'window', 'furniture', 'object'].includes(fixture.type) || !traversable(fixture)) {
      throw Error('Invalid obstacle or decorative door: ' + (fixture?.id ?? 'unknown'));
    }
    fixtureIds.add(fixture.id);
    const floor = floors.get(fixture.floorId);
    if (['obstacle', 'closed-door', 'furniture', 'object'].includes(fixture.type)) {
      const row = Math.floor(fixture.y);
      const column = Math.floor(fixture.x);
      floor.obstacleTiles ??= new Set();
      floor.obstacleTiles.add(column + ':' + row);
      if (fixture.artworkRef) {
        floor.obstacleArt ??= new Map();
        floor.obstacleArt.set(column + ':' + row, fixture.artworkRef);
      }
      floor.tiles[row] = floor.tiles[row].slice(0, column) + '1' + floor.tiles[row].slice(column + 1);
      if (['obstacle', 'closed-door'].includes(fixture.type)) {
        floor.renderTiles[row] = floor.renderTiles[row].slice(0, column) + '1' + floor.renderTiles[row].slice(column + 1);
      }
    }
  }
  if (!Number.isFinite(spawn.heading) ||
      !traversable(zone) || !Number.isFinite(zone.radius) || zone.radius <= 0) {
    throw Error('Invalid rescue spawn or delivery zone.');
  }
  for (const allowed of allowedRobots) {
    if (!traversable(spawn, allowed.radius)) throw Error('Robot spawn is blocked for ' + (allowed.title ?? allowed.id) + '.');
  }
  const portal = definePortals(floors, endpoints, Math.max(...allowedRobots.map(entry => entry.radius)));
  // Place architectural features on the nearest fixed wall face. The floor
  // endpoint remains the interaction location for lifts.
  function wallSurface(floor, point) {
    const x = Math.floor(point.x), y = Math.floor(point.y);
    const directions = [[1, 0, 'west'], [0, 1, 'north'], [-1, 0, 'east'], [0, -1, 'south']];
    const limit = Math.max(floor.renderTiles.length, floor.renderTiles[0].length);
    for (let distance = 1; distance <= limit; distance++) {
      for (const [dx, dy, face] of directions) {
        const xx = x + dx * distance, yy = y + dy * distance;
        if (floor.renderTiles[yy]?.[xx] === '1') return xx + ':' + yy + ':' + face;
      }
    }
    return null;
  }
  for (const floor of floors.values()) floor.wallSurfaces = new Map();
  for (const feature of [...endpoints, ...fixtures.filter(item => ['door', 'window'].includes(item.type))]) {
    const floor = floors.get(feature.floorId);
    if (!floor) continue;
    const key = wallSurface(floor, feature);
    if (key && !floor.wallSurfaces.has(key)) floor.wallSurfaces.set(key, feature);
  }
  const artwork = rescueArt(mission);
  const libraryArtwork = rescueLibrary(mission);
  const definitions = new Map();
  for (const target of targets) {
    if (!target.id || definitions.has(target.id) || !traversable(target)) {
      throw Error('Invalid rescue target: ' + target.id);
    }
    const definition = registry.get(target.definitionRef, 'target');
    const custom = artwork.get(target.appearanceRef) ?? libraryArtwork.get(target.appearanceRef);
    const asset = custom ? { ...registry.get(definition.assetRef, 'asset'), artworkId: custom.id }
      : registry.get(target.appearanceRef ?? definition.assetRef, 'asset');
    definitions.set(target.id, { definition, asset });
  }
  if (!Array.isArray(mission.objectives) || !mission.objectives.length) throw Error('Add at least one mission objective.');
  const objectives = rescueObjectives.validateObjectives(mission.objectives, new Set(definitions.keys()),
    new Set([zone.id]), mission.targetGroups ?? []);
  const trackTime = objectives.some(objective => objective.type === 'survive');
  const trackVisit = objectives.some(objective => objective.type === 'visit-zone');
  const defaultAsset = definitions.values().next().value?.asset ?? registry.get('core/person', 'asset');

  const { doorSeconds, travelSeconds } = mission.elevatorTiming ?? {};
  if (![doorSeconds, travelSeconds].every(seconds => Number.isFinite(seconds) && seconds > 0)) {
    throw Error('Invalid elevator timing.');
  }
  const doorTicks = Math.ceil(doorSeconds / rescueCore.fixedDt);
  const travelTicks = Math.ceil(travelSeconds / rescueCore.fixedDt);
  let pose, custody, events, phase, notice, tick, progress, transit, missedRecoveries, zoneVisited;
  const deliveries = () => events.filter(event => event.type === 'targetDelivered').length;
  function reset() {
    pose = { ...spawn };
    events = [];
    tick = 0;
    zoneVisited = false;
    missedRecoveries = 0;
    transit = null;
    phase = 'ready';
    notice = 'ready';
    custody = defineCustody(targets, mission.capacityUnits, event => events.push({ ...event, tick }));
    progress = rescueObjectives.resolveObjectives(objectives, events);
  }
  function start() {
    reset();
    phase = 'running';
    notice = targets.length ? 'search' : trackVisit ? 'navigate' : 'survive';
    recordVisit();
    finishIfComplete();
  }
  function carried() {
    return custody.snapshot().find(target => target.custody === 'secured');
  }
  function inZone() {
    return pose.floorId === zone.floorId && Math.hypot(zone.x - pose.x, zone.y - pose.y) < zone.radius;
  }
  function targetInReach() {
    if (gripperReach === 0) return null;
    const floor = floors.get(pose.floorId);
    return custody.snapshot().find(target => {
      if (target.floorId !== pose.floorId || !['unlocated', 'located'].includes(target.custody)) return false;
      const dx = target.x - pose.x, dy = target.y - pose.y;
      const angle = Math.atan2(dy, dx), distance = Math.hypot(dx, dy);
      const delta = angle - pose.heading;
      const definition = definitions.get(target.id).definition;
      return distance <= Math.min(definition.reach, gripperReach) && Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < definition.facing &&
        rescueCore.castRay(floor, pose.x, pose.y, angle).d > distance;
    });
  }
  function nearbyElevator() {
    let nearest;
    let bestDistance = Infinity;
    for (const endpoint of endpoints) {
      if (endpoint.floorId !== pose.floorId) continue;
      const distance = Math.hypot(endpoint.x - pose.x, endpoint.y - pose.y);
      if (distance <= endpoint.range && distance < bestDistance) {
        nearest = endpoint;
        bestDistance = distance;
      }
    }
    return nearest;
  }
  function move(command, dt) {
    const axis = value => Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
    const heading = pose.heading + axis(command.angular) * robot.turnSpeed * dt;
    pose.heading = Math.atan2(Math.sin(heading), Math.cos(heading));
    const distance = axis(command.linear) * robot.speed * dt;
    const x = pose.x + Math.cos(pose.heading) * distance;
    const y = pose.y + Math.sin(pose.heading) * distance;
    const floor = floors.get(pose.floorId);
    if (rescueClearAt(floor, x, pose.y, robot.radius)) pose.x = x;
    if (rescueClearAt(floor, pose.x, y, robot.radius)) pose.y = y;
  }
  function recordVisit() {
    if (!trackVisit || zoneVisited || !inZone()) return false;
    events.push({ type: 'zoneVisited', zoneId: zone.id, tick });
    zoneVisited = true;
    return true;
  }
  function finishIfComplete() {
    progress = rescueObjectives.resolveObjectives(objectives, events, tick * rescueCore.fixedDt);
    if (Object.values(progress).every(objective => objective.complete)) {
      phase = 'complete';
      notice = 'all-delivered';
    }
  }
  function step(command = {}, dt = rescueCore.fixedDt) {
    if (dt !== rescueCore.fixedDt) throw RangeError('Simulation requires the fixed timestep.');
    if (phase !== 'running') return;
    tick++;
    // The deadline wins over a command on the same tick, including delivery.
    if (rules.failOnTimeout && tick >= rules.seconds / rescueCore.fixedDt) {
      phase = 'failed';
      notice = 'time-expired';
      transit = null;
      return;
    }
    if (trackTime) {
      finishIfComplete();
      if (phase === 'complete') { transit = null; return; }
    }
    if (transit) {
      transit.elapsed++;
      if (transit.elapsed === doorTicks + travelTicks) {
        const arrival = portal.transition(pose, transit.endpointId, 1);
        if (arrival.ok) pose = arrival.pose;
        transit.arrived = arrival.ok;
      }
      if (transit.elapsed >= doorTicks * 2 + travelTicks) {
        notice = transit.arrived ? 'lift-arrived' : 'lift-unavailable';
        transit = null;
        const visited = recordVisit();
        if (visited) finishIfComplete();
      }
      return;
    }
    if (command.elevator) {
      const endpointId = nearbyElevator()?.id;
      const result = portal.transition(pose, endpointId, 1);
      if (result.ok) {
        transit = { elapsed: 0, endpointId, arrived: false };
        notice = 'lift-travel';
      } else notice = 'lift-unavailable';
      return;
    }
    move(command, dt);
    const visited = recordVisit();
    if (visited) finishIfComplete();
    if (!command.recover || phase === 'complete' || !targets.length) return;
    const cargo = carried();
    if (cargo) {
      if (!inZone()) {
        notice = 'return';
        return;
      }
      custody.deliver(cargo.id, zone.id, true);
      notice = 'one-delivered';
      finishIfComplete();
    } else {
      const target = targetInReach();
      if (target && custody.grasp(target.id, true).ok) {
        notice = 'secured';
        finishIfComplete();
      } else {
        notice = gripperReach === 0 ? 'no-gripper' : 'out-of-reach';
        missedRecoveries++;
        if (rules.missLimit && missedRecoveries >= rules.missLimit) {
          phase = 'failed';
          notice = 'miss-limit';
        }
      }
    }
  }
  function observe() {
    const carrying = Boolean(carried());
    const doorClosure = transit ? Math.min(1, transit.elapsed / doorTicks,
      (doorTicks * 2 + travelTicks - transit.elapsed) / doorTicks) : 0;
    const endpoint = !transit && nearbyElevator();
    const nextFloor = endpoint && endpoints.find(entry => entry.id === endpoint.destinationId);
    return {
      phase, carrying, notice,
      hasGripper: gripperReach > 0,
      objectiveProgress: objectives.map(objective => ({
        title: objective.title,
        type: objective.type ?? 'rescue',
        countState: objective.countState,
        required: objective.type === 'survive' ? objective.seconds :
          objective.type === 'visit-zone' ? 1 : objective.requiredCount,
        ...progress[objective.id]
      })),
      robotTitle: robot.title ?? robot.id, timerMode: rules.mode,
      remainingSeconds: Math.max(0, rules.seconds - tick * rescueCore.fixedDt),
      missedRecoveries, missLimit: rules.missLimit, trackVisit, trackTime,
      hasElevators: endpoints.length > 0, floorLabel: floors.get(pose.floorId).label,
      delivered: deliveries(), total: targets.length, liftAvailable: phase === 'running' && Boolean(endpoint),
      liftDestination: nextFloor ? floors.get(nextFloor.floorId).label : null,
      inTransit: Boolean(transit), doorClosure,
      recoveryAvailable: phase === 'running' && !transit && (carrying ? inZone() : Boolean(targetInReach()))
    };
  }
  function snapshot() {
    return { ...pose, ...observe(), elapsed: tick * rescueCore.fixedDt };
  }
  function cameraScene() {
    const floor = floors.get(pose.floorId);
    const cargo = carried();
    return {
      world: { tiles: floor.tiles, renderTiles: floor.renderTiles, obstacleTiles: floor.obstacleTiles, obstacleArt: floor.obstacleArt, wallSurfaces: floor.wallSurfaces, home: zone.floorId === floor.id ? { x: zone.x, y: zone.y } : null },
      definition: { title: mission.title, deliveryRadius: zone.radius },
      wallArtRef: floor.wallArtRef,
      wallArtVariants: floor.wallArtVariants,
      floorArtRef: floor.floorArtRef,
      zoneArtRef: zone.artworkRef,
      robotArtRef: mission.robotArtRef,
      robotPresentation: robot.presentation,
      asset: cargo ? definitions.get(cargo.id).asset : defaultAsset,
      doors: [],
      elevators: endpoints.filter(endpoint => endpoint.floorId === floor.id),
      sprites: custody.snapshot().filter(target => target.floorId === floor.id &&
        ['unlocated', 'located'].includes(target.custody))
        .map(target => ({ x: target.x, y: target.y, asset: definitions.get(target.id).asset }))
        .concat(fixtures.filter(fixture => ['furniture', 'object'].includes(fixture.type) && fixture.floorId === floor.id)
          .map(fixture => ({ x: fixture.x, y: fixture.y, artworkRef: fixture.artworkRef,
            scale: fixture.type === 'furniture' ? .85 : .5 })))
    };
  }
  if (mission.capacityUnits !== 1) throw Error('The preview requires a one-slot robot.');
  reset();
  return Object.freeze({ start, reset, step, observe, snapshot, cameraScene, artwork: () => new Map(artwork), libraryArtwork: () => new Map(libraryArtwork) });
}

if (typeof module === 'object') module.exports = { createTwoFloorMission, resolveMissionRobots, resolveMissionRules };
