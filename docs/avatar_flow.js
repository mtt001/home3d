// 太極 (a short form of six), as one continuous curve: the forms are only time windows
// on it, so nothing stops between them. Pure maths, like avatar_forms.js. Values are
// avatar-frame cm (s to his left, f forward, u up). Hands are written beside his
// waist (s outward from their own side, f ahead of the pelvis) and turn with it.
//
// Honest simplifications: the feet cannot turn out, so the bow steps go diagonally
// forward and he faces front; 雲手 stays in place instead of stepping sideways.
import {DIMS, footU} from './avatar_exercise.js';

export const TAICHI = [
  {id:'tcStart',name:'起勢',en:'Opening',seconds:10},
  {id:'tcMane',name:'野馬分鬃',en:'Part the wild horse’s mane',seconds:12},
  {id:'tcCrane',name:'白鶴亮翅',en:'White crane spreads wings',seconds:10},
  {id:'tcBrush',name:'摟膝拗步',en:'Brush knee and push',seconds:12},
  {id:'tcCloud',name:'雲手',en:'Cloud hands',seconds:18},
  {id:'tcClose',name:'收勢',en:'Closing',seconds:10}
];
const starts = new Map();
let total = 0;
for (const m of TAICHI) { starts.set(m.id, total); total += m.seconds; }
export const isFlow = id => starts.has(id);
/** True when `next` simply carries on from `move`: the player then adds no step between them. */
export const flowsOn = (move, next) => isFlow(move?.id) && isFlow(next?.id) &&
  starts.get(next.id) === starts.get(move.id) + move.seconds;

// Palm shapes for the left hand: fingers towards d, palm facing n.
const SHAPE = {
  hang: null,
  down: [[0,1,0],[0,0,-1]],
  under: [[-1,.3,0],[0,0,1]],      // holding the ball from below
  over: [[-1,.3,0],[0,0,-1]],      // and from above
  face: [[-.6,.1,.8],[-.3,-1,0]],  // palm towards himself
  push: [[0,.1,1],[0,1,0]],
  wing: [[-1,0,.5],[0,1,.2]]
};

