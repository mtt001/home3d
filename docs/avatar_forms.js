// Two calm programmes for the indoor workout: 八段錦 (Baduanjin, the eight
// classic sections in their usual order) and dynamic stretching. Pure maths,
// like avatar_exercise.js, which owns the clock, the steps between stances and
// the standing pose every form starts from.
//
// Honest simplifications of the rig: the fingers do not move (no interlacing,
// no 八字掌, no real fist), and in 攀足 the hands pass just outside the legs.
import {DIMS} from './avatar_exercise.js';

export const BADUANJIN = [
  {id:'bdjSky',name:'兩手托天理三焦',en:'Hold up the sky',reps:4,repTime:12},
  {id:'bdjBow',name:'左右開弓似射鵰',en:'Draw the bow',reps:4,repTime:11},
  {id:'bdjSpleen',name:'調理脾胃須單舉',en:'Separate the arms',reps:4,repTime:10},
  {id:'bdjGaze',name:'五勞七傷往後瞧',en:'Look back',reps:4,repTime:10},
  {id:'bdjSway',name:'搖頭擺尾去心火',en:'Sway head and tail',reps:4,repTime:12},
  {id:'bdjToes',name:'兩手攀足固腎腰',en:'Reach for the feet',reps:4,repTime:13},
  {id:'bdjPunch',name:'攢拳怒目增氣力',en:'Slow punches',reps:4,repTime:8},
  {id:'bdjHeels',name:'背後七顛百病消',en:'Seven heel drops',reps:7,repTime:3.6}
];
export const DYNAMIC = [
  {id:'dynCircles',name:'手臂繞環',en:'Arm circles',reps:8,repTime:3.5},
  {id:'dynChest',name:'擴胸開合',en:'Open and hug',reps:8,repTime:3.5},
  {id:'dynTwist',name:'轉體擺動',en:'Trunk rotations',reps:8,repTime:3.5},
  {id:'dynSide',name:'左右側伸',en:'Side reaches',reps:6,repTime:5},
  {id:'dynHips',name:'髖部繞環',en:'Hip circles',reps:8,repTime:4},
  {id:'dynKnees',name:'抬膝抱膝',en:'Knee hugs',reps:8,repTime:4},
  {id:'dynSwing',name:'前後擺腿',en:'Leg swings',reps:12,repTime:2.4}
];
export const FORMS = [...BADUANJIN, ...DYNAMIC];
const ids = new Set(FORMS.map(m => m.id));
export const isForm = id => ids.has(id);

const clamp = (v,lo,hi) => Math.max(lo,Math.min(hi,v));
const sm = x => { x=clamp(x,0,1); return x*x*(3-2*x); };
const SIDE = [1,-1];
// Wide standing stances. The feet are set by the first frame, so the step there
// is planned by the player and the soles never slide during a form.
const STANCE = {bdjBow:34, bdjSway:36, bdjPunch:34, bdjHeels:8, dynTwist:17, dynSide:19, dynHips:18};

// Key values of one frame: both hands (s to his left, f forward, u up, then their
// shape as in avatar_exercise.js HAND_SHAPE) and the body.
const HAND = ['s','f','u','turn','ds','df','du','ns','nf','nu','ew','es','ef','eu','fist','thigh','thighLift'];
const BODY = ['pu','pf','shift','trunk','headUp','gazeUp','headYaw','lean','twist','protract','waist'];
const NAMES = [...HAND.map(n => 'l'+n), ...HAND.map(n => 'r'+n), ...BODY];
function neutral() {
  const h = DIMS.handHang, o = {};
  for (const n of NAMES) o[n] = 0;
  return Object.assign(o, {ls:h.s,lf:h.f,lu:h.u,rs:-h.s,rf:h.f,ru:h.u,pu:DIMS.hipU,pf:DIMS.hipF});
}
/** Keys are [phase, changes to `base`]. A smooth curve runs through them, coming
 * to rest only where a value turns back or is held. */
