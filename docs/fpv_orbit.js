const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const MIN_SCALE = 0.5;
const MAX_SCALE = 2.4;
const MAX_PITCH = .73;

// rate: scene cm under one screen pixel at the thing looked at, so a pan keeps it under the fingers.
export function createOrbit({canvas, enabled = () => true, onTap, rate}) {
  // panX / panY: two-finger pan in cm (camera-right, world-up), owner 12/21.
  // scale is his hand on the camera now. kept is the zoom remembered from earlier visits: only the plain
  // follow view uses it, or one old pinch would switch every directed view off for good.
  const state = {yaw: 0, pitch: 0, scale: 1, panX: 0, panY: 0, kept: 1};
  const pointers = new Map();
  let drag = null;
  let pinchDistance = 0;
  const active = () => Boolean(enabled());
  const capture = event => {
    try { canvas.setPointerCapture?.(event.pointerId); } catch {}
  };
  const distance = () => {
    const points = [...pointers.values()];
    return points.length < 2 ? 0 : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };
  const down = event => {
    // Right button, or Shift with the left, pans like the overview's OrbitControls (owner 12/21).
    const panDrag = event.button === 2 || (event.button === 0 && event.shiftKey && event.pointerType !== 'touch');
    if (!active() || (event.button > 0 && !panDrag)) return;
    event.preventDefault?.();
    event.stopPropagation?.();
    // A primary pointer means no other finger is down: forget lifts the browser never sent.
    if (event.isPrimary) { pointers.clear(); drag = null; }
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    capture(event);
    if (pointers.size === 1) drag = {id:event.pointerId, x:event.clientX, y:event.clientY, pan:panDrag};
    else { drag = null; pinchDistance = distance(); }
  };
  const move = event => {
    if (!active() || !pointers.has(event.pointerId)) return;
    const prev = pointers.get(event.pointerId);
    pointers.set(event.pointerId, {x:event.clientX, y:event.clientY});
    if (pointers.size >= 2) {
      const next = distance();
      if (pinchDistance > 0 && next > 0) orbit.zoom(next / pinchDistance);
      pinchDistance = next;
      // Two fingers also pan by their midpoint. The indoor gesture layer ignores touches
      // while the HUD sleeps (as during a workout), so the orbit handles it here (owner 12/21).
      orbit.pan((event.clientX - prev.x) / pointers.size, (event.clientY - prev.y) / pointers.size);
    } else if (drag?.id === event.pointerId) {
      if (!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<8) return;
      drag.moved=true;
      if (drag.pan) { orbit.pan(event.clientX - prev.x, event.clientY - prev.y); return; }
      state.yaw = (state.yaw + (event.clientX - prev.x) * 0.01) % (2 * Math.PI);
      state.pitch = clamp(state.pitch + (event.clientY - prev.y) * 0.01, -.36, MAX_PITCH);
    }
  };
  const up = event => {
    if (!pointers.has(event.pointerId)) return;
    const tap = active() && event.type==='pointerup' && drag?.id===event.pointerId && !drag.moved && !drag.pan &&
      Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<8;
    pointers.delete(event.pointerId); drag = null; pinchDistance = distance();
    if (tap) onTap?.(event.clientX,event.clientY);
  };
  const wheel = event => { if (active()) { orbit.zoom(Math.exp(-event.deltaY * 0.001)); event.preventDefault?.(); } };
  canvas.addEventListener('pointerdown', down, true); canvas.addEventListener('pointermove', move, true);
  canvas.addEventListener('pointerup', up, true); canvas.addEventListener('pointercancel', up, true);
  canvas.addEventListener('lostpointercapture', up, true);
  canvas.addEventListener('wheel', wheel, {capture:true, passive:false});
  canvas.addEventListener('contextmenu', event => { if (active()) event.preventDefault?.(); }, true);
  const letGo = () => { pointers.clear(); drag=null; pinchDistance=0; state.yaw = 0; state.pitch = 0; state.scale = 1; state.panX = 0; state.panY = 0; };
  const orbit = {state, letGo, reset() { letGo(); state.kept = 1; },
    /** The remembered zoom, 1 for none. */
    keep(value) { state.kept = Number.isFinite(value) && value > 0 ? clamp(value, MIN_SCALE, MAX_SCALE) : 1; },
    get total() { return clamp(state.kept * state.scale, MIN_SCALE, MAX_SCALE); },
    pan(dx, dy) { const cm = rate?.(), k = cm > 0 && cm < Infinity ? clamp(cm, .1, 2) : 0.9 / orbit.total; state.panX = clamp(state.panX - dx * k, -300, 300); state.panY = clamp(state.panY + dy * k, -80, 220); }, zoom(factor) { if (Number.isFinite(factor) && factor > 0) state.scale = clamp(state.scale * factor, MIN_SCALE, MAX_SCALE); }};
  return orbit;
}

