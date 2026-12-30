// Indoor bodyweight workout (R6): the routine timeline and the body targets of each move. Pure maths, no THREE.
//
// Every pose is a handful of targets in the avatar's own frame, in cm: f = forward, s = to his left, u = up from the
// floor. avatar_rig.js turns them into bone transforms with its leg and arm IK (createAvatarGait.exercise and
// createArmReach), so heels, toes and palms stay where the pose puts them. Routine, in a loop:
//   squat x10, push-up x8, jumping jacks x12, lunge x6 per side (alternating), plank 15 s, stretch and rest.
// FPV uses a coached hand walk-out for floor exercises. Short transitions remain available for clip previews.

import { BADUANJIN, DYNAMIC, formPose, formCue, isForm } from './avatar_forms.js';
import { TAICHI, flowPose, flowCue, isFlow, flowsOn, YOGA, isYoga, yogaPose, yogaCue, yogaExit } from './avatar_flow.js';
export { BADUANJIN, DYNAMIC, TAICHI, YOGA };
export const TRANSITION = 0.7;
// Seconds to come out of a slow set when it is stopped.
const EXIT = 1.5;
export const ROUTINE = [
  { id: 'squat', name: '深蹲', en: 'Squat', reps: 10, repTime: 2.6 },
  { id: 'pushup', name: '伏地挺身', en: 'Push-up', reps: 8, repTime: 2.8 },
  { id: 'jacks', name: '開合跳', en: 'Jumping Jacks', reps: 12, repTime: 1.0 },
  { id: 'lunge', name: '弓箭步', en: 'Lunge', reps: 12, repTime: 3.4, perSide: 6 },
  { id: 'plank', name: '平板支撐', en: 'Plank', seconds: 15 },
  { id: 'rest', name: '伸展休息', en: 'Stretch & Rest', seconds: 8 }
];
/** Floor the routine needs in front of and beside the avatar (cm): along the body for push-up and plank, across for jacks. */
export const SPACE = { behind: 35, ahead: 185, half: 50 };

// Measured on the Quaternius "Male Casual" at 170 cm (cm).
export const DIMS = {
  ankle: 4.72,      // ankle joint above the floor with the shoe flat
  leg: 74.8,       // hip socket to ankle, leg straight
  torso: 58.6,      // hip sockets to shoulder joints
  arm: 54.0,        // shoulder to palm bone, arm straight
  shoulderS: 17,    // half the shoulder width
  // Standing tall: hips high enough for a relaxed knee (about 6 deg). `rise` is what the
  // older, bent-kneed stance (77.7) lacked; moving drills give it back once under way.
  rise: 1.55, hipU: 79.25, hipF: 6.7, feetS: 15, feetF: 6.6,
  handHang: { s: 22.3, f: 10, u: 84.4 },
  foot: 12,         // ankle to ball of the foot, for the heel roll
  palmU: 2.8          // palm bone above the floor with the hand flat
};

/** Ankle height at which a shoe pitched `toe` radians (toes down) just touches the floor with its toe tip (sole 6.3 cm below the ankle, tip 19 cm ahead). */
// Below zero the heel, not the forefoot, is the centre of support.
// Fit to the rounded heel of the two in-game shoes up to 0.32 rad.
export const footU = (toe) => toe < 0 ? 4.75 + 1.65 * toe * toe : 6.3 * Math.cos(toe) + 19 * Math.sin(toe) - 1.55;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const cosine = (p) => 0.5 - 0.5 * Math.cos(2 * Math.PI * p);   // 0 at the top of a rep, 1 at the bottom
const mix = (a, b, k) => a + (b - a) * k;

// Per hand, beyond where it is: `turn` 0..1 applies the finger direction (ds, df, du) and palm normal (ns, nf, nu),
// `ew` 0..1 leans the elbow towards (es, ef, eu), `fist` closes the fingers, `thigh` rests the hand above the knee.
export const HAND_SHAPE = ['turn','ds','df','du','ns','nf','nu','ew','es','ef','eu','fist','thigh','thighLift','thighSide'];
const shapeless = h => { for (const k of HAND_SHAPE) h[k] = 0; return h; };
export function makePose() {
  return {
    spineBend: 0, spineSide: 0, spineTwist: 0, gazeUp: 0, headYaw: 0, twist: 0, kneeTap: 0, shrug: 0, protract: 0, armArc: 0, overhead: 0, wind: 0, run: 0, waist: 0, cross: 0, pf: 0, pu: 0, lean: 0, shift: 0, trunk: 0, headUp: 0, kneeOut: 0.12, hop: 0,
    feet: [{ s: 0, f: 0, u: 0, toe: 0 }, { s: 0, f: 0, u: 0, toe: 0 }],
    hands: [shapeless({ s: 0, f: 0, u: 0, floor: 0 }), shapeless({ s: 0, f: 0, u: 0, floor: 0 })]
  };
}
export function copyPose(to, from) {
  to.gazeUp = from.gazeUp ?? 0; to.headYaw = from.headYaw ?? 0; to.twist = from.twist ?? 0;
  to.kneeTap = from.kneeTap ?? 0;
  to.shrug = from.shrug ?? 0; to.protract = from.protract ?? 0;
  to.waist = from.waist ?? 0;
  to.spineBend = from.spineBend ?? 0; to.spineSide = from.spineSide ?? 0; to.spineTwist = from.spineTwist ?? 0;
  to.cross = from.cross ?? 0;
  to.armArc = from.armArc ?? 0;
  to.overhead = from.overhead ?? 0;
  to.wind = from.wind ?? 0;
  to.run = from.run ?? 0;
  to.shift = from.shift ?? 0; to.lean = from.lean ?? 0; to.pf = from.pf; to.pu = from.pu; to.trunk = from.trunk; to.headUp = from.headUp; to.kneeOut = from.kneeOut; to.hop = from.hop;
  for (let i = 0; i < 2; i++) { Object.assign(to.feet[i], from.feet[i]); Object.assign(to.hands[i], from.hands[i]); }
  return to;
}
export function lerpPose(out, a, b, k) {
  out.gazeUp = mix(a.gazeUp ?? 0, b.gazeUp ?? 0, k);
  out.headYaw = mix(a.headYaw ?? 0, b.headYaw ?? 0, k);
  out.twist = mix(a.twist ?? 0, b.twist ?? 0, k);
  out.kneeTap = mix(a.kneeTap ?? 0, b.kneeTap ?? 0, k);
  out.shrug = mix(a.shrug ?? 0, b.shrug ?? 0, k);
  out.protract = mix(a.protract ?? 0, b.protract ?? 0, k);
  out.waist = mix(a.waist ?? 0, b.waist ?? 0, k);
  for (const key of ['spineBend','spineSide','spineTwist']) out[key] = mix(a[key] ?? 0, b[key] ?? 0, k);
  out.cross = mix(a.cross ?? 0, b.cross ?? 0, k);
  out.armArc = mix(a.armArc ?? 0, b.armArc ?? 0, k);
  out.overhead = mix(a.overhead ?? 0, b.overhead ?? 0, k);
  out.wind = mix(a.wind ?? 0, b.wind ?? 0, k);
  out.run = mix(a.run ?? 0, b.run ?? 0, k);
  out.shift = mix(a.shift ?? 0,b.shift ?? 0,k); out.lean = mix(a.lean ?? 0,b.lean ?? 0,k); out.pf = mix(a.pf, b.pf, k); out.pu = mix(a.pu, b.pu, k); out.trunk = mix(a.trunk, b.trunk, k); out.headUp = mix(a.headUp, b.headUp, k);
  out.kneeOut = mix(a.kneeOut, b.kneeOut, k); out.hop = mix(a.hop, b.hop, k);
  for (let i = 0; i < 2; i++) {
    for (const key of ['s', 'f', 'u', 'toe']) out.feet[i][key] = mix(a.feet[i][key], b.feet[i][key], k);
    for (const key of ['s', 'f', 'u', 'floor']) out.hands[i][key] = mix(a.hands[i][key], b.hands[i][key], k);
    for (const key of HAND_SHAPE) out.hands[i][key] = mix(a.hands[i][key] ?? 0, b.hands[i][key] ?? 0, k);
  }
  return out;
}

const SIDE = [1, -1];   // index 0 is his left (+s)
function stand(o) {
  o.gazeUp = o.headYaw = o.twist = o.kneeTap = o.shrug = o.protract = 0;
  o.waist = o.cross = o.armArc = o.overhead = o.run = o.wind = 0;
  o.spineBend = o.spineSide = o.spineTwist = 0;
  o.shift = 0; o.lean = 0; o.pf = DIMS.hipF; o.pu = DIMS.hipU; o.trunk = 0; o.headUp = 0; o.kneeOut = 0.12; o.hop = 0;
  for (let i = 0; i < 2; i++) {
    const f = o.feet[i], h = o.hands[i];
    f.s = SIDE[i] * DIMS.feetS; f.f = DIMS.feetF; f.u = DIMS.ankle; f.toe = 0;
    h.s = SIDE[i] * DIMS.handHang.s; h.f = DIMS.handHang.f; h.u = DIMS.handHang.u; h.floor = 0; shapeless(h);
  }
  return o;
}
export const standPose = () => stand(makePose());

// Shoulder midpoint for a pelvis and trunk lean.
const shoulderOf = (o, out) => { out.f = o.pf + DIMS.torso * Math.sin(o.trunk); out.u = o.pu + DIMS.torso * Math.cos(o.trunk); return out; };
const sh = { f: 0, u: 0 };

function squat(o, p) {
  stand(o);
  // Set the hips back before the descent. Decelerate into a brief bottom
  // hold, stand up a little faster, then finish the rep upright.
  const d = p < .51 ? sm(p / .51) : 1 - sm((p - .55) / .415);
  const hinge = p < .51 ? sm(p / .46) : 1 - sm((p - .55) / .43);
  // The wide squat stance starts a touch lower than standing tall.
  o.pu = DIMS.hipU - .6 - (30.5 + DIMS.rise - .6) * d;
  o.pf = DIMS.hipF - 13.5 * hinge;
  o.trunk = .55 * hinge; o.headUp = .195 * hinge;
  o.kneeOut = .2;
  for (let i = 0; i < 2; i++) { o.feet[i].s = SIDE[i] * (DIMS.feetS + 4); }   // planted wide from the first frame: the shoes never slide
  shoulderOf(o, sh);
  const reach = sm(hinge * 1.25);   // arms swing up in front of the chest as he sinks
  for (let i = 0; i < 2; i++) {
    const h = o.hands[i], hang = DIMS.handHang;
    // Counter-balance: arms reach straight out at chest height, shoulder width apart, well clear of the face.
    h.s = mix(SIDE[i] * hang.s, SIDE[i] * 14, reach);
    // Nearly straight (about 40 deg at the elbow), not folded in front of the belly.
    h.f = mix(hang.f, sh.f + 49, reach);
    h.u = mix(hang.u, sh.u - 13, reach);
  }
  return o;
}

