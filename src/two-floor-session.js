'use strict';

const rescueCore = typeof module === 'object' ? require('./simulation.js') : { castRay, fixedDt };
const rescueClearAt = typeof module === 'object' ? require('./content.js').clearAt : clearAt;
const definePortals = typeof module === 'object' ? require('./floor-transitions.js').createPortals : createPortals;
const defineCustody = typeof module === 'object' ? require('./rescue-custody.js').createCustody : createCustody;
const rescueObjectives = typeof module === 'object' ? require('./rescue-events.js') : { validateObjectives, resolveObjectives };

function createTwoFloorMission(input, registry) {
  const mission = structuredClone(input);
  const { spawn, zone, endpoints, targets, objectives } = mission;
  const robot = registry.get(mission.robotRef, 'robot');
  const floors = new Map();
  for (const floor of mission.floors) {
    const { id, tiles } = floor;
    if (!id || floors.has(id) || !tiles?.length ||
        !tiles.every(row => typeof row === 'string' && /^[01]+$/.test(row) && row.length === tiles[0].length)) {
      throw Error('Invalid mission floor: ' + id);
    }
    floors.set(id, floor);
  }
  function traversable(point, radius = 0) {
    const floor = floors.get(point.floorId);
    return floor && [point.x, point.y].every(Number.isFinite) &&
      rescueClearAt(floor, point.x, point.y, radius);
  }
  if (!traversable(spawn, robot.radius) || !Number.isFinite(spawn.heading) ||
      !traversable(zone) || !Number.isFinite(zone.radius) || zone.radius <= 0) {
    throw Error('Invalid rescue spawn or delivery zone.');
  }
  const portal = definePortals(floors, endpoints, robot.radius);
  const definitions = new Map();
  for (const target of targets) {
    if (!target.id || definitions.has(target.id) || !traversable(target)) {
      throw Error('Invalid rescue target: ' + target.id);
    }
    const definition = registry.get(target.definitionRef, 'target');
    definitions.set(target.id, { definition, asset: registry.get(definition.assetRef, 'asset') });
  }
  rescueObjectives.validateObjectives(objectives, new Set(definitions.keys()), new Set([zone.id]));

  const { doorSeconds, travelSeconds } = mission.elevatorTiming ?? {};
  if (![doorSeconds, travelSeconds].every(seconds => Number.isFinite(seconds) && seconds > 0)) {
    throw Error('Invalid elevator timing.');
  }
  const doorTicks = Math.ceil(doorSeconds / rescueCore.fixedDt);
  const travelTicks = Math.ceil(travelSeconds / rescueCore.fixedDt);
  let pose, custody, events, phase, notice, tick, progress, transit;
  const deliveries = () => events.filter(event => event.type === 'targetDelivered').length;
  function reset() {
    pose = { ...spawn };
    events = [];
    tick = 0;
    transit = null;
    phase = 'ready';
    notice = 'ready';
    custody = defineCustody(targets, mission.capacityUnits, event => events.push({ ...event, tick }));
    progress = rescueObjectives.resolveObjectives(objectives, events);
  }
  function start() {
    reset();
    phase = 'running';
    notice = 'search';
  }
  function carried() {
    return custody.snapshot().find(target => target.custody === 'secured');
  }
  function inZone() {
    return pose.floorId === zone.floorId && Math.hypot(zone.x - pose.x, zone.y - pose.y) < zone.radius;
  }
  function targetInReach() {
    const floor = floors.get(pose.floorId);
    return custody.snapshot().find(target => {
      if (target.floorId !== pose.floorId || !['unlocated', 'located'].includes(target.custody)) return false;
      const dx = target.x - pose.x, dy = target.y - pose.y;
      const angle = Math.atan2(dy, dx), distance = Math.hypot(dx, dy);
      const delta = angle - pose.heading;
      const definition = definitions.get(target.id).definition;
      return distance <= definition.reach && Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < definition.facing &&
        rescueCore.castRay(floor, pose.x, pose.y, angle).d > distance;
    });
  }
  function nearbyElevator() {
    return endpoints.find(endpoint => endpoint.floorId === pose.floorId &&
      Math.hypot(endpoint.x - pose.x, endpoint.y - pose.y) <= endpoint.range);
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
  function step(command = {}, dt = rescueCore.fixedDt) {
    if (dt !== rescueCore.fixedDt) throw RangeError('Simulation requires the fixed timestep.');
    if (phase !== 'running') return;
    tick++;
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
    if (!command.recover) return;
    const cargo = carried();
    if (cargo) {
      if (!inZone()) {
        notice = 'return';
        return;
      }
      custody.deliver(cargo.id, zone.id, true);
      progress = rescueObjectives.resolveObjectives(objectives, events);
      phase = Object.values(progress).every(objective => objective.complete) ? 'complete' : 'running';
      notice = phase === 'complete' ? 'all-delivered' : 'one-delivered';
    } else {
      const target = targetInReach();
      notice = target && custody.grasp(target.id, true).ok ? 'secured' : 'out-of-reach';
    }
  }
  function observe() {
    const carrying = Boolean(carried());
    const doorClosure = transit ? Math.min(1, transit.elapsed / doorTicks,
      (doorTicks * 2 + travelTicks - transit.elapsed) / doorTicks) : 0;
    const endpoint = !transit && nearbyElevator();
    const nextFloor = endpoint && endpoints.find(entry => entry.id === endpoint.destinationId);
    return {
      phase, carrying, notice, floorLabel: floors.get(pose.floorId).label,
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
      world: { tiles: floor.tiles, home: zone.floorId === floor.id ? { x: zone.x, y: zone.y } : null },
      definition: { title: mission.title, deliveryRadius: zone.radius },
      asset: cargo ? definitions.get(cargo.id).asset : definitions.values().next().value.asset,
      elevator: endpoints.find(endpoint => endpoint.floorId === floor.id),
      sprites: custody.snapshot().filter(target => target.floorId === floor.id &&
        ['unlocated', 'located'].includes(target.custody))
        .map(target => ({ x: target.x, y: target.y, asset: definitions.get(target.id).asset }))
    };
  }
  if (!targets.length || mission.capacityUnits !== 1) throw Error('The preview requires targets and a one-slot robot.');
  reset();
  return Object.freeze({ start, reset, step, observe, snapshot, cameraScene });
}

if (typeof module === 'object') module.exports = { createTwoFloorMission };