// Plan centimetres. Trim the boom at the near face, including a near-plane allowance.
// Work in each wall's tangent/normal basis so diagonal segments work too.
export function wallFraction(walls, point, dx, dz, softenEnds = false) {
  let limit = 1;
  for (const wall of walls) {
    const x = wall.x1-wall.x0, z = wall.y1-wall.y0, len = Math.hypot(x,z);
    if (!len) continue;
    const u = x/len, v = z/len, a = point.x-wall.x0, b = point.y-wall.y0;
    const distance = b*u-a*v, velocity = dz*u-dx*v;
    if (distance*velocity >= 0) continue;
    const pad = (wall.t || 12)/2 + 9;
    const t = Math.max(0, (Math.abs(distance)-pad)/Math.abs(velocity));
    if (t >= limit) continue;
    const along = (a+dx*t)*u+(b+dz*t)*v;
    if (along >= -5 && along <= len+5) limit=t;
    else if (softenEnds && t>0) {
      // A soft extension of each jamb. The distance grows continuously
      // outside the solid wall so an orbit can pass an opening smoothly.
      const over=Math.max(-along-5,along-len-5);
      limit=Math.min(limit,t+over/Math.max(70,Math.abs(velocity)));
    }
  }
  return limit;
}

/** A fixed shot the viewer turns, tilts and zooms from where it stands: the lens goes round its own aim
 * by the same orbit as the follow camera, instead of cutting back to him first. */
export function orbitShot({eye,aim},{yaw=0,pitch=0,scale=1},clip=()=>1){
  const x=eye.x-aim.x,y=eye.y-aim.y,z=eye.z-aim.z,radius=Math.hypot(x,y,z)||1;
  const angle=Math.atan2(x,z)-yaw,tilt=clamp(Math.asin(y/radius)+pitch,.04,1.13),far=radius/clamp(scale,.5,2.4);
  const flat=far*Math.cos(tilt),dx=Math.sin(angle)*flat,dz=Math.cos(angle)*flat,free=clip(aim,dx,dz);
  return {aim,eye:{x:aim.x+dx*free,y:aim.y+far*Math.sin(tilt),z:aim.z+dz*free}};
}
/** The steepest the follow camera looks down of its own accord: tan 36°. */
export const LEVEL = Math.tan(36*Math.PI/180);
export function followPose({point,yaw,seated,safePoint,seatOffset=0,orbit,walls,smartCamera=true}) {
  const tv = seated && !safePoint;
  // Beside the viewer, not through the lift lobby behind the sofa.
  const base = safePoint ? Math.atan2(safePoint.x-point.x, safePoint.y-point.y)
    : -yaw - (tv ? 1.29 : 0);
  const angle = base - orbit.yaw;
  const elevation = clamp((seated ? .40 : .32)+orbit.pitch, .04, 1.13);
  const radius = (tv ? 213 : seated ? 180 : smartCamera ? 328 : 265)/clamp((orbit.kept??1)*orbit.scale,.5,2.4);
  const dx = radius*Math.cos(elevation)*Math.sin(angle);
  const dz = radius*Math.cos(elevation)*Math.cos(angle);
  const fraction = wallFraction(walls,point,dx,dz);
  const height = seated ? 105+seatOffset : smartCamera ? 99 : 134;
  let y = Math.min(252,height+radius*Math.sin(elevation));
  const ahead = tv ? Math.min(100,radius*.5)*(.35+.65*fraction) : 0;
  // On his feet, a boom a wall has shortened comes down with it: kept at its height it looked
  // straight onto the top of his head (owner 12/24). A tilt the viewer chose is theirs.
  const level = smartCamera && !seated && !orbit.pitch;
  if (level) y = Math.min(y, height-9+Math.hypot(dx,dz)*fraction*LEVEL);
  // The room he wants in the picture; less when the viewer has drawn the camera in.
  const room = level ? Math.min(195,radius*Math.cos(elevation)*.7) : 0;
  return {dx:dx*fraction,dz:dz*fraction,y,level,room,
    targetX:Math.sin(yaw)*ahead,targetY:height-9,targetZ:-Math.cos(yaw)*ahead};
}

