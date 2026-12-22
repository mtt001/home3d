// Where the indoor workout (avatar_exercise.js) can happen: a clear floor patch along the body for push-up and plank,
// plus room either side for jumping jacks. Plan coordinates in cm; yaw 0 faces -y and positive yaw turns right.
import { SPACE } from './avatar_exercise.js';
import * as Exercises from './avatar_exercise.js';
import * as RouteMotion from './fpv_route.js';

const forwardOf = (yaw) => ({ x: Math.sin(yaw), y: -Math.cos(yaw) });
const rightOf = (yaw) => ({ x: Math.cos(yaw), y: Math.sin(yaw) });

/** Check both edges of every row. A fixed stride used to miss the outer
 * ten centimetres at the front/right of the mat. Check corners first so a
 * rejected spot usually costs just one or two navigation queries. */
export function areaClear(free, x, y, yaw, space = SPACE, step = 10) {
  if (!(step > 0) || !Number.isFinite(step)) return false;
  const f = forwardOf(yaw), r = rightOf(yaw);
  const sample = (a, b) => free(x + f.x*a + r.x*b, y + f.y*a + r.y*b);
  const {behind, ahead, half} = space;
  if (!sample(0,0) || !sample(ahead,half) || !sample(ahead,-half) ||
      !sample(-behind,half) || !sample(-behind,-half)) return false;
  // Outstretched arms reach farther than the mat during a jumping jack.
  // Test the shoulder line, not a needlessly wide 2.2 m corridor.
  if (space === SPACE) {
    const {hipF, shoulderS, arm} = Exercises.DIMS;
    const width = shoulderS + arm;
    for (const side of [-1, 1]) {
      if (!sample(hipF+1, side*width)) return false;
      for (let b=half; b<width; b+=step) if (!sample(hipF+1, side*b)) return false;
    }
  }
  const rows = Math.max(1, Math.ceil((ahead + behind) / step));
  const cols = Math.max(1, Math.ceil(half / step));
  for (let i=0; i<=rows; i++) {
    const a = -behind + (ahead+behind) * i / rows;
    for (let j=-cols; j<=cols; j++) {
      if (!sample(a, half*j/cols)) return false;
    }
  }
  return true;
}

/** A stalled or hidden rig must never begin a push-up facing the old wall. */
export function alignWorkout(yaw, body, target, dt) {
  const turn = RouteMotion.turnTo?.(yaw, body, target, dt);
  if (!turn) return {yaw:target, bodyYaw:target, ready:true};
  const error = Math.atan2(Math.sin(target-turn.yaw), Math.cos(target-turn.yaw));
  return {...turn, ready:Math.abs(error) < .018 && turn.gap < .035};
}

/**
 * Open spots for a workout, nearest first: the current spot (facing as he is, then turned), then rings around it.
 * Returns up to `limit` { x, y, yaw, distance }; an empty list means no clear patch within `maxRadius`.
 */
export function workoutSpots(free, x, y, yaw, { maxRadius = 420, ring = 30, limit = 12, space = SPACE } = {}) {
  const out = [];
  if (!(ring > 0) || !Number.isFinite(maxRadius) || limit <= 0) return out;
  const turns = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
  for (const turn of turns) if (areaClear(free, x, y, yaw + turn, space)) { out.push({ x, y, yaw: yaw + turn, distance: 0 }); return out; }
  for (let radius = ring; radius <= maxRadius && out.length < limit; radius += ring) {
    const count = Math.max(8, Math.round(2 * Math.PI * radius / 40));
    for (let i = 0; i < count && out.length < limit; i++) {
      const angle = 2 * Math.PI * i / count, px = x + radius * Math.cos(angle), py = y + radius * Math.sin(angle);
      if (!free(px, py)) continue;
      // face along the longest clear run: try the four directions, keep the first that fits
      for (const turn of turns) if (areaClear(free, px, py, yaw + turn, space)) { out.push({ x: px, y: py, yaw: yaw + turn, distance: radius }); break; }
    }
  }
  return out;
}

// Keep the demonstrator and all contact points in frame without moving the
// actor or changing the user's orbit. All distances below are plan cm.
const limit01=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,k)=>a+(b-a)*k;
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
const ease=t=>t*t*(3-2*t);
const profile=new Set(['pushup','plank','hinge','calf','lunge','jog','heelRaise','hipFront','upperBack','heelDig','kneeBend']);
const frontal=new Set(['jacks','reach','sideReach','chest','shoulder','triceps','adductor','kneeTouch']);
const offset=(a,r)=>({dx:Math.sin(a)*r,dz:Math.cos(a)*r});