// Straight line ankle - hip - shoulder at shoulder height `S`; hands planted on the floor under the top-of-rep shoulders.
const LINE = DIMS.leg + DIMS.torso;
const PLANK_TOE = 1.0, PLANK_ANKLE = 6.3 * Math.cos(PLANK_TOE) + 19 * Math.sin(PLANK_TOE) - 1.55;
// The loaded forearms sit under the shoulders. Allow the shoulders
// to travel a little forward as the elbows fold back along the ribs.
const TOP_S = DIMS.palmU + DIMS.arm * .954;
const PALM_S = DIMS.shoulderS + 6.4;
// Rock forward from the toes as the upper arms move behind the palms.
// Set the toe anchor at entry so neither endpoint slides during a rep.
const PLANK_FOOT_F = DIMS.feetF + 7.5;
const PLANK_HAND_F = PLANK_FOOT_F + Math.sqrt(LINE ** 2 - (TOP_S - PLANK_ANKLE) ** 2) - 9;
function lineAt(o, S) {
  stand(o);
  const alpha = Math.asin(clamp((S - PLANK_ANKLE) / LINE, -0.3, 0.9));
  const ankleF = PLANK_FOOT_F;
  o.trunk = Math.PI / 2 - alpha;
  o.pf = ankleF + DIMS.leg * Math.cos(alpha); o.pu = PLANK_ANKLE + DIMS.leg * Math.sin(alpha);
  // Once both palms support the body, keep the neck in the trunk
  // line. Reserve a small forward glance without lifting the chin.
  o.headUp = .055; o.kneeOut = 0;
  const toe = PLANK_TOE;
  for (let i = 0; i < 2; i++) {
    const f = o.feet[i], h = o.hands[i];
    f.s = SIDE[i] * 9; f.f = ankleF; f.u = PLANK_ANKLE; f.toe = toe;
    h.s = SIDE[i] * PALM_S; h.f = PLANK_HAND_F; h.u = DIMS.palmU; h.floor = 1;
  }
  return o;
}
function pushup(o, p) { return lineAt(o, TOP_S - 22 * cosine(p)); }
function plank(o, t) { return lineAt(o, TOP_S - 0.35 * (0.5 - 0.5 * Math.cos(t * 1.3))); }

function jacks(o, p) {
  stand(o);
  const open = cosine(p);   // 0 closed, 1 open at half time
  // Each half second has a gathering bend, a 220 ms ballistic hop
  // and a soft catch. The feet open / close only during flight. Land
  // with soft knees, not in a half squat, and let them lengthen in the
  // air (the extra lift has no velocity at take-off or touchdown).
  const t = p % .5, air = .22, start = (.5 - air) * .5;
  const flight = clamp((t - start) / air, 0, 1);
  const spread = p < .5 ? sm(flight) : 1 - sm(flight);
  const hop = .5 * 981 * air * air * flight * (1 - flight);
  // Match the pelvis velocity on both sides of take-off / touchdown.
  // The shoe stops on contact while knees and hips continue to flex.
  const support = clamp(Math.min(t, .5 - t) / start, 0, 1);
  const load = 1 - sm(support);
  const catchDepth = 4.2 * load + .5 * 981 * air * start * support ** 2 * (1 - support);
  const stretch = 1.5 * Math.sin(Math.PI * flight) ** 2;
  o.pu = DIMS.hipU - .6 + hop + stretch - 4.2 * spread - catchDepth;
  o.pf = DIMS.hipF - 2.2 * load;
  o.trunk = .095 * load; o.headUp = .06 * load;
  o.hop = hop;
  shoulderOf(o, sh);
  for (let i = 0; i < 2; i++) {
    const f = o.feet[i], h = o.hands[i];
    f.s = SIDE[i] * mix(10, 36, spread); f.u = DIMS.ankle + hop;
    // the arm swings through the frontal plane from hanging to overhead
    const a = open * Math.PI * 0.97, r = DIMS.arm * 0.97;
    h.s = SIDE[i] * (DIMS.shoulderS + r * Math.sin(a)); h.u = sh.u - r * Math.cos(a); h.f = sh.f + 1;
  }
  return o;
}

// Roll over a fixed toe, including the offset from ankle to the shoe
// sole. Moving just the ankle up would drag the toe back during lift.
function plantToe(foot, toe) {
  foot.toe = toe;
  foot.u = footU(toe);
  foot.f = DIMS.feetF + 19 * (1 - Math.cos(toe)) + 6.3 * Math.sin(toe);
}

// A real split stance (owner 12/21): ~82 cm stride, the rear heel high on the
// toes, the rear thigh near vertical and its knee a hand's width off the floor.
const STEP = 82, FRONT_HIP = 28, REAR_TOE = 1;
function lunge(o, p, front) {
  stand(o);
  const rear = 1 - front;
  // Transfer onto the trail leg before stepping out. Settle over the
  // planted front foot, then reverse that sequence to step back.
  const clock = Math.min(p, 1 - p);
  const step = sm((clock - .035) / .245);
  const lift = Math.sin(Math.PI * step);
  const depth = sm((clock - .25) / .22);
  const stride = .68 * step + .32 * depth;
  o.pf = DIMS.hipF + (STEP - FRONT_HIP) * stride;
  o.pu = DIMS.hipU - (14 + DIMS.rise) * step - 14 * depth;
  o.shift = SIDE[rear] * 5 * sm(clock / .1) * (1 - sm((clock - .17) / .18));
  o.trunk = .065 * stride; o.headUp = .04 * stride; o.kneeOut = .08;
  const F = o.feet[front], R = o.feet[rear];
  F.f = DIMS.feetF + STEP * step; F.u = DIMS.ankle + 11 * lift;
  F.s = SIDE[front] * (DIMS.feetS - 4);
  R.s = SIDE[rear] * (DIMS.feetS - 4);
  plantToe(R, REAR_TOE * stride);
  shoulderOf(o, sh);
  const hold = sm(clock / .3);   // from the clock: eased twice over, the hands were flung
  // Arms as in a stride (owner 12/29: the elbows stuck out): folded, close to the ribs, loose fists,
  // the arm opposite the front knee forward.
  o.run = sm(hold * 1.25);
  for (let i = 0; i < 2; i++) {
    const h = o.hands[i], hang = DIMS.handHang, arc = (i === front ? -.42 : .5) * hold, fore = mix(-1.35, arc + .12, hold), on = hold;   // the forearm folds up from hanging, not along a chord through the elbow
    h.s = mix(SIDE[i] * hang.s, SIDE[i] * 18.5 + o.shift * .7, on);
    h.f = mix(hang.f, sh.f + 25.5 * Math.sin(arc) + 28.1 * Math.cos(fore), on);
    h.u = mix(hang.u, sh.u - 25.5 * Math.cos(arc) + 28.1 * Math.sin(fore), on);
  }
  return o;
}

function rest(o, t, total) {
  stand(o);
  // Raise the arms around the shoulders. The straight chord from hip
  // to overhead passed directly through the shoulder joint at mid-lift.
  const up = sm(Math.min(t, total - t) / 1.6);
  const angle = 2.98 * up, reach = Math.sin(angle);
  o.trunk = -.045 * up; o.headUp = .055 * up;
  shoulderOf(o, sh);
  for (let i = 0; i < 2; i++) {
    const h = o.hands[i];
    h.s += SIDE[i] * (7 * reach - 4.1 * up);
    h.f = sh.f + 49.5 * reach + (DIMS.handHang.f - DIMS.hipF) * (1 - up);
    h.u = sh.u - 51.2 * Math.cos(angle) - 2.3 * (1 - up) + 2.7 * reach + .6 * Math.sin(t * 1.55) * up;
  }
  return o;
}

// The default six-move timeline remains available to existing consumers.
// The original routines keep their own durations. Each paired stretch has a neutral
// interval at the change of side, including when tapped mid-repetition.
export const FITNESS = [
  ...ROUTINE.slice(0,-1),
  {id:'march',name:'原地抬膝',en:'High knees',reps:16,perSide:8,repTime:1.6},
  {id:'heelRaise',name:'站姿提踵',en:'Heel raises',reps:10,repTime:2.4},
  ROUTINE.at(-1)
];
// Optional six minutes of movement, independent of both the strength
// circuit and the jog clock. Alternating reps count each contact once.
// Sequence: NHS "How to warm up before exercising" (no external assets).
// Space in the furnished room is limited, so the march stays in place.
export const WARMUP = [
  {id:'warmMarch',name:'輕鬆踏步',en:'Easy march',reps:270,repTime:2/3},
  {id:'heelDig',name:'腳跟點地',en:'Heel digs',reps:60,repTime:1},
  {id:'kneeTouch',name:'對側碰膝',en:'Knee taps',reps:30,repTime:1},
  {id:'shoulderRoll',name:'肩膀繞環',en:'Shoulder rolls',reps:20,repTime:3},
  {id:'kneeBend',name:'淺屈膝',en:'Knee bends',reps:10,repTime:3}
];
export const STRETCH = [
  {id:'reach',name:'向上伸展',en:'Overhead reach',seconds:12},
  {id:'sideReach',name:'體側伸展',en:'Side bend',seconds:24,paired:true},
  {id:'shoulder',name:'肩後側拉伸',en:'Cross-body',seconds:24,paired:true},
  {id:'chest',name:'開胸伸展',en:'Chest opener',seconds:14},
  {id:'hinge',name:'腿後側伸展',en:'Hip hinge',seconds:18},
  {id:'calf',name:'小腿伸展',en:'Calf stretch',seconds:28,paired:true}
];
// A separate block so a two-minute full-body stretch still fits its slot.
// For paired moves "side" means the side being stretched, not the bent knee.
export const MOBILITY = [
  {id:'upperBack',name:'上背前伸',en:'Upper back',seconds:18},
  {id:'triceps',name:'手臂後側伸展',en:'Triceps',seconds:32,paired:true},
  {id:'adductor',name:'大腿內側伸展',en:'Adductors',seconds:32,paired:true},
  {id:'hipFront',name:'髖前側伸展',en:'Hip flexors',seconds:32,paired:true}
];
const isStretch=plan=>plan===STRETCH||plan===MOBILITY;
// Training by area: existing moves with more repeats, done once, four to six minutes.
const pick=(id,more)=>({...[...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC].find(m=>m.id===id),...more});
const legReps={reps:32,perSide:16};
export const AREAS={
  legs:{name:'腿部',moves:[pick('squat',{reps:20}),pick('lunge',{reps:20,perSide:10}),pick('heelRaise',{reps:20}),pick('march',legReps),pick('calf'),pick('adductor')]},
  core:{name:'核心',moves:[pick('plank',{seconds:30}),pick('kneeTouch',{reps:40}),pick('march',legReps),pick('dynTwist',{reps:16}),pick('dynKnees',{reps:12}),pick('dynSide',{reps:8})]},
  upper:{name:'上半身',moves:[pick('pushup',{reps:12}),pick('dynCircles',{reps:16}),pick('dynChest',{reps:16}),pick('bdjPunch',{reps:8}),pick('upperBack',{seconds:30}),pick('triceps')]},
  neck:{name:'肩頸',en:'Neck & shoulders',moves:[pick('shoulderRoll'),pick('bdjGaze',{reps:6}),pick('bdjSky'),pick('upperBack',{seconds:30}),pick('shoulder',{seconds:32}),pick('chest',{seconds:30})]},
  stretch:{name:'伸展',en:'Stretch',moves:[pick('reach',{seconds:36}),pick('sideReach',{seconds:56}),pick('shoulder',{seconds:56}),pick('chest',{seconds:36}),pick('hinge',{seconds:44}),pick('calf',{seconds:56})]}
};
Object.assign(AREAS.upper,{en:'Upper body'});
Object.assign(AREAS.core,{en:'Core'});
Object.assign(AREAS.legs,{en:'Lower body'});
// The four training choices shown in the workout panel. Keep neck available
// to existing voice commands and saved selections.
export const TRAINING_AREAS=['upper','core','legs','stretch'];
/** Map the demonstrated phase to the audio scheduler's beat clock.
 * A repetition has a lowering and a rising cue. Timed holds use a steady
 * one-second cue. Playback rate changes the wall-clock interval as well.
 */
