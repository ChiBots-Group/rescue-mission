// Procedural camera renderer adapted from the archived v0.1 fixture.
const $ = id => document.getElementById(id);
const c = $('screen'), ctx = c.getContext('2d'), mc = $('map'), m = mc.getContext('2d');
const W = c.width, H = c.height, FOV = Math.PI / 3, depth = new Float32Array(W);
const notices = {
  ready: 'Ready for deployment.',
  search: 'Search the building for the rescue target.',
  navigate: 'Drive to the green mission zone.',
  survive: 'Stay active until the objective time is reached.',
  return: 'Target secured. Return to the green zone.',
  secured: 'Target secured! Return to the green deployment zone.',
  'out-of-reach': 'Move closer and face the rescue target.',
  delivered: 'Mission complete! Target delivered safely.',
  'lift-travel': 'Elevator in transit. Cargo stays with the robot.',
  'lift-arrived': 'Elevator arrived. Cargo stays with the robot.',
  'lift-unavailable': 'Drive onto the purple elevator pad before using the elevator.',
  'one-delivered': 'Target delivered. Check the goal for remaining progress.',
  'no-gripper': 'This robot has no gripper and cannot pick up a target.',
  'time-expired': 'Time ran out.',
  'miss-limit': 'The missed recovery limit was reached.',
  'all-delivered': 'Mission complete! Objective achieved.'
};
function setFeedbackText(id, text) {
  const element = $(id);
  if (element.textContent !== text) element.textContent = text;
}

function describeObjective({ title, type, countState, count, required, complete }) {
  if (type === 'visit-zone') return (title || 'Reach the green goal zone') + (complete ? ' (complete)' : '');
  const description = type === 'survive' ? 'Stay active' :
    ({ located: 'Find targets', secured: 'Secure targets', delivered: 'Deliver targets' })[countState];
  const unit = type === 'survive' ? ' s' : '';
  return (title || description) + ' (' + Math.min(count, required) + '/' + required + unit +
    (complete ? ', complete)' : ')');
}

function missionAction(observation) {
  const { phase, inTransit, liftAvailable, liftDestination, recoveryAvailable, carrying,
    hasGripper, total, trackVisit, trackTime, hasElevators } = observation;
  if (phase === 'ready') return 'Select Start mission.';
  if (phase !== 'running') return phase === 'complete' ? 'Play again or choose another mission.' : 'Try again or choose another mission.';
  if (inTransit) return 'Wait for the elevator doors to open.';
  if (recoveryAvailable) return carrying ? 'Deliver cargo here (E).' : 'Recover the target (E).';
  if (liftAvailable) return 'Ride to ' + liftDestination + ' (F).';
  if (carrying) return hasElevators
    ? 'Return to the green delivery zone. Use the elevator if needed.'
    : 'Return to the green deployment zone.';
  if (total === 0 && trackVisit) return 'Drive into the green goal zone.';
  if (total === 0 && trackTime) return 'Keep the mission running.';
  if (hasGripper === false && total > 0) return 'Recovery is unavailable. This robot has no gripper.';
  return hasElevators ? 'Approach a target or drive onto the purple elevator pad.' : 'Drive toward the target and face it.';
}

function renderMissionFeedback(observation) {
  const { notice, objectiveProgress, phase } = observation;
  setFeedbackText('objective', objectiveProgress?.map(describeObjective).join(' · ') ??
    (phase === 'complete' ? 'Deliver the target to the green zone (complete)' : 'Deliver the target to the green zone'));
  setFeedbackText('hint', missionAction(observation));
  const event = notice === 'return' && objectiveProgress
    ? 'Delivery unavailable. Move the robot into the green delivery zone before unloading.'
    : notices[notice];
  setFeedbackText('status', event);
}

