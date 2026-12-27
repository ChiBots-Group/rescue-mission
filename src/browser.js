'use strict';

const registry = createRegistry(builtInRecords);
const manifest = registry.get('core/foundation', 'manifest');
const modePicker = $('display-mode');
const skinPicker = $('dashboard-skin');
const accentPicker = $('dashboard-accent');
const hud = $('hud');
const cameraView = $('view');
const drivingConsole = $('operator-panel');
const skinAccents = Object.freeze({ ems: '#f1ac48', workshop: '#91dce8', night: '#bda4ff' });
const customAccents = new Map();
for (const skin of Object.keys(skinAccents)) {
  const color = readPreference('chibots.accent.v1.' + skin);
  if (/^#[0-9a-f]{6}$/i.test(color ?? '')) customAccents.set(skin, color);
}

const displayStorageKey = 'chibots.display.v1';
const skinStorageKey = 'chibots.skin.v1';
function readPreference(key) {
  try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
}
function savePreference(key, value) {
  try { globalThis.localStorage?.setItem(key, value); } catch { /* Storage may be unavailable. */ }
}
function defaultDisplay() {
  return window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'classic';
}
function applyDisplay() {
  clearControls();
  const mode = modePicker.value;
  document.body.dataset.display = mode;
  savePreference(displayStorageKey, mode);
  updateLayoutPreview();
  if (mode === 'classic') cameraView.insertBefore(hud, $('overlay'));
  else $('telemetry').append(hud);
}

const previewPalettes = {
  ems: { accent: '#f1ac48', panel: '#304338', console: '#192822', edge: '#688071', background: 'diagonal' },
  workshop: { accent: '#91dce8', panel: '#394b58', console: '#26313a', edge: '#8196a3', background: 'grid' },
  night: { accent: '#bda4ff', panel: '#30274b', console: '#181529', edge: '#75649d', background: 'glow' }
};
function updateLayoutPreview() {
  const preview = document.querySelector?.('#skin-preview .skin-preview-console');
  if (!preview) return;
  preview.dataset.layout = modePicker.value;
  preview.dataset.map = String($('show-map').checked);
  $('layout-preview-caption').textContent = 'Layout preview · ' + modePicker.options[modePicker.selectedIndex].text;
}
function updateSkinPreview() {
  const preview = document.querySelector?.('#skin-preview .skin-preview-console');
  if (!preview) return;
  const palette = previewPalettes[skinPicker.value] ?? previewPalettes.ems;
  for (const key of ['accent', 'panel', 'console', 'edge']) {
    preview.style.setProperty('--preview-' + key, key === 'accent' ? accentPicker.value : palette[key]);
  }
  preview.dataset.pattern = palette.background;
}
function applyRobotPresentation() {
  const visual = simulation.cameraScene?.().robotPresentation ?? scene.robot?.presentation;
  $('robot-presentation-info').hidden = !visual?.description;
  $('robot-presentation-description').textContent = visual?.description ?? '';
  if (!visual) return;
  if (Object.hasOwn(skinAccents, visual.skin)) {
    skinPicker.value = visual.skin;
    applySkin();
  }
  for (const key of ['accent', 'panel', 'console', 'edge']) {
    drivingConsole.style?.setProperty?.(key === 'edge' ? '--panel-edge' : '--' + (key === 'accent' ? 'panel-accent' : key), visual[key]);
  }
  document.body.dataset.robotBackground = visual.background;
  $('active-robot').title = visual.description;
}

function applySkin() {
  clearControls();
  const skin = skinPicker.value;
  document.body.dataset.robotBackground = '';
  for (const key of ['--panel-accent', '--panel', '--console', '--panel-edge']) drivingConsole.style?.removeProperty?.(key);
  document.body.dataset.skin = skin;
  savePreference(skinStorageKey, skin);
  accentPicker.value = customAccents.get(skin) ?? skinAccents[skin];
  document.body.style.setProperty('--panel-accent', accentPicker.value);
  updateSkinPreview();
}

const keys = new Set();
const touch = new Map();
const movementKeys = {
  w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back',
  a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right'
};
let scene;
let simulation;
let keyboardPulse;
let recover = false;
let elevator = false;
let padB = false;
let padA = false;
let waitForNeutralPad = true;
let testingDraft = false;
let activeArtwork = new Map();
let artworkLoad = null;
let sharedMission;
let selectedMission;
let playView = 'mission-selection';
let exhibition = null;
let exhibitionScreen = null;
let exhibitionActivity = 0;
let exhibitionOwnsFullscreen = false;
let exhibitionPadStart = false;
let exhibitionPadBack = false;
function pollExhibitionPad() {
  if (!exhibition || exhibitionScreen === 'playing') return;
  const pad = Array.from(navigator.getGamepads?.() || []).find(Boolean);
  const start = Boolean(pad?.buttons[0]?.pressed);
  const back = Boolean(pad?.buttons[1]?.pressed);
  if (start && !exhibitionPadStart) startExhibitionRun();
  else if (back && !exhibitionPadBack && exhibitionScreen === 'result') {
    $('exhibition-start').textContent = 'Start mission';
    exhibitionAttract();
  }
  exhibitionPadStart = start;
  exhibitionPadBack = back;
}
function exhibitionOutcome(state, limit) {
  if (state.phase === 'complete') return 'complete';
  if (state.phase === 'failed' || state.elapsed >= limit) return 'failed';
  return null;
}
function exhibitionTouch() { if (exhibition) exhibitionActivity = performance.now(); }

function exhibitionAttract() {
  if (!exhibition) return;
  exhibitionScreen = 'attract';
  exhibitionTouch();
  clearControls();
  $('play-screen').hidden = true;
  $('mission-selection').hidden = true;
  $('briefing').hidden = true;
  $('exhibition-screen').hidden = false;
  $('exhibition-screen-title').textContent = 'ChiBots Rescue Mission';
  $('exhibition-message').textContent = 'Drive the robot. ' + missionTitle(exhibition.mission) + ' is ready to play. Press Start or gamepad A.';
  $('exhibition-start').hidden = false;
  $('exhibition-attract').hidden = true;
  $('exhibition-start').focus();
}
function exhibitionResult(phase) {
  if (!exhibition || exhibitionScreen !== 'playing') return;
  exhibitionScreen = 'result';
  clearControls();
  const snapshot = simulation.snapshot();
  $('play-screen').hidden = true;
  $('exhibition-screen').hidden = false;
  $('exhibition-screen-title').textContent = phase === 'complete' ? 'Mission complete' : 'Run ended';
  $('exhibition-message').textContent = phase === 'complete'
    ? 'Finished in ' + Math.floor(snapshot.elapsed) + ' seconds.'
    : 'Time or mission limit reached. Try again.';
  $('exhibition-start').hidden = false;
  $('exhibition-start').textContent = 'Play again';
  $('exhibition-attract').hidden = false;
  exhibitionTouch();
  $('exhibition-start').focus();
}
async function startExhibitionRun() {
  if (!exhibition) return;
  const current = exhibition;
  $('exhibition-start').disabled = true;
  try {
    selectedMission = current.mission;
    chooseMission(selectedMission);
    if (artworkLoad) await artworkLoad;
    if (exhibition !== current) return;
    exhibitionScreen = 'playing';
    exhibitionTouch();
    $('exhibition-screen').hidden = true;
    playView = 'play-screen';
    $('active-mission').textContent = missionTitle(selectedMission);
    showView('play-screen', 'operator-panel');
    startMission();
  } catch (error) {
    $('exhibition-message').textContent = error.message;
  } finally { $('exhibition-start').disabled = false; }
}
function leaveExhibition() {
  if (!exhibition) return;
  exhibition = null;
  exhibitionScreen = null;
  document.body.classList.remove('exhibition-active');
  $('exhibition-screen').hidden = true;
  if (exhibitionOwnsFullscreen && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  exhibitionOwnsFullscreen = false;
  showMissionSelection();
}
$('enter-exhibition').onclick = () => {
  const seconds = Number($('exhibition-limit').value);
  const idle = Number($('exhibition-idle').value);
  if (!Number.isInteger(seconds) || seconds < 10 || seconds > 3600 ||
      !Number.isInteger(idle) || idle < 15 || idle > 600) {
    $('exhibition-settings-status').textContent = 'Enter a time limit of 10–3600 and idle time of 15–600 seconds.';
    return;
  }
  const mission = $('exhibition-mission').value;
  if (![trainingId, ...builtInRescues.keys()].includes(mission)) {
    $('exhibition-settings-status').textContent = 'Choose a built-in mission.';
    return;
  }
  exhibition = { mission, seconds, idle };
  document.body.classList.add('exhibition-active');
  if ($('exhibition-fullscreen').checked && document.documentElement?.requestFullscreen) {
    document.documentElement.requestFullscreen().then(() => { exhibitionOwnsFullscreen = true; }).catch(() => {
      $('exhibition-settings-status').textContent = 'Fullscreen was unavailable.';
    });
  }
  $('exhibition-start').textContent = 'Start mission';
  exhibitionAttract();
};
$('exhibition-start').onclick = startExhibitionRun;
$('exhibition-attract').onclick = () => {
  $('exhibition-start').textContent = 'Start mission';
  exhibitionAttract();
};
$('exhibition-exit').onclick = leaveExhibition;
document.addEventListener('pointerdown', exhibitionTouch);
window.addEventListener('keydown', exhibitionTouch);

const viewNavigation = {
  'mission-selection': 'nav-play', 'open-package': 'nav-play', briefing: 'nav-play', 'play-screen': 'nav-play',
  editor: 'create-mission', settings: 'nav-settings', about: 'nav-about'
};

function showView(view, focusId) {
  if (exhibition && !['play-screen', 'mission-selection'].includes(view)) return;
  clearControls();
  for (const id of Object.keys(viewNavigation)) $(id).hidden = id !== view;
  for (const id of new Set(Object.values(viewNavigation))) {
    if (id === viewNavigation[view]) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  }
  $('package-status').hidden = !['mission-selection', 'open-package', 'briefing'].includes(view);
  if (focusId) $(focusId).focus();
}

let previousTime = performance.now();
let accumulator = 0;

function clearControls() {
  keys.clear();
  touch.clear();
  keyboardPulse = undefined;
  waitForNeutralPad = true;
  recover = false;
  elevator = false;
  accumulator = 0;
  previousTime = performance.now();
}

const savedDisplay = readPreference(displayStorageKey);
modePicker.value = ['classic', 'touch', 'console'].includes(savedDisplay) ? savedDisplay : defaultDisplay();
const savedSkin = readPreference(skinStorageKey);
skinPicker.value = Object.hasOwn(skinAccents, savedSkin) ? savedSkin : 'ems';
applyDisplay();
applySkin();
modePicker.addEventListener('change', applyDisplay);
skinPicker.addEventListener('change', applySkin);
accentPicker.addEventListener('input', () => {
  customAccents.set(skinPicker.value, accentPicker.value);
  savePreference('chibots.accent.v1.' + skinPicker.value, accentPicker.value);
  applySkin();
});
$('reset-skin').onclick = () => {
  customAccents.delete(skinPicker.value);
savePreference('chibots.accent.v1.' + skinPicker.value, '');
  applySkin();
};
window.matchMedia?.('(orientation: portrait)').addEventListener('change', clearControls);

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

const trainingId = 'training/recovery';
const builtInRescues = new Map([
  ['two-floor-preview', twoFloorData],
  ['navigation-challenge', navigationData],
  ['provisional-classic', classicData]
]);
const missionIds = [trainingId, ...builtInRescues.keys(),
  ...manifest.entryMissionRefs.filter(id => id !== trainingId)];
const missionGoals = new Map([
  [trainingId, 'Practice driving, reading the minimap, and bringing one target home.'],
  ['two-floor-preview', 'Ride the elevator and deliver upstairs targets one at a time.'],
  ['navigation-challenge', 'Navigate around barriers to reach the green goal zone.'],
  ['provisional-classic', 'Explore the provisional two-floor reconstruction and return the baby to safety.'],
  ['prototype/rescue', 'Find one rescue target in the original single-floor map and bring it home.']
]);

function missionTitle(id) {
  if (id === 'shared-mission') return sharedMission.data.title;
  return (builtInRescues.get(id) ?? registry.get(id, 'mission')).title;
}

const openPackageCard = $('open-package-card');
function renderCards() {
  const cards = $('mission-cards');
  cards.replaceChildren();
  for (const id of sharedMission ? [...missionIds, 'shared-mission'] : missionIds) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mission-card';
    button.setAttribute('data-mission', id);
    const title = document.createElement('strong');
    title.textContent = missionTitle(id);
    const goal = document.createElement('small');
    goal.textContent = missionGoals.get(id) ?? 'Imported mission ZIP';
    if (id === trainingId) {
      const recommendation = document.createElement('span');
      recommendation.className = 'start-here';
      recommendation.textContent = 'Start here';
      button.append(recommendation);
    }
    button.append(title, goal);
    button.onclick = () => openBriefing(id);
    cards.append(button);
  }
  cards.append(openPackageCard);
}

function openBriefing(id) {
  $('package-status').textContent = '';
  selectedMission = id;
  chooseMission(id);
  const objective = simulation.observe();
  $('navigation-quick-start').hidden = id !== 'navigation-challenge';
  $('briefing-title').textContent = missionTitle(id);
  $('briefing-goal').textContent = missionGoals.get(id) ?? $('intro').textContent;
  const steps = [
    'Drive with W/S or ↑/↓ and turn with A/D or ←/→. On touch screens, hold the direction buttons. With a gamepad, use the left stick or D-pad.',
    'Use the minimap to find your robot and plan a route. Press M or tap Toggle map to show it.'
  ];
  if (objective.hasElevators) steps.push('Center the robot on the purple pad. When the elevator is ready, press F, tap Ride, or press B on the gamepad.');
  if ((objective.total ?? 1) > 0) {
    steps.push('Approach and face the target. When it is in reach, press E, tap Recover, or press A on the gamepad.');
    steps.push(simulation.cameraScene
      ? 'Return to the green zone. Press E, tap Deliver, or press A on the gamepad to unload.'
      : 'Drive back into the green zone to deliver the target automatically.');
  } else if (objective.trackVisit) {
    steps.push('Enter the green zone to complete the navigation objective.');
  }
  if (id === trainingId) {
    steps[0] += ' The target starts straight ahead.';
    steps[3] += ' Turn around after recovery and drive back to where you started.';
  }
  $('briefing-steps').replaceChildren(...steps.map(text => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
  playView = 'briefing';
  showView(playView, 'briefing-title');
}

function showMissionSelection() {
  playView = 'mission-selection';
  $('package-status').textContent = '';
  showView(playView, 'play-heading');
}

renderCards();
$('open-package-card').onclick = () => {
  playView = 'open-package';
  showView(playView, 'open-package-heading');
};
$('open-package-back').onclick = showMissionSelection;
$('nav-play').onclick = () => showView(playView, {
  'mission-selection': 'play-heading', 'open-package': 'open-package-heading', briefing: 'briefing-title', 'play-screen': 'operator-panel'
}[playView]);
$('nav-settings').onclick = () => showView('settings', 'settings-heading');
$('nav-about').onclick = () => showView('about', 'about-heading');
$('briefing-back').onclick = showMissionSelection;
$('leave-mission').onclick = () => {
  if (exhibition) { exhibitionAttract(); return; }
  if (!confirmEndRun('End this run and return to all missions?')) return;
  showMissionSelection();
};
$('briefing-start').onclick = async () => {
  const mission = selectedMission;
  if (artworkLoad) await artworkLoad;
  if (playView !== 'briefing' || selectedMission !== mission) return;
  playView = 'play-screen';
  $('active-mission').textContent = missionTitle(selectedMission);
  showView(playView, 'operator-panel');
  startMission();
};

function describeControls(explicitDelivery, hasElevators = explicitDelivery, hasTargets = true) {
  $('guide-recover').hidden = !hasTargets;
  $('guide-elevator').hidden = !hasElevators;
  $('lift').hidden = !hasElevators;
  $('map-key').textContent = planLegend(hasElevators ? ['zone', 'elevator'] : ['zone']);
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

function chooseMission(id) {
  const builtIn = builtInRescues.get(id);
  activeArtwork = new Map();
  artworkLoad = null;
  if (id === 'shared-mission' && sharedMission) {
    simulation = createTwoFloorMission(sharedMission.data, registry);
    activeArtwork = sharedMission.images;
    scene = simulation.cameraScene();
  } else if (builtIn) {
    simulation = createTwoFloorMission(builtIn, registry);
    scene = simulation.cameraScene();
    if (typeof Image !== 'undefined' && (simulation.libraryArtwork().size || simulation.artwork().size)) {
      const loading = simulation;
      artworkLoad = decodeSessionArtwork(loading).then(({ images, failures }) => {
        if (simulation !== loading) return;
        activeArtwork = images;
        if (failures.length) console.warn('Artwork fallback:', failures);
      }).catch(error => console.warn('Artwork could not be loaded:', error));
    }
  } else {
    scene = registry.mission(id);
    simulation = createSimulation(scene);
  }
  const observation = simulation.observe();
  $('package-attribution').hidden = id !== 'shared-mission' || !activeArtwork.size;
  describeControls(Boolean(simulation.cameraScene), observation.hasElevators ?? false, observation.total !== 0);
  resetMission();
}


function requestRecovery() {
  if (simulation.observe().phase === 'running') recover = true;
}
function applyMapVisibility() {
  updateLayoutPreview();
  const visible = $('show-map').checked;
  $('map-panel').hidden = !visible;
  mc.hidden = !visible;
  drivingConsole.classList.toggle('no-map', !visible);
  $('toggle').setAttribute('aria-pressed', String(visible));
}

function toggleMap() {
  $('show-map').checked = !$('show-map').checked;
  applyMapVisibility();
}

$('show-map').onchange = applyMapVisibility;

window.addEventListener('keydown', event => {
  if ($('play-screen').hidden || event.defaultPrevented || event.altKey || event.ctrlKey ||
      event.metaKey || event.shiftKey || !drivingConsole.contains(event.target) ||
      ['SELECT', 'INPUT', 'TEXTAREA'].includes(event.target.tagName) || event.target.isContentEditable) return;
  const key = event.key.toLowerCase();
  if (Object.hasOwn(movementKeys, key)) {
    event.preventDefault();
    keys.add(key);
  }
  if (event.repeat) return;
  if (key === 'e') requestRecovery();
  if (key === 'f') requestElevator();
  if (key === 'm') toggleMap();
  if (key === 'r') requestRestart();
});
window.addEventListener('keyup', event => keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', clearControls);
drivingConsole.addEventListener('focusout', event => {
  if (!drivingConsole.contains(event.relatedTarget)) clearControls();
});
document.addEventListener('visibilitychange', clearControls);

for (const button of document.querySelectorAll('.bottom button, #start')) {
  button.addEventListener('selectstart', event => event.preventDefault());
  button.addEventListener('contextmenu', event => event.preventDefault());
}
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('click', event => {
    if (event.detail === 0 && simulation.observe().phase === 'running') {
      keyboardPulse = { direction: button.dataset.key, steps: 6 };
    }
  });
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    drivingConsole.focus({ preventScroll: true });
    touch.set(event.pointerId, button.dataset.key);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, event => touch.delete(event.pointerId));
  }
}
function startMission() {
  clearControls();
  simulation.start();
  applyRobotPresentation();
  $('overlay').hidden = true;
  drivingConsole.focus({ preventScroll: true });
}
$('start').onclick = startMission;
function requestElevator() {
  if (simulation.observe().hasElevators && simulation.observe().phase === 'running') elevator = true;
}
$('lift').onclick = requestElevator;
$('grab').onclick = requestRecovery;
$('toggle').onclick = toggleMap;
function confirmEndRun(message) {
  if (simulation.observe().phase !== 'running') return true;
  clearControls();
  return window.confirm(message);
}

function requestRestart() {
  if (exhibition) { resetMission(); startMission(); exhibitionTouch(); return; }
  if (!confirmEndRun('Restart this mission? Current progress will be lost.')) return;
  resetMission();
  $('start').focus();
}

$('reset').onclick = requestRestart;

function readCommand() {
  const active = new Set([...keys].map(key => movementKeys[key]).concat([...touch.values()]));
  let linear = Number(active.has('forward')) - Number(active.has('back'));
  let angular = Number(active.has('right')) - Number(active.has('left'));
  const pad = Array.from(navigator.getGamepads?.() || []).find(Boolean);
  const pressed = index => Boolean(pad?.buttons[index]?.pressed);
  const axis = index => Math.abs(pad?.axes[index] ?? 0) > .18 ? pad.axes[index] : 0;
  const drive = Number(pressed(12)) - Number(pressed(13)) - axis(1);
  const turn = Number(pressed(15)) - Number(pressed(14)) + axis(0);
  const nextPadA = pressed(0);
  const nextPadB = pressed(1);
  if (waitForNeutralPad) {
    waitForNeutralPad = Boolean(drive || turn || nextPadA || nextPadB);
  } else {
    linear += drive;
    angular += turn;
    if (nextPadA && !padA) requestRecovery();
    if (nextPadB && !padB) requestElevator();
  }
  padA = nextPadA;
  padB = nextPadB;
  return { linear, angular };
}

function frame(now) {
  if (exhibition) pollExhibitionPad();
  if (exhibition && now - exhibitionActivity >= exhibition.idle * 1000 && exhibitionScreen !== 'attract') {
    $('exhibition-start').textContent = 'Start mission';
    exhibitionAttract();
  }
  if ((!exhibition || exhibitionScreen === 'playing') && !document.hidden && !$('play-screen').hidden) {
    accumulator += Math.min(.05, Math.max(0, (now - previousTime) / 1000));
    const command = readCommand();
    if (exhibition && (command.linear || command.angular || recover || elevator)) exhibitionTouch();
    while (accumulator >= fixedDt) {
      const pulse = keyboardPulse?.direction;
      simulation.step({
        linear: command.linear + Number(pulse === 'forward') - Number(pulse === 'back'),
        angular: command.angular + Number(pulse === 'right') - Number(pulse === 'left'),
        recover, elevator
      });
      if (keyboardPulse && --keyboardPulse.steps === 0) keyboardPulse = undefined;
      elevator = false;
      recover = false;
      accumulator -= fixedDt;
      if (exhibition && exhibitionScreen === 'playing') {
        const state = simulation.snapshot();
        const outcome = exhibitionOutcome(state, exhibition.seconds);
        if (outcome) {
          exhibitionResult(outcome);
          break;
        }
      }
    }
    if (!exhibition || exhibitionScreen === 'playing') render({ ...(simulation.cameraScene?.() ?? scene), robotPresentation: simulation.cameraScene?.().robotPresentation ?? scene.robot?.presentation, artworkImages: activeArtwork },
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
  showView,
  testPlay: (draftSimulation, images, failures) => {
    testingDraft = true;
    clearControls();
    simulation = draftSimulation;
    activeArtwork = images;
    $('test-artwork-status').hidden = failures.length === 0;
    $('test-artwork-status').textContent = failures.length ? 'Using fallback artwork for: ' + failures.join(', ') : '';
    scene = simulation.cameraScene();
    $('leave-mission').hidden = true;
    $('active-mission').textContent = 'Test play · ' + scene.definition.title;
    playView = 'play-screen';
    showView(playView, 'operator-panel');
    $('exit-test').hidden = false;
    const { hasElevators, total } = simulation.observe();
    describeControls(true, hasElevators, total > 0);
    simulation.start();
    $('overlay').hidden = true;
  },
  exitTest: () => {
    if (!testingDraft) return;
    testingDraft = false;
    $('leave-mission').hidden = false;
    $('exit-test').hidden = true;
    $('test-artwork-status').hidden = true;
    playView = 'mission-selection';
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
    if ($('open-package').hidden) return;
    const credits = $('package-credits');
    credits.replaceChildren();
    for (const record of [...check.artwork().values(), ...check.libraryArtwork().values()]) {
      const li = document.createElement('li');
      li.textContent = record.title + ' · ' + record.creator + ' · ' + record.license;
      credits.append(li);
    }
    sharedMission = { data: mission, images };
    renderCards();
    openBriefing('shared-mission');
    status.textContent = 'Mission ZIP opened. Bundled dependencies: ' + bundled + '.' +
      (failures.length ? ' Using fallback artwork for: ' + failures.join(', ') : '');
  } catch (error) {
    status.textContent = 'Could not open mission ZIP. ' + error.message;
  } finally {
    openingPackage = false;
  }
};