export function workoutPulse(state, move) {
  if (!state?.active || state.ending || state.preparing || state.playback?.paused ||
      state.program==='jog' || !move || !Number.isFinite(state.seconds) || state.seconds<=0) return null;
  const rate=state.playback?.rate || 1;
  const interval=(move.repTime ? move.repTime/2 : 1)/rate;
  const total=60/interval, seconds=state.seconds/rate;
  return {program:'jog',active:true,seconds,total,count:Math.floor(seconds/interval+1e-9)};
}
const areaOf=plan=>Object.keys(AREAS).find(key=>AREAS[key].moves===plan)??null;
const isCalm=plan=>plan===BADUANJIN||plan===DYNAMIC||plan===TAICHI||plan===YOGA;
// One beat is one footfall, not a complete left/right stride. After the
// stand-in transition the first swing is left, landing at t=1/3 s.
const SPM=180;
const JOG=[{id:'jog',name:'原地超慢跑',en:'180 steps/min',seconds:Infinity}];
const programs=new Map([['baduanjin-set',BADUANJIN],['dynamic-set',DYNAMIC],['taichi-set',TAICHI],['yoga-set',YOGA],['fitness-set',FITNESS],['warmup-set',WARMUP],['stretch-set',STRETCH],['mobility-set',MOBILITY],['jog-set',JOG],...Object.entries(AREAS).map(([key,a])=>[key==='stretch'?'stretch-area-set':key+'-set',a.moves])]);
// The timed option is independent of the open-ended jog and manual sets.
const COOL=[{id:'easeMarch',name:'緩和踏步',en:'Cool down',reps:450,repTime:2/3}];
const blocks=[WARMUP,JOG,COOL,STRETCH];
const blockNames=['暖身','超慢跑','緩和','拉筋'];
const beatAt=t=>t*(SPM/60)+1e-9;
function jog(o,t){
  stand(o);
  // Keep the landing clock exact. Weight passes through centre on each
  // beat, then follows a smooth arc over the opposite, supporting shoe.
  const beat=beatAt(t), phase=beat%1, stride=Math.PI*beat;
  const swing=Math.floor(beat)%2;
  const rise=Math.sin(Math.PI*phase)**2;
  const breath=Math.sin(t*1.85);
  const back=Math.sin(stride-.24);
  o.run=1;
  // Soft supporting knee; the planted ball of the foot does not move.
  o.pu+=1.30-DIMS.rise-1.7*rise;
  // Hips over the toes: lean from the ankles.
  o.pf+=4.2;
  o.shift=-2.35*Math.sin(stride);
  o.trunk=.085+.003*rise;
  o.kneeOut=.035;
  shoulderOf(o,sh);
  for(let i=0;i<2;i++){
    const foot=o.feet[i],hand=o.hands[i];
    foot.s=SIDE[i]*10;
    foot.f-=1.5;
    if(i===swing){
      // Heel first, under the hip, down on the beat. Never slide the grounded shoe.
      foot.toe=.34*rise*(1.13-phase);
      foot.u=footU(foot.toe)+5*rise;
      foot.f-=(5+4*Math.sin(2*Math.PI*phase))*rise;
    }
    // Arc about the shoulder, with the opposite knee; elbows drawn back past the ribs.
    const swingArm=-SIDE[i]*(.42+.015*breath)*back, arc=swingArm-.46;
    const fore=arc+.33+.045*SIDE[i]*Math.cos(stride-.24);
    hand.s=SIDE[i]*(18.8-4.9*swingArm)+o.shift*.7;
    hand.f=sh.f+25.5*Math.sin(arc)+28.1*Math.cos(fore);
    hand.u=sh.u-25.5*Math.cos(arc)+28.1*Math.sin(fore)+.48*breath;
  }
  return o;
}
const cuePairs={
  squat:['髖部向後坐','穩穩站起'],
  pushup:['屈肘下降','推地撐起'],
  jacks:['雙腳打開','雙腳併回'],
  lunge:['跨步下沉','推回站姿'],
  plank:['保持軀幹穩定','自然呼吸'],
  march:['抬膝，對側擺臂','輕輕落腳'],
  heelRaise:['腳跟提起','慢慢放下'],
  rest:['向上延伸','放鬆肩膀'],
};
const stretchTips={reach:'雙手向上延伸',sideReach:'手臂越過頭頂',shoulder:'手臂橫過胸前',
  chest:'肩膀向後打開',hinge:'從髖部前傾',calf:'後腳跟貼地',
  upperBack:'雙手向前伸，肩膀放鬆',triceps:'手肘向上，手掌往後',
  adductor:'兩腳踩穩',hipFront:'後腳跟抬起，身體立直'};
function coaching(move,t){
  if(isForm(move.id)) return formCue(move,t);
  if(isFlow(move.id)) return flowCue(move,t);
  if(isYoga(move.id)) return yogaCue(move,t);
  if(stretchTips[move.id]){
    const {edge,left,side,elapsed,remaining}=stretchPhase(move,t);
    const free=side?'左':'右';
    if(move.id==='calf') {
      if(remaining<2.62) return remaining>1.24?'重心移回兩腳間':'慢慢收回前腳';
      if(elapsed<1.24) return free+'腳往前踏穩';
      if(elapsed<3) return '前膝微彎，後腳跟貼地';
      if(elapsed<6) return (side?'右':'左')+'腿向後延伸';
    }
    if(move.id==='shoulder') {
      if(remaining<2.61) return '鬆開手，慢慢放下';
      if(elapsed<1.25) return (side?'右':'左')+'手向前抬';
      if(elapsed<4.5) return free+'手輕托上臂';
    }
    if(move.id==='sideReach') {
      if(remaining<2.74) return remaining>1.62?'上身慢慢回正':'慢慢放下手臂';
      if(elapsed<1.62) return (side?'右':'左')+'手向上舉';
      if(elapsed<4.5) return '向'+free+'側彎，雙腳踩穩';
    }
    if(move.id==='hinge' && elapsed>=3 && elapsed<7) return '雙膝微彎，背部伸長';
    if(move.id==='triceps') {
      if(remaining<3.12) return remaining>1.58?'先伸直手臂':'慢慢放下手臂';
      if(elapsed<1.62) return '雙手向上舉';
      if(elapsed<4) return side?'右手掌移到腦後':'左手掌移到腦後';
    }
    if(move.id==='adductor' || move.id==='hipFront') {
      const lateral=move.id==='adductor';
      if(remaining<(lateral?3.26:2.74)) return remaining>(lateral?1.9:1.28)?'重心回正':'慢慢收回腳步';
      if(elapsed<(lateral?1.9:1.28)) return lateral?'依序向兩側跨步':free+'腳向前跨一步';
      if(elapsed<4.5) return lateral?'重心移向'+free+'腳':stretchTips.hipFront;
    }
    return left<=2?'慢慢回正':edge<3?stretchTips[move.id]:'保持姿勢，自然呼吸';
  }
  const cycle=move.repTime||move.seconds;
  return cuePairs[move.id]?.[t%cycle<cycle/2?0:1]||'';
}
const jogTips=['肩膀放鬆','小步輕落地','手臂前後擺','視線看前方'];

