// Where the indoor workout (avatar_exercise.js) can happen: a clear floor patch along the body for push-up and plank,
// plus room either side for jumping jacks. Plan coordinates in cm; yaw 0 faces -y and positive yaw turns right.
import { SPACE } from './avatar_exercise.js';
import * as Exercises from './avatar_exercise.js';
import * as RouteMotion from './fpv_route.js';
import * as ViewChoice from './fpv_workout_view.js';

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
export function workoutSpots(free, x, y, yaw, { maxRadius = 420, ring = 30, limit = 12, space = SPACE,
  fits = (px, py, a) => areaClear(free, px, py, a, space), headings } = {}) {
  const out = [];
  if (!(ring > 0) || !Number.isFinite(maxRadius) || limit <= 0) return out;
  const turns = headings ?? [0, Math.PI / 2, -Math.PI / 2, Math.PI].map(turn => yaw + turn);
  for (const a of turns) if (fits(x, y, a)) { out.push({ x, y, yaw: a, distance: 0 }); return out; }
  for (let radius = ring; radius <= maxRadius && out.length < limit; radius += ring) {
    const count = Math.max(8, Math.round(2 * Math.PI * radius / 40));
    for (let i = 0; i < count && out.length < limit; i++) {
      const angle = 2 * Math.PI * i / count, px = x + radius * Math.cos(angle), py = y + radius * Math.sin(angle);
      if (!free(px, py)) continue;
      // face along the longest clear run: try the four directions, keep the first that fits
      for (const a of turns) if (fits(px, py, a)) { out.push({ x: px, y: py, yaw: a, distance: radius }); break; }
    }
  }
  return out;
}

// ---- The patch measured with what the moves really reach (owner 12/24: hands went into the mattress). ----
const SETS = () => [Exercises.FITNESS, Exercises.WARMUP, Exercises.STRETCH, Exercises.MOBILITY,
  Exercises.BADUANJIN, Exercises.DYNAMIC, Exercises.TAICHI, Exercises.YOGA];
const clouds = new Map(), sampled = new Map(), spaces = new WeakMap();
// Where the hips, head, hands and feet go over the floor through one whole move: [ahead, to his left] cm.
// Looked at often: a dozen looks at twelve jumping jacks all land with the arms overhead.
function over(move) {
  let points = sampled.get(move.id);
  if (points) return points;
  points = [];
  const length = Exercises.moveLength(move), span = Number.isFinite(length) ? length : 2;
  const looks = Math.max(96, Math.min(480, Math.ceil(span*10)));
  const pose = Exercises.makePose();
  for (let i = 0; i <= looks; i++) {
    const p = Exercises.movePose(pose, move, span*i/looks);
    points.push([p.pf, 0], [p.pf + 92*Math.sin(p.trunk), 0]);
    for (const h of p.hands) points.push([h.f, h.s]);
    for (const foot of p.feet) points.push([foot.f + 17, foot.s], [foot.f - 7, foot.s]);
  }
  sampled.set(move.id, points);
  return points;
}
// The limb between the body and its end counts too.
function reach(cells, move) {
  for (const [f, s] of over(move)) for (const k of [1/3, 2/3, 1])
    cells.set(Math.round(f*k/4) + ',' + Math.round(s*k/4), [f*k, s*k]);
}
const farFirst = cells => [...cells.values()].sort((a, b) => Math.hypot(b[0], b[1]) - Math.hypot(a[0], a[1]));
/** Where the body, hands and feet of `moves` are over the floor, on a 4 cm grid. */
function reachCloud(key, moves) {
  if (clouds.has(key)) return clouds.get(key);
  const cells = new Map();
  for (const move of moves()) reach(cells, move);
  const cloud = farFirst(cells);
  clouds.set(key, cloud);
  return cloud;
}
/**
 * Sampling every move takes up to a second, which froze the first 健身: do it beforehand, a move at a
 * time, whenever `later` finds the page idle.
 */
export function warmReach(later) {
  const all = new Map(), home = new Map(), queue = SETS().flat(), daily = new Set(Exercises.FITNESS);
  const step = deadline => {
    do {
      const move = queue.shift();
      if (!move) {
        if (!clouds.has('all')) clouds.set('all', farFirst(all));
        if (!clouds.has('home')) clouds.set('home', farFirst(home));
        return;
      }
      reach(all, move);
      if (daily.has(move)) reach(home, move);
    } while (deadline?.timeRemaining?.() > 20);
    later(step);
  };
  later(step);
}
if (globalThis.document) setTimeout(() => warmReach(step =>
  globalThis.requestIdleCallback ? requestIdleCallback(step, {timeout: 500}) : setTimeout(step, 60)), 4000);
