'use strict';

const registry = createRegistry(builtInRecords);
const manifest = registry.get('core/foundation', 'manifest');
const picker = $('mission');
const keys = new Set();
const touch = new Map();
const movementKeys = {
  w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back',
  a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right'
};
let scene;
let simulation;
let recover = false;
let padA = false;
let previousTime = performance.now();
let accumulator = 0;

function clearControls() {
  keys.clear();
  touch.clear();
  recover = false;
  accumulator = 0;
  previousTime = performance.now();
}

function resetMission() {
  clearControls();
  simulation.reset();
  $('headline').textContent = scene.definition.title;
  $('intro').textContent = 'Find the rescue target, recover it, and return to the green deployment zone.';
  $('start').textContent = 'Start mission';
  $('overlay').hidden = false;
}

for (const id of manifest.entryMissionRefs) {
  picker.add(new Option(registry.get(id, 'mission').title, id));
}

function chooseMission() {
  scene = registry.mission(picker.value);
  simulation = createSimulation(scene);
  resetMission();
}
picker.addEventListener('change', chooseMission);
chooseMission();

function requestRecovery() {
  if (simulation.observe().phase === 'running') recover = true;
}
function toggleMap() {
  mc.hidden = !mc.hidden;
}

window.addEventListener('keydown', event => {
  if (event.target === picker) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(movementKeys, key)) {
    event.preventDefault();
    keys.add(key);
  }
  if (event.repeat) return;
  if (key === 'e') requestRecovery();
  if (key === 'm') toggleMap();
  if (key === 'r') resetMission();
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', clearControls);
document.addEventListener('visibilitychange', clearControls);

for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touch.set(event.pointerId, button.dataset.key);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, event => touch.delete(event.pointerId));
  }
}
$('start').onclick = () => {
  clearControls();
  simulation.start();
  $('overlay').hidden = true;
};
$('grab').onclick = requestRecovery;
$('toggle').onclick = toggleMap;
$('reset').onclick = resetMission;

function readCommand() {
  const active = new Set([...keys].map(key => movementKeys[key]).concat([...touch.values()]));
  let linear = Number(active.has('forward')) - Number(active.has('back'));
  let angular = Number(active.has('right')) - Number(active.has('left'));
  const pad = Array.from(navigator.getGamepads?.() || []).find(Boolean);
  const pressed = index => Boolean(pad?.buttons[index]?.pressed);
  const axis = index => Math.abs(pad?.axes[index] ?? 0) > .18 ? pad.axes[index] : 0;
  linear += Number(pressed(12)) - Number(pressed(13)) - axis(1);
  angular += Number(pressed(15)) - Number(pressed(14)) + axis(0);
  const nextPadA = pressed(0);
  if (nextPadA && !padA) requestRecovery();
  padA = nextPadA;
  return { linear, angular };
}

function frame(now) {
  if (!document.hidden) {
    accumulator += Math.min(.05, Math.max(0, (now - previousTime) / 1000));
    const command = readCommand();
    while (accumulator >= fixedDt) {
      simulation.step({ ...command, recover });
      recover = false;
      accumulator -= fixedDt;
    }
    render(scene, simulation.snapshot(), simulation.observe());
  }
  previousTime = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