function track(out, base, keys, p) {
  let i = 0;
  while (i < keys.length-2 && p >= keys[i+1][0]) i++;
  const [t0] = keys[i], [t1] = keys[i+1], span = t1-t0, x = clamp((p-t0)/span,0,1);
  const value = (k,n) => keys[k][1][n] ?? base[n];
  const slope = (k,n) => {
    if (k <= 0 || k >= keys.length-1) return 0;
    const a = (value(k,n)-value(k-1,n))/(keys[k][0]-keys[k-1][0]);
    const b = (value(k+1,n)-value(k,n))/(keys[k+1][0]-keys[k][0]);
    return a*b > 0 ? 2*a*b/(a+b) : 0;
  };
  for (const n of NAMES) {
    const a = value(i,n), b = value(i+1,n), x2 = x*x, x3 = x2*x;
    out[n] = (2*x3-3*x2+1)*a + (x3-2*x2+x)*span*slope(i,n) + (-2*x3+3*x2)*b + (x3-x2)*span*slope(i+1,n);
  }
  return out;
}
const L = (s,f,u) => ({ls:s,lf:f,lu:u});
const R = (s,f,u) => ({rs:s,rf:f,ru:u});
const both = (s,f,u) => ({...L(s,f,u), ...R(-s,f,u)});
/** One hand's shape: fingers towards `d`, palm facing `n`, elbow towards `e` (all s, f, u), `fist` closed. */
function shape(side, d, n, {e, fist = 0} = {}) {
  const o = {turn:1, ds:d[0], df:d[1], du:d[2], ns:n[0], nf:n[1], nu:n[2], fist, ew: e ? 1 : 0,
    es: e?.[0] ?? 0, ef: e?.[1] ?? 0, eu: e?.[2] ?? 0};
  return Object.fromEntries(Object.entries(o).map(([k,v]) => [side+k, v]));
}
const across = v => v && [-v[0],v[1],v[2]];
/** The same shape on both hands, given for the left one. */
const pair = (d, n, o = {}) => ({...shape('l',d,n,o), ...shape('r',across(d),across(n),{...o, e: across(o.e)})});
const UP = [0,0,1], DOWN = [0,0,-1], FRONT = [0,1,0], BACK = [0,-1,0], IN = [-1,0,0];
const SIDEWAYS = new Set(['s','ds','ns','es']);
/** The same frame for the other side. */
function mirror(k) {
  const o = {};
  for (const [n,v] of Object.entries(k)) {
    const hand = (n[0]==='l'||n[0]==='r') && HAND.includes(n.slice(1));
    if (hand) o[(n[0]==='l'?'r':'l')+n.slice(1)] = SIDEWAYS.has(n.slice(1)) ? -v : v;
    else o[n] = ['shift','headYaw','lean','twist','waist'].includes(n) ? -v : v;
  }
  return o;
}