/** The patch a set of moves covers, for the dogs to stay out of: fingers and toes end a little beyond the joints. */
export function reachSpace(moves) {
  let space = spaces.get(moves);
  if (space) return space;
  let ahead = 0, behind = 0, half = 0;
  for (const move of moves) for (const [f, s] of over(move)) {
    ahead = Math.max(ahead, f); behind = Math.max(behind, -f); half = Math.max(half, Math.abs(s));
  }
  spaces.set(moves, space = {ahead: Math.ceil(ahead) + 8, behind: Math.ceil(behind) + 8, half: Math.ceil(half) + 8});
  return space;
}
// Too low to stop a walk (under 24 cm), yet no place for a palm or a knee.
const LOW = new Set(['futon', 'petbed', 'shoes']);
function onLow(furniture, x, y) {
  return furniture.some(f => {
    if (!LOW.has(f.category) || f.hidden === true || f.visible === false) return false;
    const c = Math.cos(f.angle || 0), s = Math.sin(f.angle || 0), dx = x - f.x, dy = y - f.y;
    return Math.abs(dx*c + dy*s) < f.w/2 + 4 && Math.abs(-dx*s + dy*c) < f.d/2 + 4;
  });
}
/** Plan segments the workout camera cannot look through: walls, windows, the TV wall and every sliding door. */
export function viewBarriers(M) {
  return [...(M.walls ?? []), ...(M.openings ?? []).filter(o => ['window', 'pier', 'tvwall', 'cabinet', 'slide'].includes(o.type))];
}
function crosses(ax, ay, bx, by, w) {
  const d = (w.x1 - w.x0)*(by - ay) - (w.y1 - w.y0)*(bx - ax);
  if (!d) return false;
  const t = ((w.x0 - ax)*(by - ay) - (w.y0 - ay)*(bx - ax))/d, u = ((w.x0 - ax)*(w.y1 - w.y0) - (w.y0 - ay)*(w.x1 - w.x0))/-d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
}
// From the side round to nearly the front, on one side of him, at the distance the demonstration is filmed from.
function seen(barriers, x, y, yaw) {
  const f = forwardOf(yaw), r = rightOf(yaw), fx = x + f.x*40, fy = y + f.y*40;
  return [1, -1].some(side => [95, 100, 135, 155, 160].every(degrees => {
    const a = degrees*Math.PI/180, ex = fx - f.x*180*Math.cos(a) + r.x*side*180*Math.sin(a), ey = fy - f.y*180*Math.cos(a) + r.y*side*180*Math.sin(a);
    return barriers.every(w => !crosses(ex, ey, fx, fy, w) && !crosses(ex, ey, x, y, w));
  }));
}
/**
 * Open spots for exercising from (x, y): first where every set fits and he can be seen, else where the home routine does.
 * Each spot carries `fits(x, y)`, to check it again on arrival.
 */
export function exerciseSpots(M, free, furniture, x, y, yaw) {
  const barriers = viewBarriers(M), known = new Map();
  // Thousands of patches overlap: ask once per corner of a 4 cm grid; a point counts when its four corners are clear.
  const corner = (i, j) => {
    const key = i*4096 + j;
    let got = known.get(key);
    if (got === undefined) known.set(key, got = free(i*4, j*4) && !onLow(furniture, i*4, j*4));
    return got;
  };
  const floor = (px, py) => {
    const i = Math.floor(px/4), j = Math.floor(py/4);
    return corner(i, j) && corner(i + 1, j) && corner(i, j + 1) && corner(i + 1, j + 1);
  };
  const headings = [yaw, 0, Math.PI/2, Math.PI, -Math.PI/2];
  const tiers = [['all', () => SETS().flat(), true], ['home', () => Exercises.FITNESS, true], ['home', () => Exercises.FITNESS, false]];
  for (const [key, moves, view] of tiers) {
    const cloud = reachCloud(key, moves);
    const clear = (px, py, a) => {
      const f = forwardOf(a), r = rightOf(a);
      return cloud.every(([ahead, left]) => floor(px + f.x*ahead - r.x*left, py + f.y*ahead - r.y*left));
    };
    const spots = workoutSpots(floor, x, y, yaw, {maxRadius: 900, limit: 6, headings, fits: (px, py, a) => clear(px, py, a) && (!view || seen(barriers, px, py, a))});
    // On arrival the floor is asked again: furniture may have been moved since the search.
    if (spots.length) return spots.map(spot => ({...spot, fits: (px, py) => { known.clear(); return clear(px, py, spot.yaw); }}));
  }
  return [];
}