function framing(point,yaw,clip,dislike) {
  // Pick a side once for the whole set. Check the open side of the mat
  // at standing and plank depths, rather than spinning as limbs move.
  const forward=forwardOf(yaw);
  function score(side) {
    let total=0;
    for (const [depth,angle] of [[8,.7],[8,1.2],[8,1.65],[8,2.10],[13,2.64],[45,1.58],[77,1.66]]) {
      const p={x:point.x+forward.x*depth,y:point.y+forward.y*depth};
      const {dx,dz}=offset(side*angle-yaw,212);
      total+=clip(p,dx,dz);
    }
    return total-(dislike?.(side)||0);
  }
  return score(1)>=score(-1)?1:-1;
}

export function createFormView() {
  let mode='auto', side=0, blend=0, angle=0, turning=0, flat=0, ahead=0;
  let arc=0, split=0, high=0;
  function reset(){
    side=blend=flat=ahead=split=high=0;
  }
  function setMode(value) {
    if (['auto','side','front','follow'].includes(value)) mode=value;
  }
  function frame(normal, {state,dt,point,yaw,orbit,clip,dislike,aspect=4/3,still=false}) {
    const active=!!state?.active && mode!=='follow';
    if (!active && !blend) return normal;
    const elapsed=Math.max(0,Math.min(.1,dt));
    const pose=state?.pose, f=forwardOf(yaw);
    const original=Math.atan2(normal.dx,normal.dz);
    if (!side && active) {
      side=framing(point,yaw,clip,dislike);
      arc=shortest(side*2.08-yaw-orbit.yaw-original);
      angle=turning=side*2.08;
    }
    const rise=still?1:1-Math.exp(-elapsed*4);
    if (active) {
      // Use the hands' support, not the rep phase, so breathing and
      // repeated bends of the knees never pump the lens up and down.
      const floor=pose.hands.some(h=>h.floor>0) ? limit01((pose.pf+11)/82) : 0;
      flat=mix(flat,floor,rise);
      // The long split stance advances one shoe 70 cm. Reserve space for
      // its toe above the action bar, even on short landscape viewports.
      // Keep the lens steady through the hold, breath and change of side.
      // See the shoulder travel from near eye level. Never follow the
      // individual roll up and down or override the free follow camera.
      high=mix(high, state.move==='shoulderRoll' ? 1 : 0, still ? 1 : 1-Math.exp(-elapsed*2.7));
      const longStep=state.move==='hipFront';
      const room=longStep ? (mode==='front' ? 61 : 37) : state.move==='lunge' ? 29 : state.move==='heelDig' ? 20 : 8;
      const depth=mix(room,79,floor);
      split=mix(split,longStep&&mode==='front'?1:0,rise);
      ahead=mix(ahead,depth,rise);
      const profileAngle=profile.has(state.move)?1.69:frontal.has(state.move)?2.70:2.10;
      const want=mode==='side'?Math.PI/2:mode==='front'?Math.PI:mix(profileAngle,1.59,floor);
      // Eased twice: a new move never starts the lens at full speed.
      const sweep=still?1:1-Math.exp(-elapsed*3.5);
      turning=mix(turning,side*want,sweep);
      angle=mix(angle,turning,sweep);
    }
    blend=still?Number(active):limit01(blend+elapsed*(active?1/1.55:-1/1.55));
    if (!blend) {reset();return normal;}
    const weight=ease(blend);
    // Orbit along the arc. Linearly interpolating camera positions can
    // fly the lens straight through the head when the two views oppose.
    const bearing=angle-yaw-orbit.yaw;
    // Retain the direction across the ±π boundary during a transition.
    // At full weight, pick the shortest path for the next return.
    const difference=bearing-original;
    if (blend===1) arc=shortest(difference);
    else arc+=shortest(difference-arc);
    const a=original+arc*weight;
    const tx=mix(normal.targetX,f.x*ahead,weight);
    const tz=mix(normal.targetZ,f.y*ahead,weight);
    const targetY=mix(normal.targetY,mix(91-9*split,34,flat),weight);
    const radius=Math.max(mix(208,174,flat),mix(123,187,flat)/Math.max(.38,aspect))/orbit.scale;
    const pitch=Math.max(.055,Math.min(1.1,mix(.17+.16*high,.35,flat)+orbit.pitch));
    const r=mix(Math.hypot(normal.dx-normal.targetX,normal.dz-normal.targetZ),radius*Math.cos(pitch),weight);
    const ray=offset(a,r), origin={x:point.x+tx,y:point.y+tz};
    const direct=clip(origin,ray.dx,ray.dz);
    const margin=clip(origin,ray.dx,ray.dz,true);
    const fraction=mix(direct,margin,ease(limit01(weight*6)));
    const dx=tx+ray.dx*fraction, dz=tz+ray.dz*fraction;
    // In a tight corner gain a little height rather than cutting the
    // owner's shoes out of the view or sending the camera through plaster.
    const lift=Math.min(105,(1-fraction)*radius*.85);
    const y=mix(normal.y,Math.min(246,targetY+radius*Math.sin(pitch)+lift),weight);
    return {dx,dz,y,targetX:tx,targetY,targetZ:tz};
  }
  return {frame,reset,setMode,get mode(){return mode;}};
}