// Each entry: the resting frame of the form and the keys of one repetition on the left.
function baduanjin(id, base) {
  const H = DIMS.hipU;
  if (id === 'bdjSky') {
    // Palms up in front of the belly, turned over past the face, pushed up to the ceiling,
    // fingers of the two hands towards each other all the way.
    const out = {e:[1,0,-.2]};
    return [[0,{pu:H-1}],[.13,{...both(17,23,92),...pair(IN,UP,out),pu:H-3}],
      [.25,{...both(16,31,122),...pair(IN,UP,out),pu:H-1}],
      [.33,{...both(17,35,148),...pair(IN,BACK,out),headUp:.05,gazeUp:.1}],
      [.39,{...both(17,31,170),...pair(IN,[0,.2,-1],out),headUp:.14,gazeUp:.25}],
      [.44,{...both(16,20,185),...pair(IN,[0,1,.2],out),headUp:.22,gazeUp:.45}],
      [.5,{...both(15,8,195),...pair(IN,UP),headUp:.28,gazeUp:.55}],
      [.62,{...both(15,8,195),...pair(IN,UP),headUp:.28,gazeUp:.55}],
      [.74,{...both(62,5,165),...pair([.5,0,.85],[.85,0,-.5]),pu:H-.6}],
      [.86,{...both(65,8,116),...pair([1,0,0],DOWN),pu:H-2}],[1,{pu:H-1}]];
  }
  if (id === 'bdjBow') {
    // A square horse stance, the same left and right, trunk upright throughout.
    base.pu = H-15;
    const cross = {...L(-7,31,108), ...R(8,28,106), ...shape('l',[-.5,0,1],BACK), ...shape('r',[.5,0,1],BACK)};
    const draw = {...L(72,8,124), ...R(-13,25,122), ...shape('l',UP,[1,0,0]),
      ...shape('r',[1,0,0],BACK,{e:[-1,-.15,0],fist:.55}), headYaw:1.22};
    return [[0,{}],[.2,cross],[.42,draw],[.66,draw],
      [.84,{...L(55,16,98),...R(-46,20,98),...pair([1,0,0],DOWN),headYaw:.4}],[1,{}]];
  }
  if (id === 'bdjSpleen') {
    const low = shape('r',FRONT,DOWN,{e:[-.4,-1,0]});
    const press = {...L(22,8,194), ...R(-24,9,88), ...shape('l',IN,UP), ...low, pu:H-.6, headUp:.06};
    return [[0,{pu:H-2}],[.14,{...both(16,24,95),...pair(IN,UP,{e:[1,0,-.3]}),pu:H-4}],
      [.27,{...L(17,35,140),...R(-22,18,92),...shape('l',IN,BACK,{e:[1,0,-.2]}),...shape('r',[-.3,1,0],[1,.3,0]),pu:H-2}],
      [.37,{...L(21,24,178),...shape('l',IN,[0,1,.2]),...R(-23,12,90),...low,pu:H-1}],
      [.48,press],[.68,press],
      [.84,{...L(62,6,132),...shape('l',[1,0,0],DOWN),...R(-23,14,90),...shape('r',[.3,1,0],[1,-.3,0]),pu:H-3}],
      [1,{pu:H-2}]];
  }
  if (id === 'bdjGaze') {
    // Arms a little out and turned so the palms face forward; only the head goes round.
    const back = {...both(35,1,90), ...pair([.3,0,-1],FRONT), headYaw:1.36, protract:-3.5, pu:H-.6};
    return [[0,{pu:H-2}],[.36,back],[.64,back],[1,{pu:H-2}]];
  }
  if (id === 'bdjSway') {
    // A low circle: over to one side, down and across in front, up on the other side,
    // the tail bone swinging the opposite way and the eyes following it. The hands
    // stay on the thighs: the rig places them from the legs (`thigh`).
    base.pu = H-21; base.pf = DIMS.hipF-6; base.trunk = .3; base.headUp = .06;
    Object.assign(base, both(30,20,62), {lthigh:1, rthigh:1, lthighLift:4, rthighLift:4, lew:1, les:1, rew:1, res:-1});
    return [[0,{}],
      [.16,{trunk:.34,lean:.2,waist:.14,shift:-4,headYaw:-.2}],
      [.3,{trunk:.72,lean:.24,waist:.17,shift:-7,headYaw:-.55,headUp:.1}],
      [.43,{trunk:1.02,lean:.13,waist:.09,shift:-4,pu:H-22,pf:DIMS.hipF-11,headYaw:-.35,headUp:.16}],
      [.52,{trunk:1.1,pu:H-22,pf:DIMS.hipF-12,headUp:.18}],
      [.61,{trunk:1.02,lean:-.13,waist:-.09,shift:4,pu:H-22,pf:DIMS.hipF-11,headYaw:.35,headUp:.16}],
      [.74,{trunk:.72,lean:-.24,waist:-.17,shift:7,headYaw:.55,headUp:.1}],
      [.87,{trunk:.34,lean:-.2,waist:-.14,shift:4,headYaw:.2}],
      [1,{}]];
  }
  if (id === 'bdjToes') {
    const press = pair(IN,DOWN,{e:[1,0,0]});
    const behind = pair(DOWN,FRONT,{e:[1,-.3,.2]});
    const down = pair(DOWN,BACK,{e:[1,0,0]});
    // Up, press down, palms round to the small of the back, down the back and the
    // backs of the legs, round to the feet (knees soft), and up with the trunk.
    return [[0,{}],[.07,{...both(20,34,104),...pair(FRONT,DOWN)}],[.15,{...both(17,44,162),...pair([0,.4,1],FRONT),headUp:.1}],
      [.22,{...both(16,9,190),...pair(UP,FRONT),headUp:.2}],[.31,{...both(16,31,132),...press}],
      [.37,{...both(21,20,96),...press}],
      [.43,{...both(24,-5,92),...behind,pf:DIMS.hipF-2}],
      [.5,{...both(24,-21,76),...behind,trunk:.55,pf:DIMS.hipF-9,pu:H-1,headUp:.15}],
      [.57,{...both(25,-14,51),...behind,trunk:1.22,pf:DIMS.hipF-14,pu:H-2,headUp:.3}],
      [.65,{...both(27,5,33),...down,trunk:1.59,pf:DIMS.hipF-16,pu:H-3,headUp:.38}],
      [.71,{...both(19,27,17),...down,trunk:1.76,pf:DIMS.hipF-16,pu:H-4,headUp:.42}],
      [.8,{...both(19,27,17),...down,trunk:1.76,pf:DIMS.hipF-16,pu:H-4,headUp:.42}],
      [.9,{trunk:.66,pf:DIMS.hipF-9,pu:H-2,...both(17,48,80),...pair(FRONT,DOWN),headUp:.2}],[1,{}]];
  }
  if (id === 'bdjPunch') {
    base.pu = H-15;
    // Fists at the waist, a little ahead of the ribs: any further back and the elbows ride up to the shoulders.
    Object.assign(base, both(18,14,89), pair(FRONT,UP,{e:[0,-1,-.3], fist:1}));
    // The fist turns over on the way out: palm up at the waist, palm down at full reach.
    const half = {...L(19,32,108), ...shape('l',FRONT,[-1,0,0],{e:[.6,-1,0],fist:1})};
    const punch = {...L(15,60,124), ...shape('l',FRONT,DOWN,{fist:1}), headYaw:.14};
    return [[0,{}],[.2,half],[.4,punch],[.62,punch],[.8,half],[1,{}]];
  }
  // 背後七顛: the feet do the work, the arms rest beside the thighs.
  Object.assign(base, both(22,5,86));
  return [[0,{}],[1,{}]];
}

