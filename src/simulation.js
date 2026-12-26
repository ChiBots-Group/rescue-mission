'use strict';

const simulationClearAt = typeof module === 'object' ? require('./content.js').clearAt : clearAt;

const fixedDt = 1 / 60;
const wrapAngle = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const clampAxis = value => Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;

function castRay(world, x, y, angle) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let mx = Math.floor(x);
  let my = Math.floor(y);
  const sx = dx < 0 ? -1 : 1;
  const sy = dy < 0 ? -1 : 1;
  const ddx = Math.abs(1 / (dx || 1e-10));
  const ddy = Math.abs(1 / (dy || 1e-10));
  let tx = (dx < 0 ? x - mx : mx + 1 - x) * ddx;
  let ty = (dy < 0 ? y - my : my + 1 - y) * ddy;
  const maxSteps = world.tiles.length + world.tiles[0].length + 2;
  for (let step = 0; step < maxSteps; step++) {
    const side = tx < ty ? 0 : 1;
    const d = side ? ty : tx;
    if (side) {
      ty += ddy;
      my += sy;
    } else {
      tx += ddx;
      mx += sx;
    }
    if (world.tiles[my]?.[mx] !== '0') {
      return { d, side, mx, my, u: side ? x + d * dx : y + d * dy };
    }
  }
  throw Error('Ray did not exit the bounded tile grid.');
}

function createSimulation(content) {
  const { world, robot, target, definition } = content;
  let state;
  function reset() {
    state = { ...world.spawn, carrying: false, tick: 0, elapsed: 0, phase: 'ready', notice: 'ready' };
  }
  function start() {
    reset();
    state.phase = 'running';
    state.notice = 'search';
  }
  function canRecover() {
    const dx = world.target.x - state.x;
    const dy = world.target.y - state.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    return !state.carrying && distance <= target.reach &&
      Math.abs(wrapAngle(angle - state.heading)) < target.facing &&
      castRay(world, state.x, state.y, angle).d > distance;
  }
  function observe() {
    return { phase: state.phase, elapsed: state.elapsed, carrying: state.carrying,
      recoveryAvailable: state.phase === 'running' && canRecover(), notice: state.notice };
  }
  function snapshot() {
    return { ...state };
  }
  function step(command = {}, dt = fixedDt) {
    if (dt !== fixedDt) throw RangeError('Simulation requires the fixed timestep.');
    if (state.phase !== 'running') return { ok: false, code: 'not-running' };
    let result = { ok: true, code: 'stepped' };
    if (command.recover) {
      if (state.carrying) {
        state.notice = 'return';
        result = { ok: false, code: 'already-carrying' };
      } else if (canRecover()) {
        state.carrying = true;
        state.notice = 'secured';
        result = { ok: true, code: 'secured' };
      } else {
        state.notice = 'out-of-reach';
        result = { ok: false, code: 'out-of-reach' };
      }
    }
    state.tick++;
    state.elapsed = state.tick * dt;
    state.heading = wrapAngle(state.heading + clampAxis(command.angular) * robot.turnSpeed * dt);
    const distance = clampAxis(command.linear) * robot.speed * dt;
    const x = state.x + Math.cos(state.heading) * distance;
    const y = state.y + Math.sin(state.heading) * distance;
    if (simulationClearAt(world, x, state.y, robot.radius)) state.x = x;
    if (simulationClearAt(world, state.x, y, robot.radius)) state.y = y;
    if (state.carrying && Math.hypot(state.x - world.home.x, state.y - world.home.y) < definition.deliveryRadius) {
      state.phase = 'complete';
      state.notice = 'delivered';
    }
    return result;
  }
  reset();
  return Object.freeze({ start, reset, step, observe, snapshot });
}

if (typeof module === 'object') module.exports = { castRay, createSimulation, fixedDt };
