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