function build() {
  const H = DIMS.hipU, A = DIMS.ankle, hang = DIMS.handHang;
  const body = [], feet = [[], []], hands = [[], []];
  // Each track is a list of [time, values]; what a key leaves out is carried over.
  const key = (track, t, values) => track.push([t, {...(track.at(-1)?.[1]), ...values}]);
  const at = (t, v) => key(body, t, v);
  const hand = i => (t, s, f, u, shape = 'hang') => {
    const side = i ? -1 : 1, d = SHAPE[shape];
    key(hands[i], t, {s:side*s, f, u, turn:d ? 1 : 0,
      ds:d ? side*d[0][0] : 0, df:d?.[0][1] ?? 1, du:d?.[0][2] ?? 0,
      ns:d ? side*d[1][0] : 0, nf:d?.[1][1] ?? 0, nu:d?.[1][2] ?? -1});
  };
  const L = hand(0), R = hand(1);
  // A foot holds still until t0, lifts, travels in the air and is set down at t1.
  const step = (i, t0, t1, s, f, toe = 0) => {
    const d = t1-t0, track = feet[i], was = track.at(-1)[1];
    const up = 4.5 + Math.max(0, footU(toe)-A);
    key(track, t0, {});
    key(track, t0+.28*d, {u:was.u+3.5, toe:was.toe*.4});
    key(track, t0+.72*d, {s:(i ? -1 : 1)*s, f, u:A+up, toe:toe*.6});
    key(track, t1, {u:toe ? footU(toe) : A, toe});
  };

  at(0, {shift:0, pf:DIMS.hipF, pu:H, trunk:0, twist:0, headYaw:0, headUp:0});
  for (let i=0;i<2;i++) key(feet[i], 0, {s:(i ? -1 : 1)*DIMS.feetS, f:DIMS.feetF, u:A, toe:0});
  L(0,hang.s,hang.f-6.7,hang.u); R(0,hang.s,hang.f-6.7,hang.u);

  // 起勢: the arms float up to the shoulders, then sink as the knees soften.
  at(1.6, {pu:H-2});
  L(1.6,21,6,88,'down'); R(1.6,21,6,88,'down');
  L(4.2,18,39,127,'down'); R(4.2,18,39,127,'down');
  at(4.8, {pu:H-2.5});
  L(5,18,41,129,'down'); R(5,18,41,129,'down');
  at(7.4, {pu:H-9, pf:4.5, trunk:.06});
  L(7.4,18,24,93,'down'); R(7.4,18,24,93,'down');
  // 抱球 on the right, the weight going there.
  at(10, {shift:-8, pf:5, pu:H-10, twist:-.34, headYaw:-.3});
  L(8.8,4,30,95,'down'); R(8.8,20,24,116,'down');
  L(10,-7,27,95,'under'); R(10,9,27,124,'over');

  // 野馬分鬃: the left foot goes out, the weight follows, the hands part.
  step(0, 10.4, 12.8, 22, 46);
  at(12.8, {shift:-6, pf:14, pu:H-11, twist:-.22});
  L(12.6,-5,29,98,'under'); R(12.6,10,28,120,'over');
  at(16.4, {shift:8, pf:29, pu:H-8, twist:.18, headYaw:.34});
  L(14.6,9,36,113,'under'); R(14.6,14,24,106,'down');
  L(16.6,22,36,129,'face'); R(16.6,21,9,90,'down');
  at(18.4, {shift:9, pf:30, pu:H-8.5});
  L(18.4,23,37,130,'face'); R(18.4,21,8,89,'down');

  // 白鶴亮翅: half a step up behind, sit back, the front foot light on its toe.
  step(1, 19, 21.4, 13, 15);
  at(21.4, {shift:10, pf:31, twist:.05, headYaw:.05});
  L(21.4,14,32,116,'over'); R(21.4,4,30,100,'under');
  at(24.2, {shift:-7, pf:20, pu:H-11, twist:-.16, headYaw:-.1});
  L(24,0,34,121,'over'); R(24,8,28,104,'face');
  step(0, 24.4, 26.8, 11, 30, .45);
  at(28.4, {shift:-9, pf:9, pu:H-8.5, twist:.14, headYaw:.05, trunk:.02, headUp:.02});
  L(26.4,19,30,104,'down'); R(26.4,17,30,136,'face');
  L(28.6,21,15,90,'down'); R(28.6,21,17,166,'wing');
  L(31,21,15,90,'down'); R(31,21,17,167,'wing');
  at(31.6, {pu:H-9.5});

  // 摟膝拗步: the right hand circles to the ear while the left crosses, then he steps and pushes.
  at(33.2, {shift:-9, twist:-.4, headYaw:-.55, headUp:0, trunk:.05});
  L(33.2,2,30,120,'down'); R(33.2,29,13,114);
  step(0, 32.6, 34.8, 22, 46);
  at(34.8, {shift:-6, pf:15, twist:-.25, headYaw:-.1, pu:H-11});
  L(35,-5,30,100,'down'); R(35,25,15,148,'push');
  at(38.8, {shift:8, pf:29, pu:H-8, twist:.24, headYaw:.2});
  L(37,12,32,86,'down'); R(37,18,29,140,'push');
  L(39,24,18,87,'down'); R(39,8,49,128,'push');
  at(40.6, {shift:9, pf:30, pu:H-8.5});
  L(40.6,24,17,87,'down'); R(40.6,8,50,129,'push');

  // Back to a wide, even stance for 雲手.
  step(1, 41, 43.2, 22, 8);
  at(43.2, {shift:8, pf:29, twist:.1});
  at(44.2, {shift:-7, pf:16, pu:H-11, twist:-.2, headYaw:-.2});
  step(0, 43.8, 45.8, 22, 7);
  at(45.8, {shift:-10, pf:6, pu:H-9, twist:-.45, headYaw:-.55, trunk:.03});
  L(43,20,24,104,'under'); R(43,16,36,122,'face');
  // Upper hand travels at the face, lower at the belly; they change over at each side.
  const HIGH = [9,38,129,'face'], LOW = [-5,27,98,'under'];
  R(45.8,...HIGH); L(45.8,...LOW);
  let t = 45.8;
  for (const [end, side] of [[50.6,1],[54.8,-1],[59,1]]) {
    const rising = side > 0 ? L : R, sinking = side > 0 ? R : L;
    // The rising hand passes inside, the sinking one outside.
    rising(t+1.1,2,24,116,'face'); sinking(t+1.1,14,40,112,'face');
    rising(t+2.1,...HIGH); sinking(t+2.1,...LOW);
    at(end, {shift:10*side, twist:.45*side, headYaw:.55*side});
    rising(end,...HIGH); sinking(end,...LOW);
    t = end;
  }

  // 收勢: centre, feet in one at a time, the arms rise once more and settle.
  at(63, {shift:-9, pf:6.5, twist:0, headYaw:0});
  L(62,14,34,118,'down'); R(62,14,34,112,'down');
  step(0, 63, 65, 15, DIMS.feetF);
  at(66.6, {shift:8, pu:H-7});
  L(65,17,38,126,'down'); R(65,17,38,126,'down');
  step(1, 66.6, 68.6, 15, DIMS.feetF);
  at(69.4, {shift:0, pf:DIMS.hipF, pu:H-5, trunk:0});
  L(68,18,27,96,'down'); R(68,18,27,96,'down');
  at(71.2, {pu:H});
  L(70.8,hang.s,hang.f-6.7,hang.u); R(70.8,hang.s,hang.f-6.7,hang.u);
  L(72,hang.s,hang.f-6.7,hang.u); R(72,hang.s,hang.f-6.7,hang.u);
  at(72, {});
  for (const track of feet) key(track, 72, {});
  return {body, feet, hands};
}