function stretchPhase(move,t){
  const duration=move.seconds/(move.paired?2:1);
  const side=move.paired&&t>=duration?1:0;
  const elapsed=t-side*duration;
  return {side,elapsed,remaining:duration-elapsed,left:Math.ceil(duration-elapsed),edge:Math.min(elapsed,duration-elapsed)};
}
function tricepsArc(o,clock,breath) {
  const side=clock<0?1:0, sign=SIDE[side], edge=Math.abs(clock);
  o.armArc=clock;
  function setHand(i,s,f,u){
    const h=o.hands[i];
    h.s=s;h.f=f;h.u=u;
  }
  // Lift first, fold at the elbow behind the crown, then bring the
  // other forearm over to meet it. Run the arc backwards on release.
  const lift=sm(edge/1.62), bend=sm((edge-1.56)/1.32);
  const assist=sm((edge-1.68)/1.44);
  const a=lift*Math.PI;
  const z=10+48*Math.sin(a), high=DIMS.handHang.u+51*(1-Math.cos(a));
  const arc=bend*2.45;
  o.overhead=sm((edge-1.32)/.62);
  setHand(side,sign*(22.3+9*Math.sin(a)-10*bend),
    z-22*Math.sin(arc)-14*bend,high+25*(Math.cos(arc)-1)+breath*bend);
  // The other hand goes over the top of the head and takes the elbow
  // from behind, so its forearm never crosses the face.
  setHand(1-side,-sign*(22.3+10*Math.sin(a)-37.1*assist),
    z-16.5*assist+.4*assist-16*Math.sin(Math.PI*assist),high-22.9*assist+breath*assist);
}
function mobility(o,move,t){
  stand(o);
  const {side,edge}=stretchPhase(move,t);
  const k=sm(edge/2),sign=SIDE[side];
  const hand=(i,s,f,u,w=k)=>{
    const h=o.hands[i];
    h.s=mix(h.s,s,w);h.f=mix(h.f,f,w);h.u=mix(h.u,u,w);
  };
  const breath=.72*Math.sin((t-side*move.seconds/2)*1.55);
  if(move.id==='reach'||move.id==='sideReach'){
    // Raise the arms before bending from the waist. Move the hips
    // slightly away from the bend, keeping both hip sockets level.
    const bend=move.paired?sm((edge-1.62)/1.12):0;
    const angle=3.02*k;
    o.waist=bend?-sign*.32*bend:0;
    o.shift=sign*3.25*bend;
    o.pu-=.33*bend;
    o.headUp=.045*k;
    for(let i=0;i<2;i++){
      if(move.paired&&side!==i){
        hand(i,-sign*(22.3+4*bend),10,84+DIMS.rise-5.5*bend);
        continue;
      }
      // The extended hand follows the trunk and lengthens away from
      // the shoulders, not towards a fixed point above the head.
      const spread=SIDE[i]*(22.3+10*Math.sin(angle)-4*k);
      const high=DIMS.handHang.u+54*(1-Math.cos(angle))+.3*breath*k;
      hand(i,spread-33*sign*bend,10+51*Math.sin(angle),high-1.85*bend,1);
    }
  }else if(move.id==='upperBack'){
    // Bring the hands together in front of the sternum before reaching.
    const reach=sm((edge-1.18)/1.28);
    o.trunk=.16*reach;
    o.headUp=-.12*reach;
    o.spineBend=.16*reach;
    o.protract=2.5*reach;
    shoulderOf(o,sh);
    for(let i=0;i<2;i++){
      hand(i,SIDE[i]*(2.2-1.5*reach),sh.f+28+26.5*reach+SIDE[i]*.5*reach,sh.u-17+17*reach+breath+SIDE[i]*.3*reach,sm(edge/1.35));
      const h=o.hands[i];
      h.turn=reach;h.ds=0;h.df=1;h.du=.08;
      h.ns=-SIDE[i];h.nf=0;h.nu=0;
    }
  }else if(move.id==='triceps'){
    tricepsArc(o,sign*Math.min(3.12,edge),breath);
  }else if(move.id==='adductor'){
    // Widen the stance in two separate steps, lower over the bent
    // knee with both heels down, then stand before bringing the feet in.
    const first=sm((edge-.12)/.82), second=sm((edge-1.05)/.85);
    const sink=sm((edge-1.91)/1.35);
    const wide=first+second;
    for(let i=0;i<2;i++){
      const step=i===side?first:second;
      o.feet[i].s+=SIDE[i]*24*step;
      o.feet[i].u+=10.5*Math.sin(Math.PI*step);
    }
    o.shift=sign*(-4*Math.sin(Math.PI*first)+5*Math.sin(Math.PI*second)-14*sink);
    o.pu-=DIMS.rise*first+3.8*wide+5.6*sink;
    o.pf-=7*sink;
    o.trunk=.22*sink;o.headUp=.14*sink;o.kneeOut=.41;
    shoulderOf(o,sh);
    for(let i=0;i<2;i++){
      // Rest the hands on the separate thighs as weight settles sideways.
      hand(i,o.shift+SIDE[i]*24,sh.f+4,sh.u-30+breath,sm(edge/1.9));
      o.hands[i].thigh=sm(edge/1.9);
      // Down the sloping bent thigh the fingers point straight to the knee;
      // turned outwards they would go through the cloth.
      o.hands[i].thighLift=(i===side?9:7.5)*o.hands[i].thigh;o.hands[i].thighSide=i===side?.01:.9;
    }
  }else if(move.id==='hipFront'){
    // Stay upright while the front leg takes the weight. Roll the rear
    // heel over a fixed toe before transferring the hips forward.
    const step=sm((edge-.17)/1.12), settle=sm((edge-1.28)/1.46);
    const lead=o.feet[1-side];
    lead.f+=70*step;lead.u+=11*Math.sin(Math.PI*step);
    plantToe(o.feet[side],.275*step+.225*settle);
    o.shift=sign*5*Math.sin(Math.PI*step);
    o.pf+=35*step+15.5*settle;
    o.pu-=(7+DIMS.rise)*step+.35*settle;
    o.trunk=.04*step-.035*settle;o.headUp=.02*step;
    for(let i=0;i<2;i++) hand(i,SIDE[i]*23,o.pf+10,o.pu+13+breath*.4,sm(edge/1.25));
  }else if(move.id==='shoulder'){
    // Raise the stretching arm in front before bringing it across.
    // The free hand arrives underneath the upper arm, above the elbow.
    const raise=sm(edge/1.46), across=sm((edge-1.25)/1.26);
    const assist=sm((edge-1.12)/1.49);
    o.cross=assist?sign*assist:0;
    o.protract=3*across;
    hand(side,sign*(22-59*across),59-40*across,138+DIMS.rise-5*across+.45*breath,raise);
    hand(1-side,-sign*(22-17*assist),31-7.6*assist,109+DIMS.rise+16.8*assist,sm((edge-.36)/1.65));
  }else if(move.id==='chest'){
    // Lift the chest and draw the shoulder blades together while both
    // long arms open wide and back, a little below shoulder height.
    o.trunk=-.07*k;o.headUp=.07*k;o.protract=-3.5*k;
    for(let i=0;i<2;i++)hand(i,SIDE[i]*64,-19,119+DIMS.rise+breath);
  }else if(move.id==='hinge'){
    // Rotate from the hips, preserving the slight knee bend rather
    // than lowering into a squat. Let gravity take the hands down.
    o.trunk=1.02*k;o.headUp=.095*k;o.pf-=15*k;
    o.pu=Math.sqrt((DIMS.hipU-DIMS.ankle-(DIMS.rise-.55)*k)**2-(15*k)**2)+DIMS.ankle;
    shoulderOf(o,sh);
    for(let i=0;i<2;i++)hand(i,SIDE[i]*19,sh.f-8,sh.u-53+breath*.35,k);
  }else if(move.id==='calf'){
    // Split the stance first. Transfer weight only after the front
    // heel lands. Keep a soft extension on the back leg throughout.
    const step=sm(edge/1.24),shift=sm((edge-1.24)/1.38);
    const foot=o.feet[1-side];
    foot.f+=52*step;foot.u+=11*Math.sin(Math.PI*step);
    const travel=26*step+9*shift;
    o.shift=sign*3.5*Math.sin(Math.PI*step);
    o.pf+=travel;
    // 1.5 cm of extra length lets the back knee open: a calf stretch
    // needs that leg straight, with its heel down.
    o.pu=DIMS.ankle+Math.sqrt((DIMS.hipU-DIMS.ankle+(1.5-DIMS.rise)*step)**2-travel**2);
    o.trunk=.26*shift;o.headUp=.12*shift;
    for(let i=0;i<2;i++)hand(i,SIDE[i]*23,o.pf+12,o.pu+13+breath*.4,sm(edge/1.24));
  }
  return o;
}
// Warm-up cycles begin and finish with two soles planted. In the middle
// of the march the arms carry through the beat rather than returning to
// an idle stance on every footfall.
// Integrate a velocity ramp with a short acceleration and deceleration.
function travelEase(x) {
  const ramp=.28;
  if(x<ramp) return x*x/(2*ramp*(1-ramp));
  if(x>1-ramp) return 1-(1-x)*(1-x)/(2*ramp*(1-ramp));
  return (x-ramp/2)/(1-ramp);
}

function warmPose(o,move,t) {
  stand(o);
  const {id,repTime,reps}=move;
  const duration=repTime*reps;
  const cooling=id==='easeMarch';
  // Integrate a linear slowdown from 114 to 66 steps/min. Both feet
  // meet the floor on beat 450. The exercise timer stays in real seconds.
  const ease=cooling ? sm(t/duration) : 0;
  if (cooling) t*=1+4/15*(1-t/duration);
  const rep=Math.min(reps-1,Math.floor(t/repTime)), p=t/repTime-rep;
  const edge=Math.min(t,duration-t);
  const fade=sm(edge/.64);
  if(id==='kneeBend'){
    const down=sm(p/.48)*sm((1-p)/.46);
    o.pf-=5.6*down; o.pu-=(8.75+DIMS.rise)*down;
    o.trunk=.15*down; o.headUp=.055*down;
    shoulderOf(o,sh);
    const lift=sm(edge/1.25), angle=1.48*lift;
    for(let i=0;i<2;i++){
      const h=o.hands[i];
      h.f=mix(h.f,sh.f+50*Math.sin(angle),sm(lift*3));
      h.s=mix(h.s,SIDE[i]*16.5,lift);
      h.u=mix(h.u,sh.u-51*Math.cos(angle),sm(lift*3));
    }
    return o;
  }
  if(id==='shoulderRoll'){
    // A step every 0.75 s under a much slower shoulder circle. Finish
    // each group of five at the same neutral position before reversing.
    // Let the shoulder travel through the low point between circles.
    // Ease in only at the beginning of a set and out at its reversal.
    const first = rep%5 === 0, last = rep%5 === 4;
    const turn = first && p < .5 ? p - p*(1-2*p)**3
      : last && p > .5 ? p + (1-p)*(2*p-1)**3 : p;
    const angle = 2*Math.PI*turn;
    o.shrug=(1-Math.cos(angle))*2.24;
    o.protract=(rep%10<5?-1:1)*4.45*Math.sin(angle);
    // Keep a gentle chin tuck for the whole set, not a bob per step.
    o.headUp=-.056*fade;
  }
  const rolls=id==='shoulderRoll', dig=id==='heelDig', tap=id==='kneeTouch';
  const beat=rolls?t/.75:t/repTime, side=Math.floor(beat)%2;
  const phase=beat%1, sign=SIDE[side], rising=Math.sin(phase*Math.PI)**2;
  const drive=dig?travelEase(2*Math.min(phase,1-phase)):rising;
  // Hips and heel share the held curve, or the leg runs out of reach and
  // the knee snaps. The arms alone keep the even one.
  const body=dig?sm(phase/.38)*sm((1-phase)/.38):drive;
  const foot=o.feet[side];
  o.shift=-sign*(tap?11:dig?8:7.2)*body;
  o.lean=sign*.024*body; o.kneeOut=.073;
  o.pu-=(dig?4.8:tap?1.05:.82)*body+(rolls?0:DIMS.rise*fade);
  o.trunk=(dig ? .065 : tap ? .073 : .022)*body;
  if (tap) o.kneeTap=sign*sm(drive/.78);
  if(dig){
    // The heel reaches forward before weight returns to centre. Hold a
    // quiet contact while the toe remains up and the opposite arm extends.
    foot.toe=-.32*body;
    foot.f+=27*body;
    foot.u=footU(foot.toe)+7*Math.sin(Math.PI*body);
  }else{
    const amplitude=rolls?6:tap?34:cooling?mix(12,5,ease):8+5*sm(t/60);
    foot.u+=amplitude*drive;
    foot.f+=(tap?16:4.1)*drive;
    foot.s-=(tap?2:1)*sign*drive;
  }
  shoulderOf(o,sh);
  for(let i=0;i<2;i++){
    const h=o.hands[i], limb=SIDE[i];
    if(rolls){
      h.u+=o.shrug-.8*drive;
      h.s+=o.shift;
      h.f+=o.protract-4*limb*Math.sin(Math.PI*beat)*fade;
    }else if(tap){
      const meet=i!==side;
      h.s+=o.shift*.6;
      h.s=mix(h.s,meet?-sign*6:limb*28,drive);
      h.f=mix(h.f,meet?29:-10,drive);
      h.u=mix(h.u,meet?99.4:86,drive);
      if(meet)h.u+=8*Math.sin(drive*Math.PI);
    }else if(dig){
      const reach=i!==side;
      h.s+=o.shift;
      h.f=mix(h.f,sh.f+(reach?46:14),drive);
      h.u=mix(h.u,sh.u-(reach?8:24),drive);
    }else{
      const arm=-limb*(.39-.19*ease)*Math.sin(Math.PI*beat-.16);
      h.s=mix(h.s,limb*20+o.shift*.8,fade);
      h.f=mix(h.f,sh.f+24*Math.sin(arm)+27*Math.cos(arm-.23),fade);
      h.u=mix(h.u,sh.u-26*Math.cos(arm)+28*Math.sin(arm-.23),fade);
    }
  }
  o.run = rolls ? 0 : tap ? .5*drive : fade*.88;
  return o;
}