// Keep the demonstrator and all contact points in frame without moving the
// actor or changing the user's orbit. All distances below are plan cm.
const limit01=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,k)=>a+(b-a)*k;
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
const ease=t=>t*t*(3-2*t);
const profile=new Set(['bdjToes','bdjHeels','dynSwing','pushup','plank','hinge','calf','lunge','jog','heelRaise','hipFront','upperBack','heelDig','kneeBend']);
const frontal=new Set(['tcStart','tcCloud','tcClose','bdjSky','bdjBow','bdjSpleen','bdjGaze','bdjSway','bdjPunch','dynCircles','dynChest','dynTwist','dynSide','dynHips','jacks','reach','sideReach','chest','shoulder','triceps','adductor','kneeTouch']);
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
  let arc=0, split=0, high=0, chosen='', cut=false;
  let rendered=null, renderedZoom=1;
  let lastView=null, lastOrbit='', lastOriginal=null, lastInput=null, blockedTime=0, buttonPending=false, viewerMove='', viewerTaken=false, cachedBoxes=[], boxSource=null;
  // The furniture correction: chosen, then eased twice so it starts and ends gently.
  const none=()=>({turn:0,reach:1,rise:0});
  let goal=none(), mid=none(), now=none();
  // Would the way from the follow view round to the demonstration pass through furniture? Then it cuts.
  // (A wall that shortens the boom on the way is eased round as before, only never over his head.)
  function crowded({point,orbit,clip,aspect,boxes,origin},from,turn,tx,tz,floor,normal){
    if (!boxes||!origin) return false;
    const solid=boxes();
    for (const t of [.25,.5,.75]) {
      const a=from+turn*t, fx=mix(normal.targetX,tx,t), fz=mix(normal.targetZ,tz,t);
      const radius=Math.max(mix(208,174,floor),mix(123,187,floor)/Math.max(.38,aspect))/orbit.scale;
      const r=mix(Math.hypot(normal.dx-normal.targetX,normal.dz-normal.targetZ),radius*Math.cos(.17),t);
      const ray=offset(a,r), share=clip({x:point.x+fx,y:point.y+fz},ray.dx,ray.dz);
      const x=origin.x+fx+ray.dx*share, z=origin.z+fz+ray.dz*share, y=mix(normal.y,135,t);
      if (solid.some(b=>x>b.min.x-12&&x<b.max.x+12&&y>b.min.y-12&&y<b.max.y+12&&z>b.min.z-12&&z<b.max.z+12)) return true;
    }
    return false;
  }
  function reset(){
    side=blend=flat=ahead=split=high=0;
    chosen=''; goal=none(); mid=none(); now=none();
    rendered=null; renderedZoom=1; lastView=null; lastOrbit=''; lastOriginal=null; lastInput=null; blockedTime=0; buttonPending=false; viewerMove=''; viewerTaken=false; cachedBoxes=[]; boxSource=null;
  }
  function setMode(value) {
    if (['auto','side','coach','front','follow'].includes(value) && value!==mode) { mode=value; buttonPending=true; blockedTime=0; }
  }
  // Where the eye and the point it looks at end up, `lens` being the settled
  // values or the ones on the way there.
  function boom({point,yaw,orbit,clip,aspect},{a,tx,tz,targetY,flat,high,reach,rise,normal,weight}) {
    const radius=Math.max(mix(208,mode==='front'?265:174,flat),mix(123,187,flat)/Math.max(.38,aspect))*reach*
      mix(1,Math.max(1,orbit.scale),flat)/orbit.scale;
    const pitch=Math.max(.055,Math.min(1.1,mix(.17+.16*high,.35,flat)+orbit.pitch));
    const r=normal?mix(Math.hypot(normal.dx-normal.targetX,normal.dz-normal.targetZ),radius*Math.cos(pitch),weight):radius*Math.cos(pitch);
    const ray=offset(a,r), origin={x:point.x+tx,y:point.y+tz};
    const direct=clip(origin,ray.dx,ray.dz);
    const margin=clip(origin,ray.dx,ray.dz,true);
    const fraction=mix(direct,margin,ease(limit01(weight*6)));
    // Retain the original directed shot except for the automatic floor view.
    // Cap its automatic elevation before adding the viewer's own tilt.
    const autoPitch=mix(.17+.16*high,.35,flat);
    const lift=Math.min(105,(1-fraction)*radius*.85);
    const original=radius*Math.sin(pitch)+lift+rise;
    const floorHeight=radius*Math.cos(autoPitch)*fraction*.48;
    const autoHeight=radius*Math.sin(autoPitch)+lift+rise;
    const capped=Math.min(autoHeight,floorHeight);
    const height=mode==='auto'
      ? original+(capped-autoHeight)*ease(limit01(weight))*(1-high)
      : original;
    return {dx:tx+ray.dx*fraction, dz:tz+ray.dz*fraction,
      y:Math.min(246,targetY+height)};
  }
  // Pick the furniture correction for this move from where the shot will settle.
  function choose(input,move,sides) {
    const {point,yaw,orbit,origin,boxes,dogs,tan,aspect}=input;
    const {points,floor:support}=ViewChoice.envelope(move);
    // Cat-cow includes both standing and kneeling in the same shot.
    // Keep its centre stable so the chooser and the live pose agree.
    const floor=move==='yoFloor' ? .4 : support;
    const fwd=forwardOf(yaw);
    const world=p=>({x:origin.x+p.f*fwd.x+p.s*fwd.y, y:p.u, z:origin.z+p.f*fwd.y-p.s*fwd.x});
    const scene={tan,aspect,boxes,dogs,body:points.map(world)};
    const longStep=move==='hipFront';
    const room=longStep ? (mode==='front' ? 61 : 37) : move==='lunge' ? 29 : move==='heelDig' ? 20 : 8;
    const depth=mix(room,79,floor), splits=longStep&&mode==='front'?1:0;
    const profileAngle=profile.has(move)?1.69:frontal.has(move)?2.70:2.10;
    const want=mode==='side'?Math.PI/2:mode==='coach'?3*Math.PI/4:mode==='front'?Math.PI:mix(profileAngle,1.59,floor);
    const tx=fwd.x*depth, tz=fwd.y*depth, targetY=mix(91-9*splits,34,floor);
    let best=null;
    for (const candidate of sides) {
      const place=(turn,reach,rise)=>{
        const v=boom(input,{a:candidate*want-yaw-orbit.yaw+candidate*turn,tx,tz,targetY,flat:floor,
          high:move==='shoulderRoll'?1:0,reach,rise,weight:1});
        return {eye:{x:origin.x+v.dx,y:v.y,z:origin.z+v.dz},target:{x:origin.x+tx,y:targetY,z:origin.z+tz}};
      };
      // An explicit side or front view only gets a small correction.
      const turns=mode==='auto' && floor>.7 ? [0,-20,20,40,60] : mode==='auto'?undefined:[0,-20,20];
      const found=ViewChoice.chooseView(place,scene,{turns,
        from:sides.length>1?null:goal});
      // The side chosen for the open floor keeps a small preference.
      const cost=found.cost+(candidate===sides[0]?0:12);
      if (!best || cost<best.cost) best={...found,cost,side:candidate};
    }
    return best;
  }
  function frame(normal, {state,dt,point,yaw,orbit,clip,dislike,aspect=4/3,still=false,
      boxes,origin,dogs,tan=Math.tan(73*Math.PI/360)}) {
    cut=false;
    let solid;const standing=()=>solid??=boxes();   // read once a frame at most
    // A wall-shortened automatic orbit can miss the entire floor pose.
    // Always yield to an explicit orbit, pan or zoom.
    const steered=!!orbit&&(orbit.yaw||orbit.pitch||orbit.panX||orbit.panY||orbit.scale!==1);
    if (viewerMove!==state?.move) { viewerMove=state?.move; viewerTaken=false; }
    if (steered) { viewerTaken=true; buttonPending=false; blockedTime=0; }
    const low=state?.pose?.hands?.some(h=>h.floor>0);
    // A boom that is short only by the zoom the viewer chose earlier (orbit.kept) is their choice too.
    const cramped=low && !steered && Math.hypot(normal.dx,normal.dz)*Math.max(1,orbit?.kept??1)<260;
    const active=!!state?.active && (mode!=='follow'||cramped);
    if (!active && !blend) { lastView={...normal}; return normal; }
    // Fit the neutral zoom shot. Apply the user's zoom only after framing.
    const zoom=orbit.scale;
    if(zoom!==1){
      orbit={...orbit,scale:1};
      normal={...normal,dx:normal.targetX+(normal.dx-normal.targetX)*zoom,
        dz:normal.targetZ+(normal.dz-normal.targetZ)*zoom,
        y:normal.targetY+(normal.y-normal.targetY)*zoom};
    }
    const elapsed=Math.max(0,Math.min(.1,dt));
    const pose=state?.pose, f=forwardOf(yaw);
    const bearingNow=Math.atan2(normal.dx,normal.dz);
    const original=lastOriginal===null ? bearingNow : lastOriginal+shortest(bearingNow-lastOriginal);
    lastOriginal=original;
    const fresh=!side && active;
    if(fresh) { buttonPending=false; blockedTime=0; }
    if (fresh) side=framing(point,yaw,clip,dislike);
    // Choose again only when the move or view changes, and never while the
    // viewer has moved the camera: their adjustment stays on the same shot.
    const key=state?.move+':'+mode;
    let changedBoxes=false;
    if(active && boxes && !steered && boxes!==boxSource){
      const next=standing();
      changedBoxes=next.length!==cachedBoxes.length||next.some((b,i)=>b!==cachedBoxes[i]);
      cachedBoxes=next;boxSource=boxes;
    }
    if (active && boxes && state.move && !viewerTaken && (key!==chosen||changedBoxes)) {
      cachedBoxes=standing();
      const found=choose({point,yaw,orbit,clip,aspect,origin,boxes:cachedBoxes,dogs,tan},state.move,
        fresh?[side,-side]:[side]);
      chosen=key; side=found.side; goal=buttonPending ? none() : {turn:found.turn,reach:found.reach,rise:found.rise};
      // Nothing is on screen yet: the way in eases by itself.
      if (fresh) { mid={...goal}; now={...goal}; }
    }
    // Do not select another furniture correction while the viewer steers.

    if (fresh) {
      arc=shortest(side*2.08-yaw-orbit.yaw-original);
      angle=turning=side*2.08;
    }
    let jump=false;
    if (fresh && active && state.move) {
      const floor=state.move==='yoFloor'? .4 : pose.hands.some(h=>h.floor>0) ? limit01((pose.pf+11)/82) : 0;
      const depth=mix(state.move==='hipFront'?(mode==='front'?61:37):state.move==='lunge'?29:state.move==='heelDig'?20:8,79,floor);
      const want=mode==='side'?Math.PI/2:mode==='coach'?3*Math.PI/4:mode==='front'?Math.PI:mix(profile.has(state.move)?1.69:frontal.has(state.move)?2.70:2.10,1.59,floor);
      const path={point,yaw,orbit,clip,aspect,boxes:boxes&&standing,origin};
      const turn=shortest(side*want-yaw-orbit.yaw-original);
      const other=turn-Math.sign(turn||1)*2*Math.PI;
      if (!still&&!viewerTaken&&crowded(path,original,turn,f.x*depth,f.y*depth,floor,normal)) {
        jump=crowded(path,original,other,f.x*depth,f.y*depth,floor,normal);
        if (!jump) arc=other;
      }
      if (jump) { flat=floor; ahead=depth; angle=turning=side*want; blend=1; now={...goal}; mid={...goal}; }
    }
    cut=jump;
    const follow=still?1:1-Math.exp(-elapsed*3.5);
    for (const k of ['turn','reach','rise']) { mid[k]=mix(mid[k],goal[k],follow); now[k]=mix(now[k],mid[k],follow); }
    const rise=still?1:1-Math.exp(-elapsed*4);
    if (active) {
      // Use the hands' support, not the rep phase, so breathing and
      // repeated bends of the knees never pump the lens up and down.
      const floor=state.move==='yoFloor'? .4 : pose.hands.some(h=>h.floor>0) ? limit01((pose.pf+11)/82) : 0;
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
      const want=mode==='side'?Math.PI/2:mode==='coach'?3*Math.PI/4:mode==='front'?Math.PI:mix(profileAngle,1.59,floor);
      // Eased twice: a new move never starts the lens at full speed.
      const sweep=still?1:1-Math.exp(-elapsed*(mode==='side'?3.5:5));
      turning=mix(turning,side*want,sweep);
      angle=mix(angle,turning,sweep);
    }
    blend=still?Number(active):limit01(blend+elapsed*(active?1/1.55:-1/1.55));
    if (!blend) {
      if(mode==='follow'){reset();return normal;}
      // Finish the return to follow before discarding the last directed eye.
      if(!still&&lastView){
        const d=Math.hypot(normal.dx-lastView.dx,normal.y-lastView.y,normal.dz-lastView.dz);
        const k=d?Math.min(1,300*elapsed/d):1;
        if(k<1){
          const v={};for(const key of Object.keys(normal)) v[key]=typeof normal[key]==='number'&&typeof lastView[key]==='number'?mix(lastView[key],normal[key],k):normal[key];
          const safe=clip({x:point.x+v.targetX,y:point.y+v.targetZ},v.dx-v.targetX,v.dz-v.targetZ);
          if(safe<1){v.dx=v.targetX+(v.dx-v.targetX)*safe;v.dz=v.targetZ+(v.dz-v.targetZ)*safe;}
          lastView={...v};blend=Number.EPSILON;return v;
        }
      }
      reset();return normal;
    }
    const weight=ease(blend);
    // Orbit along the arc. Linearly interpolating camera positions can
    // fly the lens straight through the head when the two views oppose.
    const bearing=angle-yaw-orbit.yaw;
    // Retain the direction across the ±π boundary during a transition.
    // At full weight, pick the shortest path for the next return.
    const difference=bearing-original;
    if(still) arc=shortest(difference);
    else arc+=shortest(difference-arc);
    const a=original+arc*weight+side*now.turn*weight;
    const tx=mix(normal.targetX,f.x*ahead,weight);
    const tz=mix(normal.targetZ,f.y*ahead,weight);
    const targetY=mix(normal.targetY,mix(91-9*split,34,flat),weight);
    const eye=boom({point,yaw,orbit,clip,aspect},{a,tx,tz,targetY,flat,high,
      reach:mix(1,now.reach,weight),rise:now.rise,normal,weight});
    // Fit the complete move, including toes and hands, at the current
    // orientation. Keep the viewer's bearing and pitch when backing out.
    if(active && state.move && weight>0){
      const points=ViewChoice.envelope(state.move).points;
      const ex=eye.dx-tx, ey=eye.y-targetY, ez=eye.dz-tz;
      const len=Math.hypot(ex,ey,ez)||1;
      const vx=-ex/len, vy=-ey/len, vz=-ez/len;
      const flatLen=Math.hypot(vx,vz)||1;
      const rx=-vz/flatLen, rz=vx/flatLen;
      const ux=-rz*vy, uy=rz*vx-rx*vz, uz=rx*vy;
      const horizontal=tan*.90*aspect;
      let needed=len;
      for(const p of points){
        const x=f.x*p.f-Math.cos(yaw)*p.s-tx;
        const y=p.u-targetY, z=f.y*p.f-Math.sin(yaw)*p.s-tz;
        const depth=x*vx+y*vy+z*vz;
        const up=x*ux+y*uy+z*uz;
        needed=Math.max(needed,Math.abs(x*rx+z*rz)/horizontal-depth,
          Math.abs(up)/(tan*(up<0?.78:.88))-depth);
      }
      const k=Math.min(1.8,needed/len);
      if(k>1){
        const fraction=clip({x:point.x+tx,y:point.y+tz},ex*k,ez*k,true);
        const expansion=1+(Math.max(1,k*fraction)-1)*ease(limit01(weight/.7));
        const occluded=scale=>{
          let count=0;
          for(const p of points){
            const x=f.x*p.f-Math.cos(yaw)*p.s-(tx+ex*scale);
            const y=p.u-(targetY+ey*scale);
            const z=f.y*p.f-Math.sin(yaw)*p.s-(tz+ez*scale);
            const len=Math.hypot(x,y,z)||1;
            const start={x:(origin?.x??0)+tx+ex*scale,y:targetY+ey*scale,z:(origin?.z??0)+tz+ez*scale};
            if(cachedBoxes.some(b=>ViewChoice.boxEntry(b,start,x/len,y/len,z/len)<len-6))count++;
          }
          return count;
        };
        if(!origin||!cachedBoxes.length||occluded(expansion)<=occluded(1)){
          eye.dx=tx+ex*expansion;eye.dz=tz+ez*expansion;
          eye.y=targetY+ey*expansion;
        }
      }
    }
    const {dx,dz}=eye, y=mix(normal.y,eye.y,weight);
    const result={dx,dz,y,targetX:tx,targetY,targetZ:tz};
    const input=[orbit.yaw,orbit.pitch,orbit.scale,orbit.panX,orbit.panY].join();
    const desired={...result};
    // Apply the viewer's orbit delta to the previous eye first. Only the
    // remaining automatic correction is subject to the travel limit.
    if(lastView&&!still&&!jump){
      let base={...lastView};
      if(lastInput && input!==lastOrbit){
        // Evaluate the same shot with the previous input. The difference
        // includes the wall clip and the current transition weight.
        const previous={...orbit,...lastInput};
        const scaleRatio=orbit.scale/previous.scale;
        const elevationRatio=Math.cos(.32+previous.pitch)/Math.cos(.32+orbit.pitch);
        const oldNormal={...normal,dx:normal.dx*scaleRatio*elevationRatio,
          dz:normal.dz*scaleRatio*elevationRatio};
        const oldEye=boom({point,yaw,orbit:previous,clip,aspect},{
          a:a+orbit.yaw-previous.yaw,tx,tz,targetY,flat,high,
          reach:mix(1,now.reach,weight),rise:now.rise,normal:oldNormal,weight});
        base.dx+=(eye.dx-oldEye.dx)*weight;
        base.dz+=(eye.dz-oldEye.dz)*weight;
        base.y+=(eye.y-oldEye.y)*weight;
      }
      const distance=Math.hypot(result.dx-base.dx,result.y-base.y,result.dz-base.dz);
      const k=distance?Math.min(1,300*elapsed/distance):1;
      for(const key of Object.keys(result)){
        const aim=key.startsWith('target');
        result[key]=mix(base[key],result[key],aim?Math.max(k,1-Math.exp(-elapsed*12)):k);
      }
      // Automatic travel may not cross a solid even when both ends are clear.
      const dx=result.dx-base.dx, dy=result.y-base.y, dz=result.dz-base.dz;
      const travel=Math.hypot(dx,dy,dz);
      const wall=clip({x:point.x+base.dx,y:point.y+base.dz},dx,dz);
      const start={x:(origin?.x??0)+base.dx,y:base.y,z:(origin?.z??0)+base.dz};
      const blocked=boxes&&origin&&travel>0&&cachedBoxes.some(box=>
        ViewChoice.boxEntry(box,start,dx/travel,dy/travel,dz/travel)<travel);
      if(buttonPending && !viewerTaken){
        blockedTime+=elapsed;
        const dx=desired.dx-base.dx,dy=desired.y-base.y,dz=desired.dz-base.dz;
        const length=Math.hypot(dx,dy,dz);
        const crosses=length>1 && cachedBoxes.some(b=>
          ViewChoice.boxEntry(b,start,dx/length,dy/length,dz/length)<length);
        const end={x:desired.dx+(origin?.x??0),y:desired.y,z:desired.dz+(origin?.z??0)};
        const inside=cachedBoxes.some(b=>end.x>b.min.x&&end.x<b.max.x&&end.y>b.min.y&&end.y<b.max.y&&end.z>b.min.z&&end.z<b.max.z);
        if(blockedTime>=2 && crosses && !inside){
          Object.assign(result,desired);cut=true;buttonPending=false;blockedTime=0;
        }
      }
      if(!cut && (wall<1||blocked)) {
        // An explicit view change may cut to a clear endpoint after a stalled
        // route. Never cut once the viewer has steered this move.
        if(blockedTime>=.3 && buttonPending && !viewerTaken &&
           !cachedBoxes.some(b=>desired.dx+(origin?.x??0)>b.min.x && desired.dx+(origin?.x??0)<b.max.x &&
             desired.y>b.min.y && desired.y<b.max.y && desired.dz+(origin?.z??0)>b.min.z && desired.dz+(origin?.z??0)<b.max.z)){
          Object.assign(result,desired);cut=true;blockedTime=0;buttonPending=false;
        } else Object.assign(result,base);
      } else {
        if(blockedTime>=3) { buttonPending=false; blockedTime=0; }
      }
    }
    // When a cabinet hides the mat during an automatic move, try a nearby
    // lens position within the same travel budget. Leave steered shots alone.
    if(mode==='auto' && low && !steered && !still && !jump && lastView && origin && cachedBoxes.length &&
       input===lastOrbit && state?.move) {
      const points=ViewChoice.envelope(state.move).points;
      const hidden=v=>{
        const eye={x:origin.x+v.dx,y:v.y,z:origin.z+v.dz};
        let count=0;
        for(const p of points){
          const x=origin.x+f.x*p.f+f.y*p.s-eye.x, y=p.u-eye.y;
          const z=origin.z+f.y*p.f-f.x*p.s-eye.z, d=Math.hypot(x,y,z)||1;
          if(cachedBoxes.some(b=>ViewChoice.boxEntry(b,eye,x/d,y/d,z/d)<d-6)) count++;
        }
        return count;
      };
      const outside=v=>{
        const dx=v.targetX-v.dx, dy=v.targetY-v.y, dz=v.targetZ-v.dz;
        const len=Math.hypot(dx,dy,dz)||1, h=Math.hypot(dx,dz)||1;
        const rx=-dz/h, rz=dx/h, ux=-rz*dy/len, uy=h/len, uz=rx*dy/len;
        let count=0;
        for(const p of points){
          const x=f.x*p.f+f.y*p.s-v.dx, y=p.u-v.y, z=f.y*p.f-f.x*p.s-v.dz;
          const depth=(x*dx+y*dy+z*dz)/len;
          if(depth<=0 || Math.abs(x*rx+z*rz)>depth*tan*aspect ||
             Math.abs(x*ux+y*uy+z*uz)>depth*tan) count++;
        }
        return count;
      };
      const limit=outside(result);
      let best=hidden(result), candidate=null;
      const step=300*elapsed;
      if(best) for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
        const v={...result,dx:lastView.dx+x*step,y:lastView.y+y*step,dz:lastView.dz+z*step};
        if(Math.hypot(v.dx-result.dx,v.y-result.y,v.dz-result.dz)>10) continue;
        const dx=v.dx-lastView.dx, dy=v.y-lastView.y, dz=v.dz-lastView.dz, d=Math.hypot(dx,dy,dz);
        if(d>step+1e-6 || clip({x:point.x+lastView.dx,y:point.y+lastView.dz},dx,dz)<1) continue;
        const start={x:origin.x+lastView.dx,y:lastView.y,z:origin.z+lastView.dz};
        if(d && cachedBoxes.some(b=>ViewChoice.boxEntry(b,start,dx/d,dy/d,dz/d)<d)) continue;
        const count=hidden(v);
        if(count<best && outside(v)<=limit){best=count;candidate=v;}
      }
      if(candidate) Object.assign(result,candidate);
    }
    // Recenter clipped shots without moving the lens. Prefer the viewer's
    // aim when the orbit is steered.
    if((active || (mode==='follow' && blend>0)) && (cachedBoxes.length || mode==='follow') && state?.move) {
      const points=ViewChoice.envelope(state.move).points;
      const loss=v=>{
        const dx=v.targetX-v.dx, dy=v.targetY-v.y, dz=v.targetZ-v.dz;
        const l=Math.hypot(dx,dy,dz)||1, h=Math.hypot(dx,dz)||1;
        const rx=-dz/h, rz=dx/h, ux=-rz*dy/l, uy=h/l, uz=rx*dy/l;
        let cost=0;
        for(const p of points){
          const x=f.x*p.f+f.y*p.s-v.dx, y=p.u-v.y, z=f.y*p.f-f.x*p.s-v.dz;
          const d=(x*dx+y*dy+z*dz)/l;
          const excess=Math.max(0,Math.abs(x*rx+z*rz)-d*tan*aspect,
            Math.abs(x*ux+y*uy+z*uz)-d*tan);
          cost+=excess*excess;
        }
        return cost;
      };
      const dx=result.targetX-result.dx, dz=result.targetZ-result.dz, h=Math.hypot(dx,dz)||1;
      let best=loss(result), selected=result;
      for(const n of [-40,-20,-10,-5,-2,-1,1,2,5,10,20,40]){
        for(const vertical of [false,true]){
          const v=vertical?{...result,targetY:result.targetY+n}:
            {...result,targetX:result.targetX-dz/h*n,targetZ:result.targetZ+dx/h*n};
          // A steered orbit keeps the lens and bearing. Only correct a
          // clipped envelope, and prefer the smallest change of aim.
          const cost=loss(v)+Math.abs(n)*(mode==='front'||mode==='follow'?0:steered?1:.05);
          if(cost<best){best=cost;selected=v;}
        }
      }
      Object.assign(result,selected);
    }
    // Bound automatic changes of the viewing direction. Touch deltas remain
    // immediate. Preserve the aim distance while interpolating the direction.
    if(lastView&&!still&&!jump&&input===lastOrbit&&!cachedBoxes.length){
      const a=[lastView.targetX-lastView.dx,lastView.targetY-lastView.y,lastView.targetZ-lastView.dz];
      const b=[result.targetX-result.dx,result.targetY-result.y,result.targetZ-result.dz];
      const al=Math.hypot(...a)||1, bl=Math.hypot(...b)||1;
      const dot=Math.max(-1,Math.min(1,a.reduce((sum,x,i)=>sum+x*b[i],0)/(al*bl)));
      const theta=Math.acos(dot), limit=95.4*Math.PI/180*elapsed;
      if(theta>limit && theta<Math.PI-.001){
        const t=limit/theta, sa=Math.sin((1-t)*theta)/Math.sin(theta), sb=Math.sin(t*theta)/Math.sin(theta);
        result.targetX=result.dx+bl*(sa*a[0]/al+sb*b[0]/bl);
        result.targetY=result.y+bl*(sa*a[1]/al+sb*b[1]/bl);
        result.targetZ=result.dz+bl*(sa*a[2]/al+sb*b[2]/bl);
      }
    }
    lastView={...result};lastOrbit=input;lastInput={...orbit};
    let output=result;
    if(zoom!==1){
      const dx=(result.dx-result.targetX)/zoom, dz=(result.dz-result.targetZ)/zoom;
      const share=clip({x:point.x+result.targetX,y:point.y+result.targetZ},dx,dz,true);
      output={...result,dx:result.targetX+dx*share,dz:result.targetZ+dz*share,
        y:result.targetY+(result.y-result.targetY)/zoom};
    }
    // Enforce the travel budget in rendered centimetres after zoom.
    if(zoom!==1 && rendered && !still && !cut && zoom===renderedZoom){
      const dx=output.dx-rendered.dx,dy=output.y-rendered.y,dz=output.dz-rendered.dz;
      const d=Math.hypot(dx,dy,dz), k=d?Math.min(1,300*elapsed/d):1;
      output.dx=rendered.dx+dx*k;output.y=rendered.y+dy*k;output.dz=rendered.dz+dz*k;
    }
    rendered={...output};renderedZoom=zoom;
    return output;
  }
  return {frame,reset,setMode,get mode(){return mode;},get cut(){return cut;}};
}
