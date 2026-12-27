'use strict';

const registry = createRegistry(builtInRecords);
const manifest = registry.get('core/foundation', 'manifest');
const picker = $('mission');
const modePicker = $('display-mode');
const skinPicker = $('dashboard-skin');
const accentPicker = $('dashboard-accent');
const hud = $('hud');
const cameraView = $('view');
const skinAccents = Object.freeze({ ems: '#f1ac48', workshop: '#91dce8', night: '#bda4ff' });
const customAccents = new Map();

function applyDisplay() {
  const mode = modePicker.value;
  document.body.dataset.display = mode;
  $('dashboard-options').hidden = mode !== 'dashboard';
  if (mode === 'onscreen') cameraView.insertBefore(hud, $('map'));
  else cameraView.before(hud);
}

function applySkin() {
  const skin = skinPicker.value;
  document.body.dataset.skin = skin;
  accentPicker.value = customAccents.get(skin) ?? skinAccents[skin];
  document.body.style.setProperty('--panel-accent', accentPicker.value);
}

modePicker.value = 'mobile';
skinPicker.value = 'ems';
applyDisplay();
applySkin();
modePicker.addEventListener('change', applyDisplay);
skinPicker.addEventListener('change', applySkin);
accentPicker.addEventListener('input', () => {
  customAccents.set(skinPicker.value, accentPicker.value);
  applySkin();
});
$('reset-skin').onclick = () => {
  customAccents.delete(skinPicker.value);
  applySkin();
};
const keys = new Set();
const touch = new Map();
const movementKeys = {
  w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back',
  a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right'
};
let scene;
let simulation;
let recover = false;
let elevator = false;
let padB = false;
let padA = false;
let previousTime = performance.now();
let accumulator = 0;

function clearControls() {
  keys.clear();
  touch.clear();
  recover = false;
  elevator = false;
  accumulator = 0;
  previousTime = performance.now();
}

function resetMission() {
  clearControls();
  simulation.reset();
  $('headline').textContent = scene.definition.title;
  $('intro').textContent = simulation.cameraScene
    ? 'Drive to the purple elevator pad and press F. Recover each upstairs target with E, take the elevator back, then press E in the green zone to unload. The robot carries one target per trip.'
    : 'Find the rescue target, recover it, and return to the green deployment zone.';
  $('start').textContent = 'Start mission';
  $('overlay').hidden = false;
}

for (const id of manifest.entryMissionRefs) {
  picker.add(new Option(registry.get(id, 'mission').title, id));
}

picker.add(new Option(twoFloorData.title, 'two-floor-preview'));
picker.value = 'two-floor-preview';

function chooseMission() {
  const multiFloor = picker.value === 'two-floor-preview';
  if (multiFloor) {
    simulation = createTwoFloorMission(twoFloorData, registry);
    scene = simulation.cameraScene();
  } else {
    scene = registry.mission(picker.value);
    simulation = createSimulation(scene);
  }
  $('lift').hidden = !multiFloor;
  $('grab').textContent = multiFloor ? 'Recover / Deliver / E' : 'Recover / E';
  $('instructions').textContent = multiFloor
    ? 'Keyboard: W/S or ↑/↓ drive · A/D or ←/→ turn · E recover or deliver · F elevator · M map · R restart. Touch: hold the direction buttons and tap actions. Gamepad: left stick or D-pad to drive, A to recover or deliver, B for the elevator. Purple = elevator. Green = delivery zone.'
    : 'Keyboard: W/S or ↑/↓ drive · A/D or ←/→ turn · E recover · M map · R restart. Touch: hold the direction buttons and tap actions. Gamepad: left stick or D-pad to drive, A to recover. Return to the green zone to deliver.';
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
  if (['SELECT', 'INPUT', 'TEXTAREA'].includes(event.target?.tagName)) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(movementKeys, key)) {
    event.preventDefault();
    keys.add(key);
  }
  if (event.repeat) return;
  if (key === 'e') requestRecovery();
  if (key === 'f') requestElevator();
  if (key === 'm') toggleMap();
  if (key === 'r') resetMission();
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', clearControls);
document.addEventListener('visibilitychange', clearControls);

for (const button of document.querySelectorAll('.bottom button, #start')) {
  button.addEventListener('selectstart', event => event.preventDefault());
  button.addEventListener('contextmenu', event => event.preventDefault());
}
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
function requestElevator() {
  if (simulation.cameraScene && simulation.observe().phase === 'running') elevator = true;
}
$('lift').onclick = requestElevator;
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
  const nextPadB = pressed(1);
  if (nextPadB && !padB) requestElevator();
  padB = nextPadB;
  return { linear, angular };
}

function frame(now) {
  if (!document.hidden) {
    accumulator += Math.min(.05, Math.max(0, (now - previousTime) / 1000));
    const command = readCommand();
    while (accumulator >= fixedDt) {
      simulation.step({ ...command, recover, elevator });
      elevator = false;
      recover = false;
      accumulator -= fixedDt;
    }
    render(simulation.cameraScene?.() ?? scene, simulation.snapshot(), simulation.observe());
  }
  previousTime = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