function warmLabel(move, t) {
  const n=Math.min(move.reps-1,Math.floor(t/move.repTime));
  const direction=n%2?'右':'左';
  let label,tip,side='',count=n+1,total=move.reps;
  if(move.id==='warmMarch'){
    count=Math.max(1,180-Math.floor(t));total=180;
    tip=['輕鬆踏步，腳步放小','抬左腳時擺右臂','腰背立直，肩膀放鬆','穩穩落地，左右交替'][Math.floor(t/12)%4];
    label=move.name+'・還有 '+count+' 秒';
  }else if(move.id==='shoulderRoll'){
    count=n%5+1;total=5;side=n%10<5?'向前':'向後';
    tip='第 '+(1+Math.floor(n/10))+' 組，雙臂放鬆';
  }else if(move.id==='kneeBend'){
    tip=t%3<1.5?'雙手前伸，輕屈雙膝':'回到站姿，手臂平舉';
    if(t>28.8)tip='站直，放鬆雙臂';
  }else {
    side=direction;
    tip=move.id==='heelDig'?'腳尖抬起，對側手前伸':'膝蓋迎向對側手掌';
  }
  return {label:label||move.name+'・'+side+' '+count+'/'+total,count,total,tip,direction:side};
}

function conditioning(o,id,p,side,edge){
  stand(o);
  const k=cosine(p);
  if(id==='march'){
    o.feet[side].u+=31*k;o.feet[side].f+=18*k;
    o.pu-=(DIMS.rise+.75)*k;
    o.shift=-SIDE[side]*9.5*k;
    o.lean=SIDE[side]*.04*k;
    // Runner's arms: elbows stay folded near 90 deg and swing from the
    // shoulders, opposite to the raised knee. They fold in and out only
    // at the start and end of the set.
    const fade=sm(edge/.64);
    // The jog's own loose fists and drawn-in elbows; hands left open at the belly looked odd.
    o.run=fade;
    shoulderOf(o,sh);
    for(let i=0;i<2;i++){
      const h=o.hands[i],arc=(i===side?-.4:.55)*k;
      h.s=mix(h.s,SIDE[i]*19+o.shift*.7,fade);
      h.f=mix(h.f,sh.f+25.5*Math.sin(arc)+28.1*Math.cos(arc),fade);
      h.u=mix(h.u,sh.u-25.5*Math.cos(arc)+28.1*Math.sin(arc),fade);
    }
  }else{
    const toe=.39*k;
    for(const foot of o.feet)plantToe(foot,toe);
    const rise=o.feet[0].u-footU(0);
    o.pu+=rise;o.pf+=4*k;
    for(const h of o.hands)h.u+=rise;
  }
  return o;
}

/** The pose of `move` (an entry of ROUTINE) `t` seconds into it. `rep` is the 0-based rep the time falls in. */
function baseMovePose(out, move, t) {
  const p = move.repTime ? (t / move.repTime) % 1 : 0;
  const rep = move.repTime ? Math.min(move.reps - 1, Math.floor(t / move.repTime)) : 0;
  switch (move.id) {
    case 'warmMarch': case 'easeMarch': case 'heelDig': case 'kneeTouch': case 'shoulderRoll': case 'kneeBend':
      return warmPose(out,move,t);
    case 'jog': return jog(out,t);
    case 'march': case 'heelRaise': return conditioning(out,move.id,p,rep%2,Math.max(0,Math.min(t,move.reps*move.repTime-t)));
    case 'upperBack': case 'triceps': case 'adductor': case 'hipFront':
    case 'reach': case 'sideReach': case 'shoulder': case 'chest': case 'hinge': case 'calf':
      return mobility(out,move,t);
    case 'squat': return squat(out, p);
    case 'pushup': return pushup(out, p);
    case 'jacks': return jacks(out, p);
    case 'lunge': return lunge(out, p, rep % 2);
    case 'plank': return plank(out, t);
    case 'rest': return rest(out, t, move.seconds);
    default: return isForm(move.id) ? formPose(stand(out),move,t) : isFlow(move.id) ? flowPose(stand(out),move,t) : isYoga(move.id) ? yogaPose(stand(out),move,t) : stand(out);
  }
}
// Keep crossing forearms in front of the rib cage during these forms.
// Ease the clearance in across the torso boundary so the hands retain a
// continuous path through the approach and release.
// Keep the elbow pole away from the arm axis as the wrist crosses the torso.
const forwardGuide = {yoWarrior:.3, kneeTouch:.6, bdjBow:.75};
const crossingForms = new Set(['yoWarrior','kneeTouch','bdjBow','tcCloud','tcMane']);
export function movePose(out, move, t) {
  const pose = baseMovePose(out, move, t);
  if(move.id==='yoTree') {
    const phase=t%14;
    const u=phase>=6&&phase<=7.8?(phase-6)/1.8:phase>=9.2&&phase<=10.6?(phase-9.2)/1.4:0;
    const forward=18*Math.sin(Math.PI*u)**2;
    for(let i=0;i<2;i++) pose.hands[i].f+=forward;
  }
  if (crossingForms.has(move.id)) {
    for (const [i, hand] of pose.hands.entries()) {
      const level = clamp((hand.u - pose.pu) / (DIMS.torso * Math.cos(pose.trunk) || 1), 0, 1);
      const chestF = pose.pf + DIMS.torso * Math.sin(pose.trunk) * level;
      const middle = 1 - sm((Math.abs(hand.s - pose.shift) - 12) / 15);
      const height = sm((hand.u - pose.pu + 5) / 14) * (1 - sm((hand.u - pose.pu - 51) / 14));
      const clearance = Math.max(0, chestF + 15 - hand.f);
      // Neighbouring forms share a keyframe. Ease in and out at that
      // boundary, and let the wrist follow the redirected forearm.
      const flow=isFlow(move.id);
      const fade=flow ? sm(Math.min(t,move.seconds-t)/.9) : 1;
      const offset=clearance * middle * height * fade;
      hand.f += offset;
      if(flow)hand.turn *= 1-.5*middle*height*fade;
      const guide = move.id === 'yoWarrior'
        ? sm((hand.u - pose.pu - 28) / 24)
        : middle * height * fade;
      const old = (hand.ew ?? 0) * (1 - guide);
      const weight = old + guide;
      if (weight > 0) {
        hand.es = ((hand.es ?? 0) * old + SIDE[i] * .65 * guide) / weight;
        hand.ef = ((hand.ef ?? 0) * old + (forwardGuide[move.id] ?? 1) * guide) / weight;
        hand.eu = ((hand.eu ?? 0) * old - .65 * guide) / weight;
      }
      hand.ew = weight;
    }
  }
  if (move.id==='bdjBow') {
    // Cross the wrists in depth. The leading hand alternates with the bow,
    // and the clearance fades as the hands separate.
    const phase=(t/move.repTime)%1;
    const cross=sm((phase-.015)/.12)*(1-sm((phase-.82)/.16));
    pose.hands[Math.floor(t/move.repTime)%2].f+=18*cross;
  }
  return pose;
}
export const moveLength = (move) => move.seconds ?? move.reps * move.repTime;

// Enter a floor set by walking the hands out, one palm at a time. The same
// path runs backwards on the way up or if the owner changes the exercise.
// Measurements are in the same local frame as lineAt(), not mesh offsets.
const READY = .84, FOLD = 1.98, PLANT = .44, OUT = FOLD + 5 * PLANT;
const WALKOUT_PACE = 1.18;
const topPlank = lineAt(makePose(), TOP_S);
const toeReach = toe => 19*Math.cos(toe) - 6.3*Math.sin(toe);
const toeAnchor = PLANK_FOOT_F + toeReach(PLANK_TOE);
const narrowF = toeAnchor - toeReach(0);
const track = {
  forward:[-10.5, 2, 24, 46, 66, topPlank.pf],
  height: [50, 60, 65, 60, 51, topPlank.pu],
  tilt:   [1.60, 1.76, 1.85, 1.76, 1.58, topPlank.trunk],
  toes:   [0, .08, .35, .62, .84, PLANK_TOE]
};
const reachF = topPlank.hands[0].f;
const palms = [
  {f:[48,72,72,115,115,reachF],s:[23,22,22,22,22,PALM_S]},
  {f:[48,48,94,94,reachF,reachF],s:[23,23,22,22,PALM_S,PALM_S]}
];
// Continuous velocities through each transfer; zero velocity at either end.
function trackAt(v, i, k) {
  const a = i === 0 ? 0 : (v[i+1]-v[i-1])*.5;
  const b = i === v.length-2 ? 0 : (v[i+2]-v[i])*.5;
  return mix(v[i],v[i+1],sm(k)) + k*(1-k)*(a*(1-k)-b*k);
}
function walkoutPose(o, t, stance) {
  if (t <= 0) return copyPose(o,stance);
  if (t >= OUT) return copyPose(o,topPlank);
  copyPose(o,stance);
  if (t < READY) {
    const k = t/READY, shift = sm(k);
    o.pf = mix(stance.pf, narrowF, shift);
    o.pu -= 3*shift;
    o.trunk = .09*shift;
    for (let i=0; i<2; i++) {
      const step = sm(k*2-i), lift = Math.sin(Math.PI * step);
      const f = o.feet[i];
      f.s = mix(f.s,SIDE[i]*9,step);
      f.f = mix(f.f,narrowF,step);
      f.u += 5.5*lift;
      o.shift -= SIDE[i]*2.6*lift;
      o.hands[i].f += o.pf-stance.pf+4*shift;
      o.hands[i].u -= 3*shift - .25*lift;
    }
    return o;
  }
  if (t < FOLD) {
    const k = sm((t-READY)/(FOLD-READY));
    o.pf = mix(narrowF,track.forward[0],k);
    o.pu = mix(DIMS.hipU-3,track.height[0],k);
    o.trunk = mix(.09,track.tilt[0],k);
    o.headUp = .32*k;
    shoulderOf(o,sh);
    const finalU = track.height[0]+DIMS.torso*Math.cos(track.tilt[0]);
    const finalF = track.forward[0]+DIMS.torso*Math.sin(track.tilt[0]);
    const offset = DIMS.handHang.f - stance.pf + 4 - DIMS.torso*Math.sin(.09);
    const reach = DIMS.hipU + DIMS.torso*Math.cos(.09) - DIMS.handHang.u;
    for (let i=0; i<2; i++) {
      const h=o.hands[i], f=o.feet[i];
      f.s=SIDE[i]*9; f.f=narrowF;
      h.s=SIDE[i]*mix(DIMS.handHang.s,23,k);
      h.f=sh.f+mix(offset,48-finalF,k);
      h.u=sh.u-mix(reach,finalU-DIMS.palmU,k);
      // Pre-rotate the palm in the air. Settle flat before the fingers touch.
      h.floor=sm((k-.53)/.41);
    }
    return o;
  }
  const stride = (t-FOLD)/PLANT, phase = Math.min(4, Math.floor(stride)), k = stride-phase;
  o.pf=trackAt(track.forward,phase,k);
  o.pu=trackAt(track.height,phase,k);
  o.trunk=trackAt(track.tilt,phase,k);
  o.headUp=mix(.32,topPlank.headUp,sm(stride/5));
  o.kneeOut=.12*(1-sm(stride/5));
  const toe=trackAt(track.toes,phase,k), swing=sm((k-.10)/.80);
  const lift=4*swing*(1-swing);
  o.shift=-SIDE[phase%2]*1.7*lift;
  for (let i=0; i<2; i++) {
    const f=o.feet[i], h=o.hands[i], palm=palms[i];
    // Rotate the ankle about the toe contact instead of sliding both shoes.
    f.s=SIDE[i]*9; f.toe=toe; f.u=footU(toe); f.f=toeAnchor-toeReach(toe);
    h.f=mix(palm.f[phase],palm.f[phase+1],swing);
    h.s=SIDE[i]*mix(palm.s[phase],palm.s[phase+1],swing);
    h.u=DIMS.palmU+(phase%2===i ? 7.5*lift : 0);
    h.floor=1;
  }
  return o;
}

