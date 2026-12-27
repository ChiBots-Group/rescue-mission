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
let testingDraft = false;
let activeArtwork = new Map();
let sharedMission;
let sharedOption;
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
  const observation = simulation.observe();
  if (observation.total === 0) {
    $('intro').textContent = observation.trackVisit
      ? 'Drive around the barriers to reach the green zone. Use the minimap to plan your route.'
      : 'Stay active until the objective time is reached.';
  } else {
    $('intro').textContent = observation.hasElevators
      ? 'Drive to the purple elevator pad and press F. Recover each upstairs target with E, take the elevator back, then press E in the green zone to unload. The robot carries one target per trip.'
      : 'Find the rescue target, recover it, and return to the green deployment zone.';
  }
  $('start').textContent = 'Start mission';
  $('overlay').hidden = false;
}

for (const id of manifest.entryMissionRefs) {
  picker.add(new Option(registry.get(id, 'mission').title, id));
}

const builtInRescues = new Map([
  ['two-floor-preview', twoFloorData],
  ['navigation-challenge', navigationData]
]);
for (const [id, mission] of builtInRescues) picker.add(new Option(mission.title, id));
picker.value = 'two-floor-preview';

function describeControls(explicitDelivery, hasElevators = explicitDelivery, hasTargets = true) {
  $('lift').hidden = !hasElevators;
  $('grab').hidden = !hasTargets;
  $('grab').textContent = explicitDelivery ? 'Recover / Deliver / E' : 'Recover / E';
  const recover = explicitDelivery ? 'recover or deliver' : 'recover';
  $('instructions').textContent =
    'Keyboard: W/S or ↑/↓ drive · A/D or ←/→ turn' + (hasTargets ? ' · E ' + recover : '') +
    (hasElevators ? ' · F elevator' : '') +
    ' · M map · R restart. Touch: hold the direction buttons and tap actions. ' +
    'Gamepad: left stick or D-pad to drive' + (hasTargets ? ', A to ' + recover : '') +
    (hasElevators ? ', B for the elevator. Purple = elevator.' : '.') +
    (hasTargets ? (explicitDelivery ? ' Green = delivery zone.' : ' Return to the green zone to deliver.') : ' Green = mission zone.');
}

function chooseMission() {
  const builtIn = builtInRescues.get(picker.value);
  activeArtwork = new Map();
  if (picker.value === 'shared-mission' && sharedMission) {
    simulation = createTwoFloorMission(sharedMission.data, registry);
    activeArtwork = sharedMission.images;
    scene = simulation.cameraScene();
  } else if (builtIn) {
    simulation = createTwoFloorMission(builtIn, registry);
    scene = simulation.cameraScene();
  } else {
    scene = registry.mission(picker.value);
    simulation = createSimulation(scene);
  }
  const observation = simulation.observe();
  $('package-attribution').hidden = picker.value !== 'shared-mission' || !activeArtwork.size;
  describeControls(Boolean(simulation.cameraScene), observation.hasElevators ?? false, observation.total !== 0);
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
  if (!$('editor').hidden || ['SELECT', 'INPUT', 'TEXTAREA'].includes(event.target?.tagName)) return;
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
  if (simulation.observe().hasElevators && simulation.observe().phase === 'running') elevator = true;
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
  if (!document.hidden && !$('play-screen').hidden) {
    accumulator += Math.min(.05, Math.max(0, (now - previousTime) / 1000));
    const command = readCommand();
    while (accumulator >= fixedDt) {
      simulation.step({ ...command, recover, elevator });
      elevator = false;
      recover = false;
      accumulator -= fixedDt;
    }
    render({ ...(simulation.cameraScene?.() ?? scene), artworkImages: activeArtwork },
      simulation.snapshot(), simulation.observe());
  }
  previousTime = now;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

setupMissionEditor({
  template: { ...twoFloorData, title: 'My rescue mission' },
  robots: builtInRecords.filter(record => record.kind === 'robot'),
  references: {
    robotIds: builtInRecords.filter(record => record.kind === 'robot').map(record => record.id),
    targetIds: builtInRecords.filter(record => record.kind === 'target').map(record => record.id),
    assetIds: builtInRecords.filter(record => record.kind === 'asset').map(record => record.id)
  },
  validate: (mission, robotRef) => createTwoFloorMission(mission, registry, robotRef),
  validateSettings: mission => {
    resolveMissionRobots(mission, registry);
    resolveMissionRules(mission);
  },
  testPlay: (draftSimulation, images, failures) => {
    testingDraft = true;
    clearControls();
    simulation = draftSimulation;
    activeArtwork = images;
    $('package-status').textContent = failures.length ? 'Using fallback artwork for: ' + failures.join(', ') : '';
    scene = simulation.cameraScene();
    picker.disabled = true;
    $('create-mission').hidden = true;
    $('exit-test').hidden = false;
    const { hasElevators, total } = simulation.observe();
    describeControls(true, hasElevators, total > 0);
    simulation.start();
    $('overlay').hidden = true;
  },
  exitTest: () => {
    if (!testingDraft) return;
    testingDraft = false;
    picker.disabled = false;
    $('exit-test').hidden = true;
    chooseMission();
  }
});

$('download-package-schema').onclick = () =>
  downloadMissionFile(JSON.stringify(publicPackageSchema, null, 2), 'application/schema+json', 'mission-package-v1.schema.json');
$('download-mission-schema').onclick = () =>
  downloadMissionFile(JSON.stringify(publicMissionSchema, null, 2), 'application/schema+json', 'mission-definition-v1.schema.json');
const missionPackagePicker = $('open-mission-package');
let openingPackage = false;
missionPackagePicker.onchange = async () => {
  const file = missionPackagePicker.files[0];
  missionPackagePicker.value = '';
  if (!file || openingPackage) return;
  const status = $('package-status');
  if (file.size > missionZipLimit) {
    status.textContent = 'Choose a mission ZIP under 16 MB.';
    return;
  }
  openingPackage = true;
  try {
    const { kind, mission, dependencies } = importMissionPackage(new Uint8Array(await file.arrayBuffer()));
    if (kind !== 'missionPackage') throw Error('Use Open draft in the editor for artwork drafts.');
    const check = createTwoFloorMission(mission, registry);
    const { images, failures } = await decodeSessionArtwork(check);
    const bundled = dependencies.map(({ id, version }) => id + ' ' + version).join(', ');
    if (!window.confirm('Play "' + mission.title + '"? This package includes ' + check.artwork().size +
        ' custom image(s). Bundled dependencies: ' + bundled + '.')) return;
    if (!$('editor').hidden) throw Error('Return to the game before opening a mission ZIP.');
    const credits = $('package-credits');
    credits.replaceChildren();
    for (const record of [...check.artwork().values(), ...check.libraryArtwork().values()]) {
      const li = document.createElement('li');
      li.textContent = record.title + ' · ' + record.creator + ' · ' + record.license;
      credits.append(li);
    }
    sharedMission = { data: mission, images };
    if (!sharedOption) {
      sharedOption = new Option(mission.title, 'shared-mission');
      picker.add(sharedOption);
    } else sharedOption.text = mission.title;
    picker.value = 'shared-mission';
    chooseMission();
    status.textContent = 'Mission package opened. Press Start mission.' +
      (failures.length ? ' Using fallback artwork for: ' + failures.join(', ') : '');
  } catch (error) {
    status.textContent = 'Could not open mission ZIP. ' + error.message;
  } finally {
    openingPackage = false;
  }
};
