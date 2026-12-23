// Two calm programmes for the indoor workout: 八段錦 (Baduanjin, the eight
// classic sections in their usual order) and dynamic stretching. Pure maths,
// like avatar_exercise.js, which owns the clock, the steps between stances and
// the standing pose every form starts from.
//
// Honest simplifications of the rig: the fingers do not move (no interlacing,
// no 八字掌, no real fist), 搖頭擺尾 sways the trunk without circling the tail
// bone, and in 攀足 the hands go down as far as the arms reach, not behind the back.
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
const STANCE = {bdjBow:31, bdjSway:31, bdjPunch:29, bdjHeels:8, dynTwist:17, dynSide:19, dynHips:18};

// Key values of one frame: both hands (s to his left, f forward, u up) and the body.
const NAMES = ['ls','lf','lu','rs','rf','ru','pu','pf','shift','trunk','headUp','headYaw','lean','twist','protract','waist'];
function neutral() {
  const h = DIMS.handHang;
  return {ls:h.s,lf:h.f,lu:h.u,rs:-h.s,rf:h.f,ru:h.u,pu:DIMS.hipU,pf:DIMS.hipF,
    shift:0,trunk:0,headUp:0,headYaw:0,lean:0,twist:0,protract:0,waist:0};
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
/** The same frame for the other side. */
function mirror(k) {
  const o = {...k};
  const swap = (a,b,flip) => {
    const x = k[a], y = k[b];
    delete o[a]; delete o[b];
    if (y !== undefined) o[a] = flip ? -y : y;
    if (x !== undefined) o[b] = flip ? -x : x;
  };
  swap('ls','rs',true); swap('lf','rf'); swap('lu','ru');
  for (const n of ['shift','headYaw','lean','twist','waist']) if (o[n] !== undefined) o[n] = -o[n];
  return o;
}

// Each entry: the resting frame of the form and the keys of one repetition on the left.
function baduanjin(id, base) {
  const H = DIMS.hipU;
  if (id === 'bdjSky') {
    const belly = {...both(5,23,90), pu:H-3};
    return [[0,{pu:H-1}],[.14,belly],[.27,{...both(6,33,122),pu:H-1,headUp:.05}],
      [.38,{...both(9,38,156),headUp:.2}],[.5,{...both(8,9,190),headUp:.42}],
      [.62,{...both(8,9,190),headUp:.02}],[.74,{...both(60,4,166),pu:H-.6}],[.86,{...both(62,8,114),pu:H-2}],[1,{pu:H-1}]];
  }
  if (id === 'bdjBow') {
    base.pu = H-9;
    const low = H-16;
    const cross = {...L(-7,32,121), ...R(8,29,119), pu:H-12};
    const draw = {...L(68,12,139), ...R(-27,20,136), pu:low, headYaw:1.15, twist:.1, protract:-3};
    return [[0,{}],[.2,cross],[.42,draw],[.66,draw],[.84,{...L(52,26,112),...R(-44,24,112),pu:H-13,headYaw:.4}],[1,{}]];
  }
  if (id === 'bdjSpleen') {
    const belly = {...both(6,24,95), pu:H-4};
    const press = {...L(16,8,189), ...R(-27,9,83), pu:H-.6, headUp:.06};
    return [[0,{pu:H-2}],[.15,belly],[.3,{...L(16,33,135),...R(-22,20,90),pu:H-2}],
      [.48,press],[.66,press],[.82,{...L(62,6,132),...R(-25,14,89),pu:H-3}],[1,{pu:H-2}]];
  }
  if (id === 'bdjGaze') {
    const back = {...both(31,-6,91), headYaw:1.2, twist:.2, protract:-3.5, pu:H-.6};
    return [[0,{pu:H-2}],[.36,back],[.64,back],[1,{pu:H-2}]];
  }
  if (id === 'bdjSway') {
    base.pu = H-16; base.pf = DIMS.hipF-5; base.trunk = .2;
    Object.assign(base, both(31,19,67));
    const thighs = (d,u) => ({...L(31+d,19,u), ...R(-31+d,19,u)});
    return [[0,{}],
      // 俯身向左，經前方擺到右側，臀部往反方向
      [.22,{trunk:.5,lean:.27,shift:-8,headYaw:.25,pu:H-19,...thighs(8,62)}],
      [.4,{trunk:.62,lean:.1,shift:-3,pu:H-21,headUp:.05,...thighs(3,58)}],
      [.6,{trunk:.62,lean:-.14,shift:5,pu:H-21,headUp:.05,...thighs(-5,58)}],
      [.76,{trunk:.48,lean:-.25,shift:8,headYaw:-.3,pu:H-19,...thighs(-8,63)}],
      [1,{}]];
  }
  if (id === 'bdjToes') {
    const fold = {trunk:1.38, pf:DIMS.hipF-16, pu:H-5, headUp:.4, ...both(15,45,32)};
    return [[0,{}],[.09,{...both(20,34,104)}],[.2,{...both(17,44,162),headUp:.1}],
      [.29,{...both(16,9,190),headUp:.2}],[.4,{...both(13,31,132)}],[.47,{...both(14,26,98),trunk:.1,pf:DIMS.hipF-2}],
      [.555,{...both(15,42,66),trunk:.8,pf:DIMS.hipF-10,pu:H-3,headUp:.25}],
      [.64,fold],[.73,fold],[.86,{trunk:.62,pf:DIMS.hipF-9,pu:H-1.5,...both(17,52,86),headUp:.2}],[1,{}]];
  }
  if (id === 'bdjPunch') {
    base.pu = H-11;
    Object.assign(base, both(22,4,102));
    const punch = {...L(9,59,134), pu:H-14, twist:-.1, headUp:-.02};
    return [[0,{}],[.4,punch],[.62,punch],[1,{}]];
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
    return [[0,{}],[.2,{...L(23,10,86),...R(-64,8,150)}],[.42,over],[.6,over],
      [.82,{...L(23,10,86),...R(-64,8,150)}],[1,{}]];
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
  const wide = STANCE[id];
  if (wide) for (let i=0;i<2;i++) o.feet[i].s = SIDE[i]*wide;
  o.kneeOut = wide > 20 ? .46 : .12;
  for (let i=0;i<2;i++) {
    const h = o.hands[i], n = i ? 'r' : 'l';
    h.s = into[n+'s']; h.f = into[n+'f']; h.u = into[n+'u'];
  }
  o.pu = into.pu; o.pf = into.pf; o.shift = into.shift; o.trunk = into.trunk;
  o.headUp = into.headUp; o.headYaw = into.headYaw; o.lean = into.lean;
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
    // Rise, hold tall, drop quickly onto the heels, a small give in the knees.
    const up = sm(p/.34), down = sm((p-.66)/.1);
    const toe = .42*up*(1-down);
    for (const foot of o.feet) {
      foot.toe = toe;
      foot.u = 6.3*Math.cos(toe) + 19*Math.sin(toe) - 1.55 + (DIMS.ankle-4.75)*(1-up*(1-down));
      foot.f += 19*(1-Math.cos(toe)) + 6.3*Math.sin(toe);
    }
    const rise = o.feet[0].u - DIMS.ankle;
    const give = p > .74 ? Math.sin(Math.PI*clamp((p-.74)/.2,0,1)) : 0;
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
  bdjSway:[[.22,'吸氣，俯身向一側'],[.76,'呼氣，緩緩擺到另一側'],[1,'起身回正']],
  bdjToes:[[.29,'吸氣，兩臂上舉'],[.47,'呼氣，雙掌下按'],[.73,'屈髖，手沿腿往下'],[1,'吸氣，慢慢起身']],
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