// A straight wrist path from overhead to the hip cuts through the
// shoulder, where the elbow can flip. Lower a raised arm in a wide arc.
const slowFlowEntries = new Set(['tcCloud','tcClose','tcCrane','tcBrush']);
function transferPose(out, a, b, t, open=0) {
  if (t <= 0 || t >= 1) return copyPose(out, t <= 0 ? a : b);
  lerpPose(out, a, b, t);
  for (let i = 0; i < 2; i++) {
    const h = a.hands[i], g = b.hands[i];
    if(open && !h.floor && !g.floor) out.hands[i].f+=open*Math.sin(Math.PI*t);
    const high = sm((h.u - a.pu - DIMS.torso - 12) / 30);
    if (high && g.u < b.pu + DIMS.torso) {
      const arc = high * Math.sin(Math.PI * t);
      const outside = SIDE[i] * (DIMS.shoulderS + 42);
      out.hands[i].s += (outside - (h.s + g.s) * .5) * arc;
      out.hands[i].f += 8 * arc;
    }
  }
  return out;
}

// Plan once when a new move is selected. The toe is the contact point
// for a raised heel. The ankle itself must move as that heel settles.
const stanceToe = f => f.f + toeReach(f.toe);
// Smoothstep reaches 1.5 times the average speed. Raised arms also
// travel around the shoulder, so reserve time for the lateral arc.
function handSeconds(from, to, seconds, speed=210) {
  for (let i=0;i<2;i++) {
    const a=from.hands[i], b=to.hands[i];
    const arc=sm((a.u-from.pu-DIMS.torso-12)/30) && b.u<to.pu+DIMS.torso;
    const distance=Math.hypot(a.s-b.s,a.f-b.f,a.u-b.u);
    seconds=Math.max(seconds,1.5*(distance+(arc?65:0))/speed);
  }
  return seconds;
}
function changeStance(from, to, seconds, open=0, speed=210) {
  const handTime=handSeconds(from,to,seconds,speed);
  const steps = from.feet.map((foot, i) => {
    const goal = to.feet[i];
    const floor = footU(foot.toe);
    const travel = Math.hypot(foot.s - goal.s, stanceToe(foot) - stanceToe(goal));
    const lifted = Math.max(0, foot.u - floor);
    const span = travel > .08 || lifted > .08
      ? .21 + travel / 175 + lifted / 195 : 0;
    return { i, travel, lifted, span };
  });
  // Finish an airborne step first. Otherwise return the extended leg
  // while the nearer leg continues to carry the pelvis.
  if (steps[1].lifted > steps[0].lifted + .08 ||
      steps[0].lifted <= .08 && steps[1].travel > steps[0].travel) steps.reverse();
  const total = steps[0].span + steps[1].span;
  if (!total && !from.feet.some(f => f.toe > .01) &&
      handTime===seconds && seconds<=TRANSITION) return null;
  const duration = Math.max(handTime, total + .13);
  function sample(out, time) {
    const t = clamp(time / duration, 0, 1);
    if (!t) return copyPose(out, from);
    if (t === 1) return copyPose(out, to);
    const k = sm(t);
    transferPose(out, from, to, k, open);
    let start = 0;
    for (const { i, span, travel, lifted } of steps) {
      const a = from.feet[i], b = to.feet[i], f = out.feet[i];
      const phase = span ? clamp((total*t - start) / span, 0, 1) : 0;
      const arc = span ? Math.sin(Math.PI * sm(phase)) : 0;
      const step = span ? sm((phase - .08) / .84) : k;
      // Lift before travelling. While a shoe supports the body only its
      // heel may move, with the toe tip pinned in both horizontal axes.
      f.s = mix(a.s, b.s, step);
      f.toe = mix(a.toe, b.toe, k);
      f.f = mix(stanceToe(a), stanceToe(b), step) - toeReach(f.toe);
      const rise = Math.min(11, 3.4 + travel * .125);
      f.u = footU(f.toe) + mix(a.u - footU(a.toe), b.u - footU(b.toe), step) +
        Math.max(0, rise - lifted * .7) * arc;
      out.shift -= SIDE[i] * Math.min(6.5, 2.2 + .09 * travel) * arc;
      out.pu -= 1.1 * arc;
      start += span;
    }
    return out;
  }
  return {duration, sample};
}

// A wrist behind the neck must clear the crown before it can come down.
// Reverse exactly the portion already travelled, including a second request
// during release. The tiny residual is the breathing offset at interruption.
// Parameterize the return by hand travel so short, steep parts do not whip.
function returnClock(sample, wholeBody=false) {
  const lengths=[0], scratch=makePose(), last=new Float64Array(6);
  const body=new Float64Array(12);
  let length=0;
  for(let j=0;j<=64;j++){
    sample(scratch,1-j/64);
    let step=0;
    for(let i=0;i<2;i++){
      const h=scratch.hands[i], k=i*3;
      if(j) step=Math.max(step,Math.hypot(h.s-last[k],h.f-last[k+1],h.u-last[k+2]));
      last[k]=h.s;last[k+1]=h.f;last[k+2]=h.u;
      if(wholeBody){
        const f=scratch.feet[i], b=i*6;
        const ks=(f.s+SIDE[i]*DIMS.feetS)*.5+scratch.shift*.5;
        const kf=(f.f+scratch.pf)*.5+Math.sin(scratch.trunk)*18;
        const ku=(f.u+scratch.pu)*.5;
        if(j)step=Math.max(step,Math.hypot(ks-body[b],kf-body[b+1],ku-body[b+2]),
          Math.hypot(f.s-body[b+3],f.f-body[b+4],f.u-body[b+5]));
        body[b]=ks;body[b+1]=kf;body[b+2]=ku;
        body[b+3]=f.s;body[b+4]=f.f;body[b+5]=f.u;
      }
    }
    length+=step;lengths[j]=length;
  }
  return {duration:Math.min(2.05,Math.max(.3,length*1.39/150)),
    left(t){
      const distance=travelEase(t)*length;
      let j=1;
      while(j<64&&lengths[j]<distance)j++;
      const span=lengths[j]-lengths[j-1];
      return 1-(j-1+(span?(distance-lengths[j-1])/span:0))/64;
    }};
}

function lowerArms(floor,from,move,ready,seconds){
  const clock=from.armArc, route=returnClock((out,k)=>{stand(out);tricepsArc(out,clock*k,0);}),
    duration=move?Math.min(1.85,route.duration):Math.max(1.55,route.duration*1.06);
  const simulated=standPose();
  tricepsArc(simulated,clock,0);
  const residual=from.hands.map((h,i)=>h.u-simulated.hands[i].u);
  const centre=standPose();
  const after=floor?.begin(centre,move,ready,seconds);
  return {
    duration:duration+(after?.duration??(move?seconds:0)),
    poseAt(out,t,target){
      if (t<duration) {
        stand(out);
        const left=route.left(t/duration);
        tricepsArc(out,clock*left,0);
        for (let i=0;i<2;i++) out.hands[i].u+=residual[i]*sm(left);
        return '先抬起手，再放下';
      }
      if (after) return after.poseAt(out,t-duration,target);
      transferPose(out,centre,target,sm((t-duration)/seconds));
      return '調整站姿';
    }
  };
}

// For an interrupted upper-body stretch, retrace only the part already
// performed. A direct blend to running passes through the shoulder and
// can flip the elbow. The cursor belongs to the player, not the rig.
const releaseAt = new Map([
  ['rest',1.6], ['reach',2], ['sideReach',2.74], ['chest',2], ['shoulder',2.61], ['upperBack',2.46],
  ['hipFront',2.74], ['calf',2.62], ['hinge',2], ['adductor',3.26]
]);
function releaseStretch(cursor, floor, from, move, ready, seconds) {
  const {source, side, edge} = cursor;
  const start = side * source.seconds / 2;
  const bodyReturn=['hipFront','calf','adductor'].includes(source.id);
  const route=returnClock((out,k)=>movePose(out,source,start+edge*k),bodyReturn);
  const duration=bodyReturn&&!move?2.55:source.id==='rest'?1.39:Math.min(move?1.85:2.05,Math.max(1.4,route.duration));
  const sample = movePose(makePose(), source, start + edge);
  const breath = from.hands.map((h,i)=>h.u-sample.hands[i].u);
  const centre = standPose();
  const after = floor?.begin(centre,move,ready,seconds);
  return {
    duration:duration+(after?.duration??(move?seconds:0)),
    poseAt(out,elapsed,target) {
      if(elapsed<duration) {
        const progress=bodyReturn?travelEase(elapsed/duration):0;
        const left=bodyReturn?1-progress-(source.id==='hipFront'||source.id==='calf'?.55:0)*Math.sin(2*Math.PI*progress)/(2*Math.PI):route.left(elapsed/duration);
        cursor.edge=edge*left;
        movePose(out,source,start+cursor.edge);
        for(let i=0;i<2;i++) out.hands[i].u+=breath[i]*sm(left);
        return '放鬆手臂，回正身體';
      }
      cursor.source=null;
      if(after) return after.poseAt(out,elapsed-duration,target);
      transferPose(out,centre,target,move?sm((elapsed-duration)/seconds):1);
      return '調整站姿';
    }
  };
}

// Return the reaching hand along the knee-tap path before standing.
function releaseTap(floor, move, time, seconds) {
  const start=Math.floor(time/move.repTime)*move.repTime;
  const span=time-start, duration=Math.max(.4,Math.min(2.5,1.8*span));
  const centre=movePose(makePose(),move,start);
  const after=floor?.begin(centre,null,standPose(),seconds);
  return {
    duration:duration+(after?.duration??0),
    poseAt(out,t,target) {
      if(t<duration) {
        const k=clamp(t/duration,0,1);
        movePose(out,move,start+span*(1-travelEase(k)));
        return '放鬆手臂，回正身體';
      }
      if(after) return after.poseAt(out,t-duration,target);
      return '調整站姿';
    }
  };
}

// An airborne jumping jack cannot turn directly into a step. Play out
// the same parabola and knee catch, also if another tap arrives in flight.
function prepareSwitch(floor, from, move, ready, seconds, at, speed) {
  if (move?.id === 'bdjSky') seconds = Math.max(seconds, 1.25);
  if (from.hop <= 0) return floor?.begin(from, move, ready, seconds, speed) ?? null;
  const end = at < .5 ? .5 : 1;
  const land = jacks(makePose(), end % 1);
  const after = floor?.begin(land, move, ready, seconds, 210);
  const flight = end - at;
  let clock = at;
  return {
    duration: flight + (after?.duration ?? seconds), catchTime: flight,
    get jumpingAt() { return this.arrived ? undefined : clock; },
    poseAt(out, t, target) {
      if (t < flight) {
        clock = at + t;
        jacks(out, clock % 1);
        if (move?.id === 'bdjSky') {
          const blend=sm(t/flight);
          for (let i=0;i<2;i++) {
            const h=out.hands[i], a=from.hands[i];
            h.s=mix(a.s,h.s,blend); h.f=mix(a.f,h.f,blend); h.u=mix(a.u,h.u,blend);
          }
        }
        return '先落地，屈膝緩衝';
      }
      if (after) return after.poseAt(out, t - flight, target);
      transferPose(out, land, target, sm((t - flight) / seconds));
      return '調整站姿';
    }
  };
}