function dynamic(id, base) {
  const H = DIMS.hipU;
  if (id === 'dynChest') {
    Object.assign(base, both(20,45,128));
    const open = {...both(66,-9,134), protract:-3.5, headUp:.05};
    const hug = {...L(-7,43,129), ...R(7,45,122), protract:3};
    return [[0,{}],[.28,open],[.5,{}],[.75,hug],[1,{}]];
  }
  if (id === 'dynTwist') {
    base.pu = H-3;
    Object.assign(base, both(16,30,116));
    const turn = {...L(37,8,116), ...R(10,31,116), twist:.62, headYaw:-.15};
    return [[0,{}],[.25,turn],[.5,{}],[.75,mirror(turn)],[1,{}]];
  }
  if (id === 'dynSide') {
    base.pu = H-3;
    // Reach the right arm over to the left.
    const over = {...L(25,9,88), ...R(14,8,182), waist:.3, shift:-4, pu:H-4};
    const sweep={...L(23,10,86),...R(-65,9,115)};
    const out={...L(23,10,86),...R(-68,9,145)};
    const outer={...L(23,10,86),...R(-64,8,165)};
    const lift={...L(24,10,87),...R(-45,12,183)};
    const crown={...L(25,9,88),...R(-10,17,196)};
    return [[0,{}],[.10,sweep],[.15,out],[.2,outer],[.30,lift],[.36,crown],[.42,over],[.6,over],
      [.66,crown],[.72,lift],[.80,outer],[.84,out],[.90,sweep],[1,{}]];
  }
  if (id === 'dynKnees') {
    const up = {...L(15,33,108), ...R(-7,34,104), trunk:.1, shift:-7, pu:H-1, headUp:-.03};
    return [[0,{}],[.14,{shift:-7,...both(24,22,100)}],[.4,up],[.62,up],[.86,{shift:-7,...both(24,22,100)}],[1,{}]];
  }
  if (id === 'dynSwing') {
    // Arms out to the sides for balance while one leg swings.
    Object.assign(base, both(60,8,118));
    return [[0,{shift:-7}],[1,{shift:-7}]];
  }
  if (id === 'dynHips') {
    base.pu = H-3.5;
    Object.assign(base, both(22,7,92));
  }
  return [[0,{}],[1,{}]];
}