export function orbitButtons(host, orbit, enabled) {
  const bar=document.createElement('div');
  bar.className='fpv-orbit';
  bar.innerHTML=`<style>
    .fpv-orbit{position:absolute;right:max(16px,env(safe-area-inset-right));top:43%;transform:translateY(-50%);z-index:72;display:grid;gap:8px}
    .fpv-orbit[hidden]{display:none}
    .fpv-orbit button{width:48px;height:48px;padding:0;border-radius:50%;color:white;background:#392b21cc;border:1px solid #ffdaafaa;font:500 28px/1 system-ui;touch-action:manipulation}
    .fpv-orbit button:active{background:#ac592d}
    @media(max-height:500px){.fpv-orbit{display:flex;right:22%;top:19%}.fpv-orbit button{width:44px;height:44px}}
  </style>`;
  bar.hidden=true;
  for(const [icon,label,run] of [['+','拉近',()=>orbit.zoom(1.2)],['−','拉遠',()=>orbit.zoom(1/1.2)],['⟲','自動視角',orbit.reset]]){
    const b=document.createElement('button');
    b.type='button'; b.textContent=icon; b.title=label; b.setAttribute('aria-label',label);
    let lastTouch=-Infinity;
    b.onpointerup=e=>{if(enabled()&&e.pointerType==='touch'){lastTouch=performance.now();e.preventDefault();run();}};
    b.onclick=e=>{if(enabled()&&performance.now()-lastTouch>600)run();};
    bar.append(b);
  }
  window.addEventListener('keydown',e=>{
    if (!enabled() || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select')) return;
    if (['+','=','-','−'].includes(e.key)) {
      e.preventDefault();
      orbit.zoom(e.key==='+' || e.key==='=' ? 1.2 : 1/1.2);
    }
  });
  host.append(bar);
  return bar;
}

// FPV tap picking must pass through the same meshes as the camera.
import {createSightline as createOcclusion} from './camera_occlusion.js';
export function createSightline(T,camera,visible) {
  const faded=new Map();
  const {update,restore,obstructed}=createOcclusion(T,camera,visible,faded);
  return {update,restore,obstructed,has:object=>faded.has(object)};
}

// A short partition can be classified as an outside wall. Track how long
// the same camera has been pushed away from its already clipped target.
const heldEyes=new WeakMap();
// The boom is eased before the last shot blend. A delayed eye can still end up
// inside a jamb. Resolve against the wall capsule in plan cm, on the incoming
// side, without pinning the camera at the previous shot.
export function clearFollowEye(eye,aim,prev,look,walls,cx=0,cy=0,dt=1/30){
  const gap=eye.distanceTo(prev),stuck=heldEyes.get(prev);
  // A moving aim is an ordinary doorway crossing, not a stalled return.
  const held=stuck?.time||0;
  const goalX=eye.x+cx,goalZ=eye.z+cy;
  let blocked=false;
  const step=Math.min(24.9,870*Math.max(0,dt));
  const limit=()=>{
    const d=eye.distanceTo(prev);
    if(d>step)eye.lerp(prev,1-step/d);
  };
  limit();
  for(let pass=0;pass<3;pass++){
    let moved=false;
    for(const w of walls){
      if(w.type==='tvwall')continue;
      const dx=w.x1-w.x0,dz=w.y1-w.y0;
      const x=eye.x+cx-w.x0,z=eye.z+cy-w.y0;
      const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)));
      const u=x-t*dx,v=z-t*dz,r=(w.t||12)/2+4;
      if(u*u+v*v>=r*r||eye.y>(w.h||250))continue;
      // Once held, cross at the usual speed only if the requested end
      // point clears this capsule. Never settle inside the obstruction.
      if(held>=.4&&Math.hypot(aim.x-stuck.x,aim.z-stuck.z)<30*dt){
        const end=Math.max(0,Math.min(1,((goalX-w.x0)*dx+(goalZ-w.y0)*dz)/(dx*dx+dz*dz||1)));
        if(Math.hypot(goalX-w.x0-end*dx,goalZ-w.y0-end*dz)>=r){
          blocked=true;
          continue;
        }
      }
      blocked=true;
      const a=prev.x+cx-w.x0-t*dx,b=prev.z+cy-w.y0-t*dz;
      const same=a*u+b*v>0,nx=same?u:a,nz=same?v:b,len=Math.hypot(nx,nz)||1;
      eye.x+=nx*r/len-u;eye.z+=nz*r/len-v;
      moved=true;
    }
    if(!moved)break;
    limit();
  }
  if(blocked&&gap>1)heldEyes.set(prev,{time:held+dt,x:aim.x,z:aim.z});
  else heldEyes.delete(prev);
  const dir=aim.clone().sub(eye),old=look.clone().sub(prev);
  const angle=old.angleTo(dir),cap=11.9*Math.PI/180*Math.min(1,30*Math.max(0,dt));
  if(angle>cap&&old.lengthSq()>0){
    const axis=old.clone().cross(dir);
    if(axis.lengthSq()<1e-10)axis.set(0,1,0);
    aim.copy(old.applyAxisAngle(axis.normalize(),cap).setLength(dir.length())).add(eye);
  }
}

// A moving leaf or a jamb can cross the face between the normal 100 ms
// occlusion samples. Refresh rays at a door without snapping opacity.
export function crossingDoor(eye,feet,doors,cx=0,cy=0){
  const dx=eye.x-feet.x,dz=eye.z-feet.z;
  for(const door of doors){
    const x=(door.x0+door.x1)/2-cx-feet.x,z=(door.y0+door.y1)/2-cy-feet.z;
    const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(dx*dx+dz*dz||1)));
    if(Math.hypot(x-dx*t,z-dz*t)<Math.hypot(door.x1-door.x0,door.y1-door.y0)+16)return true;
  }
  return false;
}