function floorPassage() {
  let position=0;
  const stance=standPose();
  function begin(from, move, ready, seconds, speed=move?210:160) {
    const down=move?.id==='pushup'||move?.id==='plank';
    const goal=down?OUT:0, start=position;
    if (start===goal) {
      if (down) return null;
      const transfer = changeStance(from, ready, seconds, slowFlowEntries.has(move?.id) ? 12 : 0, speed);
      if (!transfer) return null;
      return {duration:transfer.duration, poseAt(out,t) {
        transfer.sample(out,t);
        return '移重心，收穩腳步';
      }};
    }
    if (start===0) {
      stand(stance);
      // Preserve the width of a squat or lunge until each foot is lifted.
      for(let i=0;i<2;i++){
        const f=from.feet[i];
        if (f.toe < .001 && f.u <= footU(0)+.005 && Math.abs(f.f-DIMS.feetF)<4 && Math.abs(f.s)<=20) {
          // Never copy an almost-landed jogging foot into the support
          // stance. It must finish its step before the other foot lifts.
          stance.feet[i].s = f.s;
          stance.feet[i].f = f.f;
        }
      }
    }
    const entry = start === 0 ? changeStance(from, stance, .55) : null;
    const exit = !down ? changeStance(stance, ready, .55) : null;
    const before = start === 0 ? entry?.duration ?? .55 : start === OUT ? .50 : 0;
    const length=Math.abs(goal-start);
    const travel=length*WALKOUT_PACE;
    const duration=before+travel+(down?0:exit?.duration ?? .55);
    function poseAt(out, elapsed, target) {
      if(elapsed<before) {
        const amount=sm(elapsed/before);
        if(entry) entry.sample(out,elapsed);
        else if(start===0)transferPose(out,from,stance,amount);
        else lineAt(out,mix(from.pu+DIMS.torso*Math.cos(from.trunk),TOP_S,amount));
        return down?'站穩雙腳':'推起上身';
      }
      const walked=clamp((elapsed-before)/WALKOUT_PACE,0,length);
      position=walked>=length?goal:start+(down?walked:-walked);
      if(elapsed>before+travel && !down){
        if(exit)exit.sample(out,elapsed-before-travel);
        else lerpPose(out,stance,target,sm((elapsed-before-travel)/.55));
        return '回到站姿';
      }
      walkoutPose(out,position,stance);
      if(position<READY)return down?'收腳站穩':'站穩雙腳';
      if(position<FOLD)return down?'屈髖，雙手撐地':'雙腳踩穩，慢慢起身';
      return down?'雙手交替向前':'雙手交替收回';
    }
    return {duration, poseAt};
  }
  return {begin, reset(){position=0;}};
}

// Stopped or skipped on the floor in yoga: he comes up the way he went down, never straight across.
function releaseYoga(cursor, floor, from, move, ready, seconds) {
  // A second command while he is getting up carries the same way on from where he has reached.
  if(!cursor.run) {
    const exit=yogaExit(cursor.move,cursor.time);
    if(!exit) return null;
    cursor.run={...exit, from:copyPose(makePose(),from), at:0};
  }
  const way=cursor.run, done=way.at, left=way.duration-done;
  const centre=standPose();
  // Begin the next hand passage at the palms reached on the way off the floor.
  const end=makePose();
  movePose(end,cursor.move,way.time?way.time(way.duration):way.keys[way.keys.length-1][1]);
  for(let i=0;i<centre.hands.length;i++) Object.assign(centre.hands[i],end.hands[i]);
  const after=move?floor?.begin(centre,move,ready,seconds):null;
  const a=makePose(), b=makePose();
  const poseOnWay=(out,at)=>{
    if(way.time) { cursor.time=way.time(at); return movePose(out,cursor.move,cursor.time); }
    let start=0, i=0;
    while(i<way.keys.length-1 && at>=start+way.keys[i][0]) start+=way.keys[i++][0];
    if(i) movePose(a,cursor.move,way.keys[i-1][1]); else copyPose(a,way.from);
    movePose(b,cursor.move,way.keys[i][1]);
    lerpPose(out,a,b,sm((at-start)/way.keys[i][0]));
    // His shoes stay where they are: each rolls about its toe tip.
    for(const f of out.feet) { f.u=footU(f.toe); f.f=DIMS.feetF+19*(1-Math.cos(f.toe))+6.3*Math.sin(f.toe); }
    return out;
  };
  return {
    duration:1.4*left+(after?.duration??(move?seconds:0)),
    poseAt(out,elapsed,target) {
      if(elapsed<1.4*left) {
        way.at=done+elapsed/1.4;
        poseOnWay(out,way.at);
        return '慢慢起身';
      }
      cursor.move=null; cursor.run=null;
      if(after) return after.poseAt(out,elapsed-1.4*left,target);
      transferPose(out,centre,target,move?sm((elapsed-1.4*left)/seconds):1);
      return '調整站姿';
    }
  };
}

/**
 * The running routine. update(dt) returns { active, move, label, count, total, seconds, pose, moving } where `pose` is a
 * reused object. start() begins from standing; stop() eases back to standing and then switches `active` off.
 */
