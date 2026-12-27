'use strict';

const floorTransitionClearAt = typeof module === 'object' ? require('./content.js').clearAt : clearAt;

function createPortals(floors, endpoints, robotRadius) {
  const portals = new Map();
  for (const endpoint of endpoints) {
    const { id, floorId, x, y, range, arrivalHeading, capacity, enabled = true } = endpoint;
    const floor = floors.get(floorId);
    if (typeof id !== 'string' || !id || portals.has(id) || !floor ||
        ![x, y, range, arrivalHeading].every(Number.isFinite) || range <= 0 ||
        !Number.isInteger(capacity) || capacity < 1 || typeof enabled !== 'boolean' ||
        !floorTransitionClearAt(floor, x, y, robotRadius)) {
      throw Error('Invalid elevator endpoint: ' + id);
    }
    portals.set(id, endpoint);
  }
  for (const endpoint of portals.values()) {
    const destination = portals.get(endpoint.destinationId);
    if (!destination || destination.floorId === endpoint.floorId ||
        typeof endpoint.bidirectional !== 'boolean' ||
        (endpoint.bidirectional && (!destination.bidirectional || destination.destinationId !== endpoint.id))) {
      throw Error('Invalid elevator link: ' + endpoint.id);
    }
  }

  function transition(pose, endpointId, occupancy, isBlocked = () => false) {
    const source = portals.get(endpointId);
    if (!source || source.floorId !== pose.floorId ||
        Math.hypot(source.x - pose.x, source.y - pose.y) > source.range) {
      return { ok: false, code: 'out-of-range' };
    }
    const arrival = portals.get(source.destinationId);
    if (source.enabled === false || arrival.enabled === false) return { ok: false, code: 'disabled' };
    if (!Number.isInteger(occupancy) || occupancy < 1 || occupancy > Math.min(source.capacity, arrival.capacity)) {
      return { ok: false, code: 'capacity' };
    }
    const next = { floorId: arrival.floorId, x: arrival.x, y: arrival.y, heading: arrival.arrivalHeading };
    if (isBlocked(next)) return { ok: false, code: 'blocked-arrival' };
    return { ok: true, pose: next };
  }
  return Object.freeze({ transition });
}

if (typeof module === 'object') module.exports = { createPortals };