const frame = {}, base = {}, from = {}, into = {};   // scratch frames, refilled each call
/** Fill `o`, already standing, with the form `move` at `t` seconds. */
export function formPose(o, move, t) {
  const {id, reps, repTime} = move, total = reps*repTime;
  t = clamp(t,0,total);
  const rep = Math.min(reps-1, Math.floor(t/repTime)), p = clamp(t/repTime-rep,0,1);
  const env = sm(Math.min(t,total-t)/2.4);
  const side = rep%2;                        // 0: his left first
  Object.assign(base, neutral());
  const keys = id.startsWith('bdj') ? baduanjin(id,base) : dynamic(id,base);
  // Arms settle into the resting position of the form from hanging, and back.
  const sided = side && (id==='bdjBow'||id==='bdjSpleen'||id==='bdjGaze'||id==='bdjSway'||id==='bdjPunch'||id==='dynKnees'||id==='dynSide');
  track(frame, base, sided ? keys.map(([at,k]) => [at, mirror(k)]) : keys, p);
  Object.assign(from, neutral());
  from.pu = base.pu; from.pf = base.pf;
  for (const n of NAMES) into[n] = from[n] + (frame[n]-from[n]) * env;
  // The side reach already starts and ends with hanging arms. Blending its
  // wrist positions toward neutral cuts across the shoulder on the first
  // repetition. Follow the outward arc while the body eases in.
  if (id==='dynSide') for (const side of ['l','r']) for (const k of HAND)
    into[side+k]=frame[side+k];
  const wide = STANCE[id];
  if (wide) for (let i=0;i<2;i++) o.feet[i].s = SIDE[i]*wide;
  o.kneeOut = wide > 20 ? .46 : .12;
  for (let i=0;i<2;i++) {
    const h = o.hands[i], n = i ? 'r' : 'l';
    for (const k of HAND) h[k] = into[n+k];
  }
  o.pu = into.pu; o.pf = into.pf; o.shift = into.shift; o.trunk = into.trunk;
  o.headUp = into.headUp; o.gazeUp = into.gazeUp; o.headYaw = into.headYaw; o.lean = into.lean;
  o.twist = into.twist; o.protract = into.protract; o.waist = into.waist;

  const turn = 2*Math.PI*p;
  if (id === 'dynCircles') {
    // Arms out level, the circles growing; forwards first, then backwards.
    const direction = rep < reps/2 ? 1 : -1;
    const size = (9 + 12*sm(t/total*2)) * env;
    for (let i=0;i<2;i++) {
      const h = o.hands[i];
      const out = sm(Math.min(t,total-t)/1.8), angle = out*Math.PI/2;
      h.s = SIDE[i]*(DIMS.shoulderS + 52*Math.sin(angle) + 5*(1-out));
      h.u = o.pu + DIMS.torso - 52*Math.cos(angle) + size*Math.sin(turn)*out;
      h.f = DIMS.hipF + 3.3*(1-out) + direction*size*(1-Math.cos(turn))*.7*out;
    }
  } else if (id === 'dynHips') {
    const direction = rep < reps/2 ? 1 : -1;
    const side = direction*13*Math.sin(turn)*env, fore = 10*(1-Math.cos(turn))*env;
    o.shift = side; o.pf += fore-5*env;
    // Counterbalance above the waist while the pelvis traces the circle.
    o.lean = -.85 * side / DIMS.torso;
    o.trunk = -.012*fore + .04*env;
    for (let i=0;i<2;i++) { o.hands[i].s += side; o.hands[i].f += fore-5*env; }
  } else if (id === 'dynKnees') {
    const lift = sm((p-.1)/.3) * sm((.9-p)/.3);
    const foot = o.feet[side];
    foot.u += 34*lift; foot.f += 13*lift;
    foot.s -= SIDE[side]*4*lift;
    foot.toe = .25*lift;
  } else if (id === 'dynSwing') {
    // Six swings on each leg; the standing knee stays soft.
    const leg = rep < reps/2 ? 0 : 1;
    const first = rep === 0 || rep === reps/2, last = rep === reps/2-1 || rep === reps-1;
    const size = (first && p < .5 ? sm(p*2) : 1) * (last && p > .5 ? sm((1-p)*2) : 1);
    // Weight moves over and back once for each leg.
    const half = total/2, local = t - leg*half;
    const weight = sm(Math.min(local, half-local)/1.2);
    const swing = Math.sin(turn)*size;
    const foot = o.feet[leg];
    o.shift = -SIDE[leg]*8*weight;
    foot.f += 30*swing; foot.u += 9*sm(size*3) + 9*swing*swing;
    o.pu -= 1.5*env;
    for (let i=0;i<2;i++) o.hands[i].s += o.shift;
    o.pu += 1.5*env*(1-weight);
  } else if (id === 'bdjHeels') {
    // Rise high, hold tall, let the heels down softly, a small give in the knees.
    const up = sm(p/.32), down = sm((p-.62)/.17);
    const toe = .62*up*(1-down);
    for (const foot of o.feet) {
      foot.toe = toe;
      foot.u = 6.3*Math.cos(toe) + 19*Math.sin(toe) - 1.55 + (DIMS.ankle-4.75)*(1-up*(1-down));
      foot.f += 19*(1-Math.cos(toe)) + 6.3*Math.sin(toe);
    }
    const rise = o.feet[0].u - DIMS.ankle;
    const give = p > .72 ? Math.sin(Math.PI*clamp((p-.72)/.26,0,1))**2 : 0;
    o.pu += rise - 1.6*give - .4; o.pf += 3*up*(1-down); o.headUp = .06*up*(1-down);
    for (const h of o.hands) h.u += rise - 1.2*give;
  }
  return o;
}

