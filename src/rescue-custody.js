'use strict';

function createCustody(targets, capacityUnits, emit) {
  const byId = new Map(targets.map(target => [target.id, { ...target, custody: 'unlocated' }]));
  if (byId.size !== targets.length) throw Error('Duplicate target ID.');
  if (!Number.isInteger(capacityUnits) || capacityUnits < 0 ||
      targets.some(target => !Number.isInteger(target.units) || target.units < 1)) {
    throw Error('Invalid cargo units.');
  }

  function locate(targetId) {
    const target = byId.get(targetId);
    if (!target || target.custody !== 'unlocated') return false;
    target.custody = 'located';
    emit({ type: 'targetLocated', targetId });
    return true;
  }

  function grasp(targetId, allowed) {
    const target = byId.get(targetId);
    if (!target || !['unlocated', 'located'].includes(target.custody) || !allowed) {
      return { ok: false, code: 'grasp-ineligible' };
    }
    const occupied = snapshot().reduce((total, entry) =>
      total + (entry.custody === 'secured' ? entry.units : 0), 0);
    if (occupied + target.units > capacityUnits) return { ok: false, code: 'cargo-full' };
    locate(targetId);
    target.custody = 'secured';
    emit({ type: 'targetSecured', targetId });
    return { ok: true };
  }

  function release(targetId, placement) {
    const target = byId.get(targetId);
    if (!target || target.custody !== 'secured' || !placement ||
        typeof placement.floorId !== 'string' || ![placement.x, placement.y].every(Number.isFinite)) {
      return { ok: false, code: 'release-ineligible' };
    }
    Object.assign(target, { custody: 'located', floorId: placement.floorId, x: placement.x, y: placement.y });
    emit({ type: 'targetReleased', targetId });
    return { ok: true };
  }

  function deliver(targetId, zoneId, allowed) {
    const target = byId.get(targetId);
    if (!target || target.custody !== 'secured' || !allowed) return { ok: false, code: 'delivery-ineligible' };
    target.custody = 'delivered';
    emit({ type: 'targetDelivered', targetId, zoneId });
    return { ok: true };
  }

  function snapshot() {
    return [...byId.values()].map(target => ({ ...target }));
  }

  return Object.freeze({ locate, grasp, release, deliver, snapshot });
}

if (typeof module === 'object') module.exports = { createCustody };