export function createExercise({ routine = ROUTINE, transition = TRANSITION, coached = false } = {}) {
  let running = false, ending = false, stage = 0, t = 0, trans = 1, loops = 0;
  const pose = makePose(), from = standPose(), target = makePose(), snapshot = makePose();
  const prior=makePose(), stopPrior=makePose();
  const bodyKeys=['pf','pu','shift','lean','trunk','kneeOut'], footKeys=['s','f','u','toe'];
  let stopStep=0, lastStep=1/60;
  const state = { active: false, move: null, label: '', count: 0, total: 0, seconds: 0, loops: 0, pose, moving: false, ending: false, exitRemaining: null };
  const floor = coached ? floorPassage() : null;
  // Training controls freeze the exercise clock only. Keep camera controls,
  // companions and the room running. Never scale the 180 spm clock.
  const playback = state.playback = {paused:false, rate:1};
  let jogRemainder=0, course=null, finished=null, slowUntil=null;
  const blockLength=block=>block===JOG ? course.minutes*60 : block.reduce((s,m)=>s+moveLength(m),0);
  function advanceBlock(carry, skipped) {
    // Only count demonstrated movement. Transitions, pauses and the unused
    // tail of a skipped section are excluded from the end card.
    if (course.phase>=0) course.past += skipped ? course.played : course.duration;
    course.played=0;
    if (skipped) course.skipped++;
    course.phase++;
    routine=blocks[course.phase];
    stage=0; t=carry; jogRemainder=0;
    course.name=blockNames[course.phase];
    course.duration=course.remaining=blockLength(routine);
    prepare(routine[stage]);
    resumeNormal();
  }
  function resumeNormal(){
    playback.paused=false;
    playback.rate=1;
    slowUntil=null;
  }
  // The demonstration owns a temporary transition and clock, even if
  // started part-way through a floor transition.
  function finishDemo(){
    if (!slowUntil) return;
    const at=slowUntil.time;
    playback.rate=1;
    slowUntil=null;
    // Back over the usual transition to where the set was, not in one frame.
    t=0; prepare(routine[stage],at);
  }
  function coach(command){
    if (!running || ending || !state.active) return false;
    if (command==='pause') playback.paused=!playback.paused;
    // Half speed and back. The 180 beat of the slow jog is never slowed.
    else if ((command==='rate' || command==='slow' || command==='normal') && routine!==JOG) {
      const slow=command==='slow' || command==='rate' && playback.rate===1;
      // Legacy rate toggles in place, even when paused. Only a demo rewinds.
      if (command==='slow' && playback.rate!==.5) {
        playback.paused=false;
        const move=routine[stage], span=move.repTime || Math.min(4,moveLength(move));
        // Demonstrate one complete cycle from its start, then continue the
        // current set at normal speed. Holds get a four-second preview.
        slowUntil={time:resume+Math.max(0,t-(passage?.duration??transition)), at:span};
        t=0;
        prepare(move);
      }
      playback.rate=slow ? .5 : 1;
      if (!slow) finishDemo();
    }
    else if (command==='repeat' && course) {
      if (routine===JOG) return false;
      if(slowUntil)resumeNormal();
      playback.paused=false; t=0; prepare(routine[stage]);
    }
    else if (course) {
      if (command!=='next' || course.phase>=blocks.length-1) return false;
      advanceBlock(0,true);
    }
    else if (command==='repeat') return goTo(routine[stage].id);
    else if ((command==='prev'||command==='skip') && routine!==JOG)
      return goTo(routine[(stage+(command==='prev'?routine.length-1:1))%routine.length].id);
    else return false;
    return true;
  }
  let passage=null, resume=0;   // `resume`: seconds of the move already done before a demonstration
  const recovery={source:null,side:0,edge:0};
  const floorPose={move:null,time:0};
  const upright=standPose();
  function prepare(move, at=0) {
    resume=at;
    copyPose(from,pose);
    // Stopping 瑜伽, 太極 or 八段錦 he lowers his arms and brings his feet in without hurry.
    const calm = !move && (isYoga(state.move) || isFlow(state.move) || isForm(state.move));
    const seconds = slowFlowEntries.has(move?.id) ? Math.max(1.1,transition) : calm ? EXIT + .3 :
      !move && coached && from.hop<=0 ? transition + .3 : transition;
    if (floor || from.armArc || recovery.source || floorPose.move) {
      const ready = move ? movePose(makePose(), move, at) : upright;
      const up = floorPose.move ? releaseYoga(floorPose, floor, from, move, ready, transition) : null;
      passage = !move && state.move==='kneeTouch' && !state.preparing
        ? releaseTap(floor,routine[stage],state.seconds,transition) : up ? up : recovery.source ? releaseStretch(recovery,floor,from,move,ready,transition)
        : from.armArc ? lowerArms(floor,from,move,ready,transition)
        : prepareSwitch(floor, from, move, ready, seconds, passage?.jumpingAt ?? state.seconds % 1,
          !move && state.move==='jacks'?210:undefined);
    } else passage=null;
    if (calm && !passage) passage={duration:seconds, poseAt(out,t){ transferPose(out,from,upright,sm(t/seconds)); return '調整站姿'; }};
    trans=0;
  }
  const stageLabel = (move, time) => {
    if (routine===WARMUP) return warmLabel(move,time);
    if (routine===COOL) {
      const count=Math.ceil(moveLength(move)-time);
      return {label:'緩和踏步・'+Math.floor(count/60)+':'+String(count%60).padStart(2,'0'),
        count,total:moveLength(move),tip:time<90?'放鬆肩膀，輕輕踏步':time<210?'手臂擺幅隨腳步縮小':'慢慢放輕腳步，準備伸展'};
    }
    if(routine===JOG){
      const count=Math.floor(beatAt(time)),seconds=Math.floor(time+1e-9);
      const elapsed=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
      return {label:`原地超慢跑・${elapsed}・${count} 步`,count,total:SPM,
        direction:count?(count%2?'左':'右'):'預備',tip:jogTips[Math.floor(seconds/8)%jogTips.length]};
    }
    if(isStretch(routine)||routine===AREAS.stretch.moves){
      const {side,left,edge,remaining}=stretchPhase(move,time);
      const direction=move.paired?(side?'右側':'左側'):'';
      const reach=move.id==='triceps'?3.12:move.id==='adductor'?3.26:move.id==='hipFront'?2.74:2;
      const cue=remaining<=reach?'回正':edge<reach?'伸展':'保持';
      return {label:[move.name,direction,cue,left+' 秒'].filter(Boolean).join('・'),count:left,total:move.seconds/(move.paired?2:1),direction};
    }
    if (isForm(move.id)) {
      const rep=Math.min(move.reps-1,Math.floor(time/move.repTime));
      return {label:`${move.name}・${rep+1}/${move.reps}`,count:rep+1,total:move.reps};
    }
    if (isFlow(move.id)) return {label:`${move.name}・${move.en}`,count:Math.floor(time),total:move.seconds};
    if (isYoga(move.id)) { const n=YOGA.indexOf(move)+1; return {label:`${move.name}・${n}/${YOGA.length}`,count:n,total:YOGA.length}; }
    if (move.seconds) return { label: `${move.name} ${move.en} ${Math.floor(time)} s`, count: Math.floor(time), total: move.seconds };
    const rep = Math.min(move.reps - 1, Math.floor(time / move.repTime));
    if (move.perSide) { const n = Math.floor(rep / 2) + 1; return { label: `${move.name} ${move.en} ${n}/${move.perSide}（${rep % 2 ? '右' : '左'}）`, count: n, total: move.perSide }; }
    return { label: `${move.name} ${move.en} ${rep + 1}/${move.reps}`, count: rep + 1, total: move.reps };
  };
  function start() {
    if (running && !ending) return;
    if(blocks.includes(routine)||isStretch(routine)||isCalm(routine)||areaOf(routine))routine=FITNESS;
    course=state.course=null;
    state.summary=state.done=finished=null;
    if (!running) { floor?.reset(); copyPose(pose,upright); }
    resumeNormal();
    running = true; ending = false; stage = 0; t = 0; loops = 0;
    prepare(routine[stage]);
  }
  function stop() {
    if (!running || ending) return;
    resumeNormal();
    stopStep=!state.preparing && !pose.hop && ['jog','warmMarch','kneeTouch','kneeBend','dynSwing','march','easeMarch'].includes(state.move)?lastStep:0;
    copyPose(stopPrior,prior);
    ending = true; prepare(null); t = 0;
  }
  /** Jump to the move `id`: the body eases over `transition` into its first pose and its count restarts at 1; the loop then
   *  continues in order from there. Choosing the move already running restarts it. Returns false when idle or unknown. */
  function goTo(id) {
    if (coached && running && !ending && !course && typeof id==='string' && /^course-(1|3|5)$/.test(id)
        && (routine===FITNESS || blocks.includes(routine) || isStretch(routine) || isCalm(routine) || areaOf(routine))) {
      const minutes=Number(id.slice(-1));
      course=state.course={minutes, phase:-1, past:0, target:minutes*SPM, steps:0, skipped:0};
      advanceBlock(0,false);
      return true;
    }
    if (course) return false;
    // A programme switch shares the normal transition from the current pose.
    const next=(routine===FITNESS||routine===WARMUP||isStretch(routine)||isCalm(routine)||routine===JOG||areaOf(routine))?programs.get(id)??routine:routine;
    if(programs.has(id)&&next===routine)return false;
    const index = next!==routine?0:routine.findIndex((m) => m.id === id);
    if (!running || ending || index < 0) return false;
    playback.paused=false;
    if(next!==routine||slowUntil)resumeNormal();
    routine=next; state.area=areaOf(next); stage=index; t=0; jogRemainder=0; prepare(routine[stage]);
    return true;
  }
  function reset() {
    course=state.course=state.summary=state.done=state.exitRemaining=finished=null;
    recovery.source=null;
    floorPose.move=floorPose.run=null;
    resumeNormal();
    floor?.reset();
    passage=null;
    running=ending=state.active=state.ending=state.preparing=false;
    state.label='';
    state.move=null;
  }
  function update(dt, resumeWalk = false) {
    if (playback.paused) return state;
    if(!ending){copyPose(prior,pose);if(dt>0)lastStep=Math.min(.1,dt);}
    // A direction held during recovery can hurry the return to standing.
    // Never change a jump's gravity or its landing/catch in mid-air.
    if (ending && resumeWalk) dt *= 1 + .65 * sm((t - (passage?.catchTime ?? 0)) / .34);
    const step = playback.rate * Math.max(0, Math.min(routine===JOG&&!ending&&(!passage||passage.arrived) ? .5 : .1, Number.isFinite(dt) ? dt : 0));
    if (!running) { state.active = false; state.label = ''; state.move = null; state.moving = false; return state; }
    if (ending) {
      t+=step;
      const duration = passage?.duration ?? transition;
      if(t>duration-1e-8)t=duration;
      trans = Math.min(1, t / duration);
      // Finish the rig blend while the root is still planted. A movement
      // command can accelerate this clock independently of wall time.
      if (floor) state.exitRemaining = Math.max(0, duration - t);
      state.preparing = !!passage;
      state.tip = passage ? passage.poseAt(pose,t,upright) : floor ? '回到站姿' : '';
      if (!passage) transferPose(pose,from,upright,sm(trans));
      if(stopStep && t<.18){
        const k=t/stopStep*(1-t/.18)**2;
        for(const key of bodyKeys)
          pose[key]+=(from[key]-stopPrior[key])*k;
        for(let i=0;i<2;i++){
          const f=pose.feet[i],a=from.feet[i],b=stopPrior.feet[i];
          const planted=a.u<=footU(a.toe)+.05&&b.u<=footU(b.toe)+.05;
          for(const key of footKeys)f[key]+=(a[key]-b[key])*k;
          if(planted){f.u=footU(f.toe);}
          else f.u=Math.max(f.u,footU(f.toe));
        }
      }
      state.ending = true; state.label = state.tip; state.moving = true; state.active = true;
      if (trans >= 1) {
        const result=course?.finished ? {
          steps:course.steps, skipped:course.skipped, minutes:course.minutes,
          seconds:Math.round(course.past+course.duration)
        } : null;
        const done=finished;
        reset(); state.moving=false; state.summary=result; state.done=done;
      }
      return state;
    }
    // Free jogging has no loop boundary to reset the
    // clock. Carry rounding error into the next step so an exact minute,
    // the displayed footfall and the audio beat stay on the same frame.
    if (routine===JOG) {
      const delta=step-jogRemainder, next=t+delta;
      jogRemainder=(next-t)-delta;
      t=next;
    } else t+=step;
    if (slowUntil && t >= (passage?.duration??transition)+slowUntil.at) finishDemo();
    let move = routine[stage];
    // Each move starts with the transition: the body eases across to its first pose, then the reps begin.
    const lengthOf = (m) => (course && routine===JOG ? course.duration : moveLength(m)) - resume + (passage?.duration??transition);
    // Publish the last landing before changing blocks, even on a late frame.
    // Preserve the excess time rather than drifting every time we cross a boundary.
    if (course && routine===JOG && t>=lengthOf(move) && course.steps<course.target) {
      course.extra=t-lengthOf(move);
      t=lengthOf(move);
    } else if (t >= lengthOf(move)) {
      // Next move: the pose it starts from is wherever the last one ended, and the whole body eases across.
      t -= lengthOf(move);
      if (course && stage+1===routine.length) {
        if (course.phase===blocks.length-1) {
          course.finished=true;
          finished='course';
          stop();
          return update(0);
        }
        advanceBlock(t+(course.extra||0),false);
        course.extra=0;
      } else if ((isCalm(routine) || areaOf(routine)) && stage+1===routine.length) {
        // A calm set or an area set is done once: he stands down and goes on with his day.
        finished=areaOf(routine)??'calm';
        stop();
        return update(0);
      } else {
        stage = (stage+1)%routine.length;
        if (stage===0) loops++;
        // 太極 runs on without a pause: its next form starts where this one ended.
        if (flowsOn(move,routine[stage])) { passage={duration:0,arrived:true,poseAt:()=>''}; resume=0; }
        else prepare(routine[stage]);
      }
      move=routine[stage];
    }
    const duration=passage?.duration??transition;
    const tm = resume + Math.max(0, t - duration);
    movePose(target, move, tm);
    trans = duration ? Math.min(1, t/duration) : 1;
    // Visit the endpoint once, so the next instruction knows which support is planted.
    const phase = passage && !passage.arrived ? passage.poseAt(pose, t, target) : '';
    if (passage && trans >= 1) passage.arrived = true;
    if (trans >= 1) {
      copyPose(pose,target);
      const limit = releaseAt.get(move.id);
      if(limit) {
        const {side,edge}=stretchPhase(move,tm);
        recovery.source=edge>.08?move:null;
        recovery.side=side;
        recovery.edge=Math.min(edge,limit);
      } else recovery.source=null;
      floorPose.move = isYoga(move.id) ? move : null; floorPose.time = tm; floorPose.run = null;
    } else if (!passage) transferPose(pose,from,target,sm(trans));
    const info = stageLabel(move, tm);
    state.exitRemaining = null; state.active = true; state.ending = false; state.move = move.id; state.label = info.label; state.count = info.count; state.total = info.total;
    state.preparing=!!passage && t<duration;
    state.tip=state.preparing?phase:t<duration?'準備':info.tip||coaching(move,tm);
    if(state.preparing){state.count=0;state.label=move.name+'・'+phase;}
    if (course) {
      if (routine===JOG) course.steps=info.count;
      let seconds=course.duration-tm;
      for(let i=0;i<stage;i++) seconds-=moveLength(routine[i]);
      course.played=Math.max(0, Math.min(course.duration, course.duration-seconds));
      course.remaining=Math.max(0,Math.ceil(seconds-1e-9));
      course.moveName=move.name;
      course.index=stage+1;
    }
    state.series=routine===YOGA?'yoga':routine===TAICHI?'taichi':routine===BADUANJIN?'baduanjin':routine===DYNAMIC?'dynamic':routine===WARMUP?'warmup':routine===MOBILITY?'mobility':routine===STRETCH?'stretch':null;
    state.area=areaOf(routine);
    state.program=state.area?'area':isCalm(routine)?'calm':routine===JOG?'jog':isStretch(routine)?'stretch':routine===FITNESS||routine===WARMUP||routine===COOL?'fitness':null;
    state.direction=info.direction||'';
    state.seconds = tm; state.loops = loops; state.moving = true;
    return state;
  }
  return {
    start, stop, reset, goTo, update, coach,
    get routine() { return routine; }, get running() { return running; },
    // A planted recovery without a step plan still owns the body until
    // upright. Keep the FPV movement lock and dog clearance for that time.
    get rising() { return ending && (coached || !!passage); },
    get state() { return state; }, snapshot: () => copyPose(snapshot, pose)
  };
}