function drawMinimap(world, elevators, pose) {
  const { tiles, home, obstacleTiles } = world;
  const scale = Math.min(150 / tiles[0].length, 138 / tiles.length);
  const originX = 5;
  const originY = 11;
  m.fillStyle = '#111b1e';
  m.fillRect(0, 0, 160, 160);
  tiles.forEach((row, y) => [...row].forEach((tile, x) => {
    m.fillStyle = obstacleTiles?.has(x + ':' + y) ? '#a6693a' : tile === '1' ? '#748380' : '#26373a';
    m.fillRect(originX + x * scale, originY + y * scale, scale - .6, scale - .6);
  }));
  function marker(type, point, size) {
    const { color, symbol } = planSymbols[type];
    const x = originX + point.x * scale;
    const y = originY + point.y * scale;
    m.fillStyle = color;
    m.fillRect(x - size * scale / 2, y - size * scale / 2, size * scale, size * scale);
    m.fillStyle = '#111b1e';
    m.textAlign = 'center';
    m.textBaseline = 'middle';
    m.font = 'bold ' + Math.max(7, Math.min(12, size * scale - 1)) + 'px sans-serif';
    m.fillText(symbol, x, y);
  }
  if (home) marker('zone', home, 1.3);
  for (const elevator of elevators) marker('elevator', elevator, .85);
  m.save();
  m.translate(originX + pose.x * scale, originY + pose.y * scale);
  m.rotate(pose.heading);
  m.fillStyle = planSymbols.spawn.color;
  m.beginPath();
  m.moveTo(7, 0);
  m.lineTo(-5, -4);
  m.lineTo(-5, 4);
  m.closePath();
  m.fill();
  m.restore();
}
function render(scene, p, observation){const { world, definition, asset } = scene;
const elevators = scene.elevators ?? [];
const images = scene.artworkImages ?? new Map();
const floorPicture = images.get(scene.floorArtRef);
const zonePicture = images.get(scene.zoneArtRef);
const wallPicture = images.get(scene.wallArtRef);
const { tiles: LEVEL, home: HOME, target: VICTIM } = world;
const [bodyColor, faceColor, trimColor] = asset.colors;
const  horizon=H*.48,proj=W/(2*Math.tan(FOV/2));let g=ctx.createLinearGradient(0,0,0,horizon);g.addColorStop(0,'#19262b');g.addColorStop(1,'#465359');ctx.fillStyle=g;ctx.fillRect(0,0,W,horizon);g=ctx.createLinearGradient(0,horizon,0,H);g.addColorStop(0,'#41494a');g.addColorStop(1,'#222a2b');ctx.fillStyle=g;ctx.fillRect(0,horizon,W,H-horizon);
// Floor projection: checker tiles and green deployment zone.
for(let sy=Math.ceil(horizon)+2;sy<H;sy+=3){let dist=.5*proj/(sy-horizon);for(let sx=0;sx<W;sx+=4){let lateral=(sx-W/2)/proj*dist,wx=p.x+Math.cos(p.heading)*dist-Math.sin(p.heading)*lateral,wy=p.y+Math.sin(p.heading)*dist+Math.cos(p.heading)*lateral;if(elevators.some(elevator => Math.hypot(wx-elevator.x,wy-elevator.y)<elevator.range)){ctx.fillStyle='#7359ac';ctx.fillRect(sx,sy,4,3)}else if(HOME && Math.hypot(wx-HOME.x,wy-HOME.y)<definition.deliveryRadius){ctx.fillStyle=sampleLibraryPixel(zonePicture,wx,wy)??(((Math.floor(wx*5)+Math.floor(wy*5))%2===0)?'#327d58':'#28694b');ctx.fillRect(sx,sy,4,3)}else if(floorPicture||(Math.floor(wx)+Math.floor(wy))%2===0){ctx.fillStyle=sampleLibraryPixel(floorPicture,wx,wy)??'rgba(190,210,204,.035)';ctx.fillRect(sx,sy,4,3)}}}
for (let x = 0; x < W; x += 2) {
  const angle = p.heading + Math.atan((x - W / 2) / proj);
  const ray = castRay(world.renderTiles ? { ...world, tiles: world.renderTiles } : world, p.x, p.y, angle);
  const distance = Math.max(.04, ray.d * Math.cos(angle - p.heading));
  const height = proj / distance;
  const top = horizon - height / 2;
  const shade = Math.max(.22, 1 / (1 + distance * .15)) * (ray.side ? .75 : 1);
  const cell = ray.mx + ':' + ray.my;
  const obstacle = world.obstacleTiles?.has(cell);
  const variants = scene.wallArtVariants;
  // A stable cell hash keeps the same panel visible from every viewpoint.
  const variant = variants?.length ? variants[((ray.mx * 73856093 ^ ray.my * 19349663) >>> 0) % variants.length] : null;
  const material = obstacle ? images.get(world.obstacleArt?.get(cell)) : (images.get(variant) ?? wallPicture);
  if (material) {
    const u = Math.floor((ray.u - Math.floor(ray.u)) * material.naturalWidth);
    ctx.drawImage(material, u, 0, 1, material.naturalHeight, x, top, 2, height);
    ctx.fillStyle = 'rgba(0,0,0,' + (1 - shade) + ')';
  } else {
    const base = obstacle ? [151, 99, 54] : (ray.mx + ray.my) % 2 === 0 ? [119, 132, 130] : [145, 150, 138];
    const stripe = Math.floor(ray.u * 8) % 8 === 0 ? .82 : 1;
    ctx.fillStyle = 'rgb(' + base.map(value => Math.floor(value * shade * stripe)).join(',') + ')';
  }
  ctx.fillRect(x, top, 2, height);
  ctx.fillStyle = 'rgba(18,26,28,' + (.45 * shade) + ')';
  ctx.fillRect(x, top + height * .84, 2, height * .035);
  depth[x] = depth[x + 1] = distance;
}
// Project an open elevator frame onto its approach pad, with wall occlusion.
function drawFrame(elevator, color) {
  if (!elevator) return;
  const dx = elevator.x - p.x;
  const dy = elevator.y - p.y;
  const z = dx * Math.cos(p.heading) + dy * Math.sin(p.heading);
  if (z < .45) return;
  const lateral = -dx * Math.sin(p.heading) + dy * Math.cos(p.heading);
  const center = W / 2 + proj * lateral / z;
  const width = Math.min(W * .75, proj * 1.35 / z);
  const height = Math.min(H * .7, proj * .9 / z);
  const bottom = horizon + Math.min(H * .35, proj * .5 / z);
  const top = bottom - height;
  const left = center - width / 2;
  const thickness = Math.max(3, width * .08);
  const picture = images.get(elevator.artworkRef);
  ctx.fillStyle = color;
  for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + width); x++) {
    if (depth[x] < z) continue;
    if (picture) {
      const u = Math.min(picture.naturalWidth - 1, Math.floor((x - left) * picture.naturalWidth / width));
      if (u >= 0) ctx.drawImage(picture, u, 0, 1, picture.naturalHeight, x, top, 1, height);
      continue;
    }
    const edge = x < left + thickness || x > left + width - thickness;
    ctx.fillRect(x, top, 1, edge ? height : thickness);
  }
}
for (const elevator of elevators) drawFrame(elevator, '#c5abff');
for (const door of scene.doors ?? []) drawFrame(door, '#cf9858');
// Billboard target with per-column wall occlusion.
const sprites = (scene.sprites ?? (p.carrying ? [] : [{ ...VICTIM, asset }])).slice();
const forwardDepth = sprite => (sprite.x - p.x) * Math.cos(p.heading) + (sprite.y - p.y) * Math.sin(p.heading);
sprites.sort((first, second) => forwardDepth(second) - forwardDepth(first));
function drawCustomTarget(sprite, picture) {
  const z = forwardDepth(sprite);
  if (z <= .05) return;
  const dx = sprite.x - p.x, dy = sprite.y - p.y;
  const lateral = -dx * Math.sin(p.heading) + dy * Math.cos(p.heading);
  const size = proj * (sprite.scale ?? .62) / z;
  const ratio = picture.naturalWidth / picture.naturalHeight;
  const width = size * Math.min(1, ratio);
  const height = size * Math.min(1, 1 / ratio);
  const left = W / 2 + proj * lateral / z - width / 2;
  const bottom = horizon + proj * .5 / z;
  const sourceWidth = picture.naturalWidth / width;
  for (let x = Math.max(0, Math.ceil(left)); x < Math.min(W, left + width); x++) {
    if (depth[x] < z) continue;
    const sourceX = (x - left) * sourceWidth;
    ctx.drawImage(picture, sourceX, 0, Math.min(sourceWidth, picture.naturalWidth - sourceX),
      picture.naturalHeight, x, bottom - height, 1, height);
  }
}
for (const sprite of sprites) {
const picture = scene.artworkImages?.get(sprite.artworkRef ?? sprite.asset?.artworkId);
if (picture) {
  drawCustomTarget(sprite, picture);
  continue;
}
if (!sprite.asset) continue;
const [bodyColor, faceColor, trimColor] = sprite.asset.colors;
let dx=sprite.x-p.x,dy=sprite.y-p.y,z=dx*Math.cos(p.heading)+dy*Math.sin(p.heading),l=-dx*Math.sin(p.heading)+dy*Math.cos(p.heading);if(z>.05){let cx=W/2+proj*l/z,sz=proj*.46/z,cy=horizon+proj*.25/z;for(let x=Math.max(0,Math.floor(cx-sz/2));x<Math.min(W,cx+sz/2);x++){if(depth[x]<z)continue;let u=(x-cx)/(sz/2);if(Math.abs(u)<.85){ctx.fillStyle=bodyColor;ctx.fillRect(x,cy-sz*.28,1,sz*.65)}if(Math.abs(u)<.55){let h=Math.sqrt(1-(u/.55)**2)*sz*.23;ctx.fillStyle=faceColor;ctx.fillRect(x,cy-sz*.44-h,1,h*2)}if(Math.abs(u)<.2){ctx.fillStyle=trimColor;ctx.fillRect(x,cy-sz*.05,1,sz*.15)}}}}
// Robot nose, gripper and crosshair.
const robotPicture = images.get(scene.robotArtRef);
if (robotPicture) ctx.drawImage(robotPicture, W * .23, H * .63, W * .54, H * .37);
else {
ctx.fillStyle='#b69b42';ctx.beginPath();ctx.moveTo(W*.29,H);ctx.lineTo(W*.37,H*.9);ctx.lineTo(W*.63,H*.9);ctx.lineTo(W*.71,H);ctx.fill();ctx.strokeStyle='#a8b9bd';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(W*.36,H*.96);ctx.lineTo(W*.29,H*.84);ctx.lineTo(W*.32,H*.8);ctx.moveTo(W*.64,H*.96);ctx.lineTo(W*.71,H*.84);ctx.lineTo(W*.68,H*.8);ctx.stroke();}
if(p.carrying&&!scene.artworkImages?.has(asset.artworkId)){ctx.fillStyle=bodyColor;ctx.fillRect(W*.44,H*.82,W*.12,H*.12);ctx.fillStyle=faceColor;ctx.beginPath();ctx.arc(W*.5,H*.82,18,0,Math.PI*2);ctx.fill()}const carriedPicture = p.carrying && scene.artworkImages?.get(asset.artworkId);
if (carriedPicture) ctx.drawImage(carriedPicture, W * .44, H * .82, W * .12, H * .12);
ctx.strokeStyle=observation.recoveryAvailable?'#86ffbe':'#d2e0de88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(W/2-10,horizon);ctx.lineTo(W/2+10,horizon);ctx.moveTo(W/2,horizon-10);ctx.lineTo(W/2,horizon+10);ctx.stroke();
if (!mc.hidden) drawMinimap(world, elevators, p);
function clockText(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
const timer = $('timer');
timer.hidden = observation.timerMode === 'hidden';
timer.textContent = observation.timerMode === 'countdown'
  ? 'TIME LEFT ' + clockText(Math.ceil(observation.remainingSeconds))
  : 'TIME ' + clockText(Math.floor(p.elapsed));
const robotInfo = $('active-robot');
robotInfo.hidden = !observation.robotTitle;
robotInfo.textContent = observation.robotTitle ?
  observation.robotTitle + (observation.missLimit ? ' · Misses ' + observation.missedRecoveries + '/' + observation.missLimit : '') : '';
$('cargo').textContent=observation.floorLabel ? observation.floorLabel + (observation.total ? ' · Cargo ' + Number(p.carrying) + '/1 · Delivered ' + observation.delivered + '/' + observation.total : '') : 'VICTIM '+(p.carrying?'1':'0')+'/1';
renderMissionFeedback(observation);
const lift = $('lift');
const liftReady = Boolean(observation.liftAvailable);
const liftTravel = Boolean(observation.inTransit);
$('hint').setAttribute('data-ready', String(liftReady));
lift.textContent = liftTravel ? 'Elevator in transit' :
  liftReady ? 'Ride to ' + observation.liftDestination + ' / F' : 'Elevator / F';
lift.setAttribute('data-ready', String(liftReady));
lift.setAttribute('data-travel', String(liftTravel));
lift.disabled = liftTravel;
const doorOverlay = $('lift-doors');
doorOverlay.hidden = !observation.inTransit;
if (observation.inTransit) {
  const offset = (1 - observation.doorClosure) * 100;
  doorOverlay.children[0].style.transform = 'translateX(' + -offset + '%)';
  doorOverlay.children[1].style.transform = 'translateX(' + offset + '%)';
}
$('grab').style.background=observation.recoveryAvailable?'#246349':'';
if (['complete', 'failed'].includes(p.phase) && $('overlay').hidden) {
  const failed = p.phase === 'failed';
  $('headline').textContent = failed ? 'Mission failed' : 'Mission successful!';
  $('intro').textContent = failed ? notices[p.notice]
    : (observation.floorLabel ? 'Objective completed in ' : 'Victim rescued in ') +
      clockText(Math.floor(p.elapsed)) + '. Try again and improve your time.';
  $('start').textContent = failed ? 'Try again' : 'Play again';
  $('overlay').hidden = false;
  $('start').focus();
}
}