// A few words of breathing and movement for the coach line, by phase of one repetition.
const CUES = {
  bdjSky:[[.5,'吸氣，雙掌上托，抬頭看手'],[.66,'停一下，頂天立地'],[1,'呼氣，兩臂由身側落下']],
  bdjBow:[[.2,'吸氣，兩手胸前交叉'],[.66,'開弓，眼看遠方的手'],[1,'呼氣，收回']],
  bdjSpleen:[[.48,'吸氣，一手上撐、一手下按'],[.66,'兩掌對撐'],[1,'呼氣，慢慢落回']],
  bdjGaze:[[.36,'吸氣，雙臂外旋，向後瞧'],[.64,'停一下，肩放鬆'],[1,'呼氣，轉正']],
  bdjSway:[[.3,'吸氣，上身傾向一側'],[.74,'呼氣，低低繞到另一側，目視尾端'],[1,'起身回正']],
  bdjToes:[[.22,'吸氣，兩臂上舉'],[.4,'呼氣，雙掌下按'],[.52,'兩手向後，扶著後腰'],[.8,'沿背後、腿後摩運到腳，膝放鬆'],[1,'吸氣，慢慢起身']],
  bdjPunch:[[.4,'呼氣，慢慢沖拳，瞪目'],[.62,'拳心向下'],[1,'吸氣，收拳回腰']],
  bdjHeels:[[.34,'吸氣，提起腳跟'],[.66,'停住，頭往上頂'],[1,'呼氣，腳跟落地']],
  dynCircles:[[1,'手臂伸直，呼吸自然']],
  dynChest:[[.5,'吸氣，打開胸口'],[1,'呼氣，雙手合抱']],
  dynTwist:[[1,'腳踩穩，上身左右轉']],
  dynSide:[[.6,'吸氣，向上向側延伸'],[1,'呼氣，放下']],
  dynHips:[[1,'雙腳踩穩，髖部畫圓']],
  dynKnees:[[.62,'呼氣，抱膝靠胸'],[1,'吸氣，換腳']],
  dynSwing:[[1,'上身立直，腿輕鬆擺']]
};
export function formCue(move, t) {
  const p = t >= move.reps*move.repTime ? 1 : (t/move.repTime)%1;
  return CUES[move.id].find(([until]) => p <= until)[1];
}
