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
  'one-delivered': 'Target delivered. Take the elevator back for the remaining target.',
  'no-gripper': 'This robot has no gripper and cannot pick up a target.',
  'time-expired': 'Time ran out.',
  'miss-limit': 'The missed recovery limit was reached.',
  'all-delivered': 'Mission complete! Objective achieved.'
};
function render(scene, p, observation){const { world, definition, asset } = scene;
const elevators = scene.elevators ?? [];
const { tiles: LEVEL, home: HOME, target: VICTIM } = world;
const [bodyColor, faceColor, trimColor] = asset.colors;
const  horizon=H*.48,proj=W/(2*Math.tan(FOV/2));let g=ctx.createLinearGradient(0,0,0,horizon);g.addColorStop(0,'#19262b');g.addColorStop(1,'#465359');ctx.fillStyle=g;ctx.fillRect(0,0,W,horizon);g=ctx.createLinearGradient(0,horizon,0,H);g.addColorStop(0,'#41494a');g.addColorStop(1,'#222a2b');ctx.fillStyle=g;ctx.fillRect(0,horizon,W,H-horizon);
// Floor projection: checker tiles and green deployment zone.
for(let sy=Math.ceil(horizon)+2;sy<H;sy+=3){let dist=.5*proj/(sy-horizon);for(let sx=0;sx<W;sx+=4){let lateral=(sx-W/2)/proj*dist,wx=p.x+Math.cos(p.heading)*dist-Math.sin(p.heading)*lateral,wy=p.y+Math.sin(p.heading)*dist+Math.cos(p.heading)*lateral;if(elevators.some(elevator => Math.hypot(wx-elevator.x,wy-elevator.y)<elevator.range)){ctx.fillStyle='#7359ac';ctx.fillRect(sx,sy,4,3)}else if(HOME && Math.hypot(wx-HOME.x,wy-HOME.y)<definition.deliveryRadius){ctx.fillStyle=((Math.floor(wx*5)+Math.floor(wy*5))%2===0)?'#327d58':'#28694b';ctx.fillRect(sx,sy,4,3)}else if((Math.floor(wx)+Math.floor(wy))%2===0){ctx.fillStyle='rgba(190,210,204,.035)';ctx.fillRect(sx,sy,4,3)}}}
for(let x=0;x<W;x+=2){let a=p.heading+Math.atan((x-W/2)/proj),r=castRay(world,p.x,p.y,a),d=Math.max(.04,r.d*Math.cos(a-p.heading)),h=proj/d,top=horizon-h*.5,shade=Math.max(.22,1/(1+d*.15))*(r.side?.75:1),stripe=(Math.floor(r.u*8)%8===0)?.82:1,base=world.obstacleTiles?.has(r.mx+':'+r.my)?[151,99,54]:(r.mx+r.my)%2===0?[119,132,130]:[145,150,138];ctx.fillStyle=`rgb(${base.map(v=>Math.floor(v*shade*stripe)).join(',')})`;ctx.fillRect(x,top,2,h);ctx.fillStyle=`rgba(18,26,28,${.45*shade})`;ctx.fillRect(x,top+h*.84,2,h*.035);depth[x]=depth[x+1]=d;}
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
  ctx.fillStyle = color;
  for (let x = Math.max(0, Math.floor(left)); x < Math.min(W, left + width); x++) {
    if (depth[x] < z) continue;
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
for (const sprite of sprites) {
const [bodyColor, faceColor, trimColor] = sprite.asset.colors;
let dx=sprite.x-p.x,dy=sprite.y-p.y,z=dx*Math.cos(p.heading)+dy*Math.sin(p.heading),l=-dx*Math.sin(p.heading)+dy*Math.cos(p.heading);if(z>.05){let cx=W/2+proj*l/z,sz=proj*.46/z,cy=horizon+proj*.25/z;for(let x=Math.max(0,Math.floor(cx-sz/2));x<Math.min(W,cx+sz/2);x++){if(depth[x]<z)continue;let u=(x-cx)/(sz/2);if(Math.abs(u)<.85){ctx.fillStyle=bodyColor;ctx.fillRect(x,cy-sz*.28,1,sz*.65)}if(Math.abs(u)<.55){let h=Math.sqrt(1-(u/.55)**2)*sz*.23;ctx.fillStyle=faceColor;ctx.fillRect(x,cy-sz*.44-h,1,h*2)}if(Math.abs(u)<.2){ctx.fillStyle=trimColor;ctx.fillRect(x,cy-sz*.05,1,sz*.15)}}}}
// Robot nose, gripper and crosshair.
ctx.fillStyle='#b69b42';ctx.beginPath();ctx.moveTo(W*.29,H);ctx.lineTo(W*.37,H*.9);ctx.lineTo(W*.63,H*.9);ctx.lineTo(W*.71,H);ctx.fill();ctx.strokeStyle='#a8b9bd';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(W*.36,H*.96);ctx.lineTo(W*.29,H*.84);ctx.lineTo(W*.32,H*.8);ctx.moveTo(W*.64,H*.96);ctx.lineTo(W*.71,H*.84);ctx.lineTo(W*.68,H*.8);ctx.stroke();if(p.carrying){ctx.fillStyle=bodyColor;ctx.fillRect(W*.44,H*.82,W*.12,H*.12);ctx.fillStyle=faceColor;ctx.beginPath();ctx.arc(W*.5,H*.82,18,0,Math.PI*2);ctx.fill()}ctx.strokeStyle=observation.recoveryAvailable?'#86ffbe':'#d2e0de88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(W/2-10,horizon);ctx.lineTo(W/2+10,horizon);ctx.moveTo(W/2,horizon-10);ctx.lineTo(W/2,horizon+10);ctx.stroke();
if(!mc.hidden){m.fillStyle='#111b1e';m.fillRect(0,0,160,160);const s=Math.min(150/LEVEL[0].length,138/LEVEL.length),ox=5,oy=11;LEVEL.forEach((row,y)=>[...row].forEach((v,x)=>{m.fillStyle=world.obstacleTiles?.has(x+':'+y)?'#a6693a':v==='1'?'#748380':'#26373a';m.fillRect(ox+x*s,oy+y*s,s-.6,s-.6)}));if(HOME){m.fillStyle='#62d197';m.fillRect(ox+(HOME.x-.65)*s,oy+(HOME.y-.65)*s,1.3*s,1.3*s);}
for(const elevator of elevators){m.fillStyle='#aa8af9';m.fillRect(ox+(elevator.x-.4)*s,oy+(elevator.y-.4)*s,.8*s,.8*s);}m.save();m.translate(ox+p.x*s,oy+p.y*s);m.rotate(p.heading);m.fillStyle='#f6d36b';m.beginPath();m.moveTo(7,0);m.lineTo(-5,-4);m.lineTo(-5,4);m.closePath();m.fill();m.restore()}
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
$('cargo').textContent=observation.floorLabel ? observation.floorLabel + (observation.total ? ' · Cargo ' + Number(p.carrying) + '/1 · Delivered ' + observation.delivered + '/' + observation.total : '') : 'VICTIM '+(p.carrying?'1':'0')+'/1';$('status').textContent=notices[p.notice];$('hint').textContent=p.carrying?'Return to the green deployment zone.':observation.recoveryAvailable?'Target in reach — press Recover / E':'Search for the rescue target.';if(observation.floorLabel){
  const hint = observation.inTransit ? 'Elevator in transit' :
    observation.liftAvailable ? 'On elevator pad · Press F to ride' :
    observation.recoveryAvailable ? (p.carrying ? 'Press E to deliver cargo.' : 'Press E to recover the target.') :
    p.carrying ? 'Carry the target to the green zone.' : !observation.total && observation.trackVisit ? 'Drive into the green mission zone.' :
    !observation.total && observation.trackTime ? 'Stay active until the objective time is reached.' :
    observation.hasElevators ? 'Drive through the purple frame onto the elevator pad.' : 'Find the rescue target.';
  $('hint').textContent = hint;
}
const lift = $('lift');
const liftReady = Boolean(observation.liftAvailable);
const liftTravel = Boolean(observation.inTransit);
$('hint').setAttribute('data-ready', String(liftReady));
if (liftReady && p.notice !== 'lift-arrived') {
  $('status').textContent = 'Elevator ready. Press F or tap Ride to ' + observation.liftDestination + '.';
}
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
}
}