let tracks = null;
/** A smooth curve through the keys that rests only where a value turns or is held. */
function sample(keys, t, out) {
  let i = 0;
  while (i < keys.length-2 && t >= keys[i+1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i+1], span = t1-t0;
  const x = span > 0 ? Math.max(0, Math.min(1, (t-t0)/span)) : 1, x2 = x*x, x3 = x2*x;
  const slope = (k, n) => {
    if (k <= 0 || k >= keys.length-1) return 0;
    const p = (keys[k][1][n]-keys[k-1][1][n])/(keys[k][0]-keys[k-1][0] || 1);
    const q = (keys[k+1][1][n]-keys[k][1][n])/(keys[k+1][0]-keys[k][0] || 1);
    return p*q > 0 ? 2*p*q/(p+q) : 0;
  };
  for (const n in b) out[n] = (2*x3-3*x2+1)*a[n] + (x3-2*x2+x)*span*slope(i,n) +
    (-2*x3+3*x2)*b[n] + (x3-x2)*span*slope(i+1,n);
  return out;
}

const now = {}, footNow = [{}, {}], handNow = [{}, {}];
/** Fill `o`, already standing, with the form `move` at `t` seconds. */
export function flowPose(o, move, t) {
  tracks ??= build();
  const time = starts.get(move.id) + Math.max(0, Math.min(move.seconds, t));
  const b = sample(tracks.body, time, now);
  // A slow breath lives under the whole form.
  const ends = Math.min(1, time/3, (total-time)/3);
  const breath = Math.sin(time*2*Math.PI/6) * .45 * Math.max(0, ends);
  o.shift = b.shift; o.pf = b.pf; o.pu = b.pu + breath; o.trunk = b.trunk;
  o.twist = b.twist; o.headYaw = b.headYaw; o.headUp = b.headUp;
  o.kneeOut = .3;
  const cos = Math.cos(b.twist), sin = Math.sin(b.twist);
  for (let i = 0; i < 2; i++) {
    const foot = sample(tracks.feet[i], time, footNow[i]);
    Object.assign(o.feet[i], foot);
    const h = sample(tracks.hands[i], time, handNow[i]), g = o.hands[i];
    // Turned about the waist, then carried with the weight.
    g.s = b.shift + h.s*cos + h.f*sin; g.f = b.pf - h.s*sin + h.f*cos; g.u = h.u + breath;
    g.turn = h.turn;
    g.ds = h.ds*cos + h.df*sin; g.df = -h.ds*sin + h.df*cos; g.du = h.du;
    g.ns = h.ns*cos + h.nf*sin; g.nf = -h.ns*sin + h.nf*cos; g.nu = h.nu;
  }
  return o;
}

const CUES = {
  tcStart:[[.5,'吸氣，兩臂慢慢浮起'],[1,'呼氣，沉肩墜肘，屈膝下坐']],
  tcMane:[[.25,'抱球，重心移到右腿'],[.5,'左腳輕輕邁出，腳下分虛實'],[1,'重心前移，兩手分開']],
  tcCrane:[[.45,'跟半步，重心坐回後腿'],[1,'一手上提一手下按，前腳虛點']],
  tcBrush:[[.3,'轉腰，右手收到耳旁'],[1,'邁步摟膝，推掌由腰發力']],
  tcCloud:[[1,'以腰帶手，重心左右緩緩移動']],
  tcClose:[[.6,'收腳還原'],[1,'呼氣，氣沉丹田']]
};
export function flowCue(move, t) {
  const p = Math.max(0, Math.min(1, t/move.seconds));
  return CUES[move.id].find(([until]) => p <= until)[1];
}

// ---- 瑜伽: six calm poses, written the same way as the tracks above. Each pose starts and ends
// standing, so any of them can be chosen on its own. Honest simplifications: the feet cannot turn
// out, so the warrior is the high-lunge form; the tree foot rests on the inner calf, never the knee;
// cat-cow and child's pose are done with the toes tucked, which keeps both shoes planted.
export const YOGA = [
  {id:'yoMountain',name:'山式',en:'Mountain',seconds:16},
  {id:'yoFold',name:'站姿前彎',en:'Standing forward fold',seconds:16},
  {id:'yoHalf',name:'半前彎',en:'Half lift',seconds:14},
  {id:'yoWarrior',name:'戰士一（高弓步）',en:'Warrior one',seconds:28},
  {id:'yoTree',name:'樹式',en:'Tree',seconds:28},
  {id:'yoFloor',name:'貓牛與嬰兒式',en:'Cat-cow and child',seconds:56}
];
const yogaStarts = new Map();
{ let at = 0; for (const m of YOGA) { yogaStarts.set(m.id, at); at += m.seconds; } }
export const isYoga = id => yogaStarts.has(id);
// Floor work, in yoFloor's own seconds: going down from DOWN, coming back up from UP to STOOD.
const DOWN = 1, UP = 45, STOOD = 53, RESTING = 26;
const KNEEL = {f:65, u:36};   // hip sockets over the knees on all fours

function buildYoga() {
  const H = DIMS.hipU, A = DIMS.ankle, hang = DIMS.handHang, P = DIMS.palmU;
  const rest = () => ({body:[], feet:[[],[]], hands:[[],[]]});
  const put = (track, t, own) => {
    const same = track.find(k => k[0] === t);
    if (same) Object.assign(same.own, own); else track.push(Object.assign([t], {own:{...own}}));
  };
  const sets = {};
  for (const m of YOGA) {
    const set = sets[m.id] = rest();
    const at = (t, v) => put(set.body, t, v);
    at(0, {shift:0, pf:DIMS.hipF, pu:H, trunk:0, headUp:0, spineBend:0, kneeOut:.12});
    for (let i=0;i<2;i++) {
      put(set.feet[i], 0, {s:(i?-1:1)*DIMS.feetS, f:DIMS.feetF, u:A, toe:0, pin:0});
      put(set.hands[i], 0, {s:(i?-1:1)*hang.s, f:hang.f-6.7, u:hang.u, turn:0, ds:0, df:1, du:0, ns:0, nf:0, nu:-1, floor:0});
    }
  }
  const both = (set, t, s, f, u, more = {}) => {
    for (let i=0;i<2;i++) { const side = i?-1:1;
      put(set.hands[i], t, {turn:0, floor:0, ...more, s:side*s, f, u, ...(more.ds != null ? {ds:side*more.ds} : {}), ...(more.ns != null ? {ns:side*more.ns} : {})});
    }
  };
  const hangAt = (set, t) => both(set, t, hang.s, hang.f-6.7, hang.u);
  // Palms together in front of the chest, and pressed up over the head.
  const pray = {turn:1, ds:0, df:.25, du:1, ns:-1, nf:0, nu:0};
  const reachUp = {turn:1, ds:0, df:0, du:1, ns:-1, nf:0, nu:0};
  const open = {turn:1, ds:1, df:0, du:0, ns:0, nf:1, nu:0};
  const feet = (set, i, t, v) => put(set.feet[i], t, v);
  const toePlant = toe => ({toe, pin:1, u:toe ? footU(toe) : A, f:DIMS.feetF + 19*(1-Math.cos(toe)) + 6.3*Math.sin(toe)});

  let y = sets.yoMountain;   // breathe the arms up through the sides, stand tall, down to the heart
  hangAt(y,1.5); both(y,3.5,62,6,132,open); both(y,6,13,8,194,reachUp); both(y,9,13,8,195,reachUp);
  both(y,12,4,26,122,pray); both(y,13.6,4,26,122,pray); hangAt(y,16);
  put(y.body,3.5,{}); put(y.body,6,{headUp:.14, spineBend:-.1, pu:H+.2}); put(y.body,9,{headUp:.18, spineBend:-.14});
  put(y.body,12,{headUp:0, spineBend:0, pu:H}); put(y.body,16,{});

  y = sets.yoFold;
  hangAt(y,1); put(y.body,1,{});
  put(y.body,3.5,{trunk:.9, pf:DIMS.hipF-9, pu:H-2.5, spineBend:.25, headUp:0}); both(y,3.5,24,38,70);
  put(y.body,6.5,{trunk:1.75, pf:DIMS.hipF-14, pu:H-7, spineBend:.75, headUp:-.15}); both(y,6.5,15,30,19);
  put(y.body,9,{trunk:1.86, spineBend:.85, pu:H-7.5}); both(y,9,14,27,13);
  put(y.body,11.5,{trunk:1.86, spineBend:.85, pu:H-7.5}); both(y,11.5,14,27,13);
  put(y.body,14,{trunk:.8, pf:DIMS.hipF-8, pu:H-3, spineBend:.45, headUp:-.1}); both(y,14,22,32,62);
  put(y.body,16,{trunk:0, pf:DIMS.hipF, pu:H, spineBend:0, headUp:0}); hangAt(y,16);

  y = sets.yoHalf;   // down to the fold, lift half way with a long flat back, fold again
  put(y.body,.8,{}); hangAt(y,.8);
  put(y.body,2.1,{trunk:.9, pf:DIMS.hipF-9, pu:H-2.5, spineBend:.25}); both(y,2.1,24,38,70);
  put(y.body,3.5,{trunk:1.75, pf:DIMS.hipF-14, pu:H-7, spineBend:.75, headUp:-.1}); both(y,3.5,15,29,20);
  put(y.body,6,{trunk:1.38, pf:DIMS.hipF-14, pu:H-4, spineBend:-.2, headUp:.3}); both(y,6,13,17,46);
  put(y.body,9.5,{trunk:1.36, spineBend:-.22, headUp:.32}); both(y,9.5,13,17,46);
  put(y.body,11.5,{trunk:1.75, pu:H-7, spineBend:.7, headUp:-.1}); both(y,11.5,15,29,20);
  put(y.body,12.75,{trunk:.9, pf:DIMS.hipF-9, pu:H-2.5, spineBend:.25}); both(y,12.75,24,38,70);
  put(y.body,14,{trunk:0, pf:DIMS.hipF, pu:H, spineBend:0, headUp:0}); hangAt(y,14);

  y = sets.yoWarrior;
  // The stance: the front foot steps out and the other slides back onto its ball, the heel up.
  const AHEAD = DIMS.feetF + 56, BACK = .55, BEHIND = DIMS.feetF - 30, backHome = toePlant(0);
  const behind = {toe:BACK, pin:0, u:footU(BACK), f:BEHIND}, carried = {toe:BACK*.5, pin:0, u:footU(BACK*.5)+9, f:DIMS.feetF-13};
  for (const [i, t0] of [[0,0],[1,14]]) {
    const other = 1-i, side = i?-1:1;
    // Weight onto the other leg, a long step forward, the other foot back, sink, arms up; then home the same way.
    put(y.body,t0+1,{shift:-side*7, pu:H-2, pf:DIMS.hipF, trunk:0, spineBend:0, headUp:0});
    feet(y,i,t0+1,{f:DIMS.feetF, u:A, pin:0}); feet(y,i,t0+2,{f:DIMS.feetF+30, u:A+10}); feet(y,i,t0+3.2,{f:AHEAD, u:A});
    feet(y,i,t0+10.8,{f:AHEAD, u:A}); feet(y,i,t0+11.2,{f:DIMS.feetF+48, u:A+8}); feet(y,i,t0+12,{f:DIMS.feetF+30, u:A+10}); feet(y,i,t0+13.2,{f:DIMS.feetF, u:A});
    feet(y,other,t0+3.3,backHome); feet(y,other,t0+4,carried); feet(y,other,t0+4.8,behind);
    feet(y,other,t0+9.4,behind); feet(y,other,t0+10.1,carried); feet(y,other,t0+10.8,backHome);
    hangAt(y,t0+1.5);
    put(y.body,t0+3.4,{shift:0, pf:DIMS.hipF+20, pu:H-10, trunk:.08});
    both(y,t0+3.6,30,26,120);
    put(y.body,t0+5.4,{pf:DIMS.hipF+25, pu:H-22, trunk:0, spineBend:-.12, headUp:.1});
    both(y,t0+5.6,13,DIMS.hipF+33,166,reachUp);
    put(y.body,t0+8.8,{pf:DIMS.hipF+26, pu:H-23, spineBend:-.16, headUp:.12});
    both(y,t0+8.8,13,DIMS.hipF+33,166,reachUp);
    both(y,t0+10.3,32,DIMS.hipF+28,116);
    put(y.body,t0+10.3,{pf:DIMS.hipF+20, pu:H-10, spineBend:0, headUp:0});
    put(y.body,t0+10.9,{pf:DIMS.hipF+20, pu:H-10});
    put(y.body,t0+12,{shift:-side*7, pf:DIMS.hipF+4, pu:H-3});
    hangAt(y,t0+12.6);
    put(y.body,t0+14,{shift:0, pf:DIMS.hipF, pu:H, trunk:0});
  }

  y = sets.yoTree;
  for (const [i, t0] of [[0,0],[1,14]]) {
    const side = i?-1:1;
    const home = {s:side*DIMS.feetS, f:DIMS.feetF, u:A, toe:0};
    const perch = {s:-side*11, f:DIMS.feetF+3, u:30, toe:.55};   // against the inside of the standing calf
    put(y.body,t0+1.6,{shift:-side*12, pu:H-.5, kneeOut:.12});
    put(y.body,t0+4,{shift:-side*13, kneeOut:1.3});
    feet(y,i,t0+1.6,home); feet(y,i,t0+2.6,{s:side*9, f:DIMS.feetF+2, u:18, toe:.4});
    feet(y,i,t0+4,perch); feet(y,i,t0+10.4,perch);
    feet(y,i,t0+11.6,{s:side*9, f:DIMS.feetF+2, u:18, toe:.4}); feet(y,i,t0+12.6,home);
    hangAt(y,t0+2); both(y,t0+4.5,4,26,122,pray); both(y,t0+6,4,26,123,pray);
    both(y,t0+7.8,11,9,193,reachUp); both(y,t0+9.2,11,9,194,reachUp); both(y,t0+10.6,4,26,122,pray);
    hangAt(y,t0+13);
    put(y.body,t0+7.8,{headUp:.06}); put(y.body,t0+10.4,{shift:-side*13, kneeOut:1.3, headUp:0});
    put(y.body,t0+12.6,{shift:-side*10, kneeOut:.12});
    put(y.body,t0+14,{shift:0, pu:H});
  }

  y = sets.yoFloor;
  const flat = {turn:1, ds:0, df:1, du:0, ns:0, nf:0, nu:-1, floor:1};
  const palms = (t, f, lift = [0,0], s = 18) => { for (let i=0;i<2;i++) put(y.hands[i], t, {...flat, s:(i?-1:1)*s, f, u:P+lift[i]}); };
  const body = (t, v) => put(y.body, t, v);
  const toes = (t, toe) => { for (let i=0;i<2;i++) feet(y,i,t,toePlant(toe)); };
  body(DOWN,{}); hangAt(y,DOWN); toes(DOWN,0);
  body(DOWN+2.4,{trunk:1.5, pf:DIMS.hipF-12, pu:H-26, spineBend:.6, headUp:-.1, kneeOut:.1}); both(y,DOWN+2.4,17,38,26);
  body(DOWN+4,{trunk:1.5, pf:10, pu:34, spineBend:.45, headUp:0, kneeOut:.06}); palms(DOWN+4,60); toes(DOWN+4,.7);
  body(DOWN+5.2,{trunk:1.4, pf:38, pu:36, spineBend:.2}); toes(DOWN+5.2,1);
  palms(DOWN+4.7,78,[6,0]); palms(DOWN+5.4,93,[0,0]); palms(DOWN+6.1,107,[0,6]); palms(DOWN+6.8,119);
  body(DOWN+7,{trunk:1.27, pf:KNEEL.f, pu:KNEEL.u, spineBend:0, headUp:.05});
  // Cat and cow, three slow rounds.
  let t = DOWN+7;
  for (let n=0;n<3;n++) {
    body(t+2.6,{spineBend:-.4, headUp:.6, trunk:1.27, pf:KNEEL.f, pu:KNEEL.u});
    body(t+5.4,{spineBend:.8, headUp:-.55});
    t += 5.6;
  }
  body(t+1,{spineBend:0, headUp:0}); palms(t+1,119);
  // Child's pose: the seat goes back over the heels, the arms stay long.
  body(t+4,{pf:41, pu:22, trunk:1.71, spineBend:.45, headUp:-.05}); palms(t+4,145,[0,0],15);
  body(UP-2,{pf:40, pu:21.5, trunk:1.72, spineBend:.5, headUp:-.05}); palms(UP-2,145,[0,0],15);
  body(UP,{pf:KNEEL.f, pu:KNEEL.u, trunk:1.27, spineBend:0, headUp:.05}); palms(UP,119);
  palms(UP+.7,107,[6,0]); palms(UP+1.4,93); palms(UP+2.1,78,[0,6]); palms(UP+2.8,60);
  body(UP+1.6,{pf:40, pu:36, trunk:1.4, spineBend:.25}); toes(UP+1.6,1);
  body(UP+3,{pf:10, pu:34, trunk:1.5, spineBend:.45}); toes(UP+3,.7);
  body(UP+4.6,{pf:DIMS.hipF-12, pu:H-26, trunk:1.4, spineBend:.6, kneeOut:.1, headUp:-.1}); both(y,UP+4.6,17,38,28); toes(UP+4.6,0);
  body(UP+6.4,{pf:DIMS.hipF-9, pu:H-6, trunk:.7, spineBend:.45}); both(y,UP+6.4,22,32,66);
  body(STOOD,{pf:DIMS.hipF, pu:H, trunk:0, spineBend:0, headUp:0, kneeOut:.12}); hangAt(y,STOOD);

  for (const m of YOGA) {
    const set = sets[m.id];
    for (const track of [set.body, ...set.feet, ...set.hands]) {
      // Keys were written part by part: in time order, each one carries on what it leaves out.
      track.sort((a,b) => a[0]-b[0]);
      let held = {};
      for (let k=0;k<track.length;k++) { held = {...held, ...track[k].own}; track[k] = [track[k][0], held]; }
      if (track.at(-1)[0] < m.seconds) track.push([m.seconds, held]);
    }
  }
  return sets;
}

let yoga = null;
const yogaBody = {}, yogaFoot = [{}, {}], yogaHand = [{}, {}];
const palmEase=x=>{ x=Math.max(0,Math.min(1,x)); return x*x*(3-2*x); };
// A planted palm cannot slide with the body's interpolation. Lift it before
// translating, then lower it at the new location.
function yogaPalm(keys, time, out) {
  sample(keys, time, out);
  let i=0;
  while(i<keys.length-2 && time>=keys[i+1][0]) i++;
  const [t0,a]=keys[i], [t1,b]=keys[i+1];
  if(a.floor!==1 || b.floor!==1 || (a.s===b.s && a.f===b.f)) return out;
  const t=Math.max(0,Math.min(1,(time-t0)/(t1-t0)));
  const travel=palmEase((t-.2)/.6);
  out.s=a.s+(b.s-a.s)*travel;
  out.f=a.f+(b.f-a.f)*travel;
  out.u=a.u+(b.u-a.u)*palmEase(t)+7*Math.min(palmEase(t/.2),palmEase((1-t)/.2));
  return out;
}
/** Fill `o`, already standing, with the yoga pose `move` at `t` seconds. */
export function yogaPose(o, move, t) {
  yoga ??= buildYoga();
  const set = yoga[move.id], time = Math.max(0, Math.min(move.seconds, t));
  const b = sample(set.body, time, yogaBody);
  const breath = Math.sin(time*2*Math.PI/6) * .3 * Math.max(0, Math.min(1, time/2, (move.seconds-time)/2));
  o.shift = b.shift; o.pf = b.pf; o.pu = b.pu + breath; o.trunk = b.trunk; o.headUp = b.headUp;
  o.spineBend = b.spineBend; o.kneeOut = b.kneeOut;
  o.wind = move.id === 'yoWarrior' ? 1 : 0;   // palms turn up the anatomical way (avatar_rig windPalm)
  for (let i=0;i<2;i++) {
    const {pin, ...foot} = sample(set.feet[i], time, yogaFoot[i]);
    // On its toes the shoe rolls about the tip: height and place follow from the pitch alone.
    if (pin > .5) { foot.u = footU(foot.toe); foot.f = DIMS.feetF + 19*(1-Math.cos(foot.toe)) + 6.3*Math.sin(foot.toe); }
    else foot.u = Math.max(foot.u, footU(foot.toe));
    Object.assign(o.feet[i], foot);
    const h = yogaPalm(set.hands[i], time, yogaHand[i]), g = o.hands[i];
    Object.assign(g, h);
    g.s += b.shift * (1 - h.floor); g.u += breath * (1 - h.floor);
  }
  return o;
}
/** The shortest natural way off the floor from `t` seconds into `move`; null when he is on his feet. Where the
 *  clock itself leads straight up it is run there (`time`); from all fours or a rest he eases into the low crouch
 *  and stands, without replaying the poses in between (`keys`: seconds taken, clock time of the pose reached). */
export function yogaExit(move, t) {
  if (move.id !== 'yoFloor' || t <= DOWN || t >= STOOD) return null;
  const run = (to, pace) => {
    const duration = Math.max(1.5, Math.min(2.2, Math.abs(to-t)/pace));
    return {duration, time:elapsed => t + (to-t)*Math.min(1, elapsed/duration)};
  };
  const crouch = DOWN+2.4;
  if (t <= crouch) return run(DOWN, 1.6);
  if (t >= UP+2.8) return run(STOOD, 3);
  // Sitting back on his heels (child's pose) he comes forward to all fours first.
  const keys = t > RESTING && t < UP ? [[.55, DOWN+7], [.9, crouch], [.85, DOWN]] : [[1, crouch], [.9, DOWN]];
  return {duration:keys.reduce((n, [seconds]) => n+seconds, 0), keys};
}

const YOGA_CUES = {
  yoMountain:[[.35,'吸氣，兩臂由身側舉高'],[.6,'腳掌踩穩，身體拉長'],[1,'呼氣，雙手合十收回胸前']],
  yoFold:[[.4,'呼氣，從髖部向前彎'],[.75,'膝蓋微彎，頭和肩放鬆'],[1,'吸氣，一節一節起身']],
  yoHalf:[[.25,'呼氣，向前彎'],[.7,'吸氣，抬半身，背打直，眼看前方'],[1,'呼氣放下，慢慢起身']],
  yoWarrior:[[.12,'重心移穩，一腳向前'],[.34,'前膝彎，雙臂上舉'],[.46,'收腳回來'],[.6,'換邊，向前一步'],[.84,'前膝彎，雙臂上舉'],[1,'收腳回來']],
  yoTree:[[.14,'重心移到一腳'],[.4,'腳掌貼小腿內側，雙手合十'],[.5,'慢慢放下'],[.64,'換另一邊'],[.9,'看著前方一點，穩住呼吸'],[1,'慢慢放下']],
  yoFloor:[[.15,'蹲下，雙手撐地，走到四足跪姿'],[.2,'吸氣，塌腰抬頭（牛式）'],[.25,'呼氣，拱背低頭（貓式）'],[.3,'吸氣，牛式'],[.35,'呼氣，貓式'],[.4,'吸氣，牛式'],[.45,'呼氣，貓式'],
    [.8,'臀部向後坐，手臂伸長，嬰兒式休息'],[1,'吸氣，雙手走回來，慢慢起身']]
};
export function yogaCue(move, t) {
  const p = Math.max(0, Math.min(1, t/move.seconds));
  return YOGA_CUES[move.id].find(([until]) => p <= until)[1];
}
