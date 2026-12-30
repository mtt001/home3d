import { dailyStance } from './owner_daily_stance.js';
import {setKitchenActivity} from './kitchen_static.js';
import {serveLow,juiceStep} from './life_brew_schedule.js';
import {deskBreak} from './life_desk_pause.js';
import {returnLook} from './life_watch.js';
import { readGround, onTread, downhill } from './avatar_slope.js';
import {readerFocus} from './life_reader.js';
import {balanceSquat,loweredPose} from './face_posture.js';
import {handContacts} from './face_contacts.js';
import {expressive, followThrough} from './motion_dynamics.js';
import {createRelaxed, sightsFrom} from './owner_relaxed.js';

import {lifeRig} from './owner_life_pose.js';
import {createPlayPose,squeezeTurn} from './owner_play.js';
import { attachAvatarOutfit } from './avatar_outfit.js';
import {createSpine} from './avatar_spine.js';
import { createAvatarLeashes } from './avatar_leashes.js';
import * as Motion from './motion_polish.js';
import {createAlive} from './life_alive.js';
import {createSeated} from './life_seated.js';
import * as Pivot from './avatar_pivot.js';
import * as Stride from './fpv_stride.js';
import { makePose, copyPose, footU, DIMS } from './avatar_exercise.js';
import { makeFootwear } from './life_socks.js';
import { makeWardrobe } from './outfit_variants.js';
import { createDresser } from './outfit_choice.js';
import { inBed } from './life_rest.js';


// Barks heard so far: every avatar looks round when the count moves.
let barks=0;
globalThis.addEventListener?.('home3d:dog-cue',e=>{if(['bark','invite','chase','gaze'].includes(e.detail?.action))barks++;});

const TAU = Math.PI * 2;
const clampNumber = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Circular distance between two phases measured in cycles (0..0.5).
const cycleDistance = (a, b) => { const d = Math.abs(((a - b) % 1 + 1) % 1); return Math.min(d, 1 - d); };
const bump = (phase, centre, width) => Math.exp(-((cycleDistance(phase, centre) / width) ** 2));

/**
 * Two-bone reach (shoulder -> elbow -> wrist) on plain {x,y,z} points, no THREE needed.
 * `upper` and `fore` are the bone lengths, `pole` the side the elbow bends towards.
 * The goal is clamped into the reachable shell [|upper-fore|, upper+fore] (with a 0.5 %
 * margin so the elbow never locks straight); `out.clamped` says so and `out.short` is
 * how far the wrist stays from the goal. Writes into `out` (no allocation when given).
 */
export function solveTwoBone(shoulder, upper, fore, goal, pole, out = { elbow: { x: 0, y: 0, z: 0 }, wrist: { x: 0, y: 0, z: 0 } }, reachMax = 0.995) {
  let dx = goal.x - shoulder.x, dy = goal.y - shoulder.y, dz = goal.z - shoulder.z;
  const distance = Math.hypot(dx, dy, dz);
  const max = (upper + fore) * reachMax, min = Math.abs(upper - fore) * 1.005 + 1e-6;
  const reach = clampNumber(distance, min, max);
  if (distance > 1e-9) { dx /= distance; dy /= distance; dz /= distance; } else { dx = 0; dy = -1; dz = 0; }
  // Elbow offset: the part of `pole` perpendicular to the shoulder-goal line.
  let px = pole.x, py = pole.y, pz = pole.z;
  const along = px * dx + py * dy + pz * dz;
  px -= along * dx; py -= along * dy; pz -= along * dz;
  let pl = Math.hypot(px, py, pz);
  if (pl < 1e-6) { // pole parallel to the reach: any perpendicular will do
    px = -dz; py = 0; pz = dx; pl = Math.hypot(px, py, pz);
    if (pl < 1e-6) { px = 1; py = 0; pz = 0; pl = 1; }
  }
  px /= pl; py /= pl; pz /= pl;
  const a = (upper * upper + reach * reach - fore * fore) / (2 * reach);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  out.elbow.x = shoulder.x + dx * a + px * h; out.elbow.y = shoulder.y + dy * a + py * h; out.elbow.z = shoulder.z + dz * a + pz * h;
  out.wrist.x = shoulder.x + dx * reach; out.wrist.y = shoulder.y + dy * reach; out.wrist.z = shoulder.z + dz * reach;
  out.distance = distance; out.clamped = reach !== distance; out.short = Math.abs(distance - reach);
  return out;
}

/**
 * Arm reach on the avatar skeleton. `reachTo(target, side)` puts a point of the hand on a
 * world-space target: by default the wrist, or `contact` (a point in Palm-bone space, e.g.
 * the palm face) once the hand is turned to `hand` (a world quaternion). The arm bends
 * with the elbow down and out; targets out of reach are clamped onto the arm's shell and
 * the result reports the remaining error in root units (cm on the home plan).
 * `grip(side, amount, curl)` curls each finger (three segments) and the thumb (0 open .. 1 closed; `curl` is the finger angle summed over its joints at 1, 2.5 rad by default).
 * All changes are overlays: `restore()` puts every touched bone back.
 */
const FINGER_STAGGER = [0.9, 1, 1.06, 1.12], SEGMENT_SHARE = [0.36, 0.4, 0.24];
const FINGER_FAN = [0.035, 0, -0.035, -0.065];
const REST_MCP = [20, 25, 32, 40].map(d => d * Math.PI / 180);
const FINGER_RATE = 396 * Math.PI / 180;
let makeFreeHands=null;
export function createArmReach({ THREE, root, parts }) {
  const sides = {
    L: { arm: parts.armL, fore: parts.foreL, palm: parts.palmL, sign: -1 },
    R: { arm: parts.armR, fore: parts.foreR, palm: parts.palmR, sign: 1 }
  };
  const hands = Object.values(sides);
  const previousFingers = hands.map(s => Array.from({length: 12}, () => new THREE.Quaternion()));
  let fingersReady = false;
  for (const s of hands) {
    s.neutralPalm = s.palm?.quaternion.clone();
    s.middle = s.palm?.children.find((b) => b.isBone && /^middlehand/i.test(b.name)) ?? null;
    // Outfit finger bones fseg-<side>-<finger>-a|b|c; without them MiddleHand curls.
    s.fingers = [];
    s.palm?.traverse((b) => { const m = b.isBone && /^fseg-[lr]-(\d)-([abc])$/.exec(b.name); if (m) (s.fingers[+m[1]] ??= [])[m[2].charCodeAt(0) - 97] = b; });
    const thumb = (node) => node?.children.find((b) => b.isBone && /^thumb1/i.test(b.name));
    s.thumb = thumb(s.palm) ?? thumb(s.middle) ?? null;
    if (s.thumb) s.thumbRest = new THREE.Vector3();
  }
  const saved = new Map(), touched = new Set();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion(), qd = new THREE.Quaternion();
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), vd = new THREE.Vector3();
  const shoulder = new THREE.Vector3(), elbow = new THREE.Vector3(), wrist = new THREE.Vector3(), goal = new THREE.Vector3();
  const pole = new THREE.Vector3(), scaleV = new THREE.Vector3(), axis = new THREE.Vector3();
  const palmFrame = new THREE.Quaternion();
  const collarSeen = new Set(), collarDir = new THREE.Vector3(), collarAim = new THREE.Vector3();
  const collarUp = new THREE.Vector3(), collarForward = new THREE.Vector3(), collarQ = new THREE.Quaternion();
  const collarParentQ = new THREE.Quaternion();
  let collarParent = null;
  const solved = { elbow: { x: 0, y: 0, z: 0 }, wrist: { x: 0, y: 0, z: 0 } };
  const result = { error: 0, reachable: true, wrist: new THREE.Vector3() };
  const at = (bone, v) => bone.getWorldPosition(v);
  function keep(bone) {
    if (touched.has(bone)) return;
    let q = saved.get(bone);
    if (!q) { q = new THREE.Quaternion(); saved.set(bone, q); }
    q.copy(bone.quaternion); touched.add(bone);
  }
  function restore() {
    for (const bone of touched) bone.quaternion.copy(saved.get(bone));
    for (const s of hands) if (s.thumbMoved) {
      s.thumb.position.copy(s.thumbRest);
      s.thumbMoved = false;
    }
    touched.clear();
    collarSeen.clear();
    collarParent = null;
  }
  // Apply a world-space rotation `q` to `bone` about its own joint, blended by weight.
  function turn(bone, q, weight = 1, local = false) {
    if (weight <= 0) return;
    keep(bone);
    bone.parent.getWorldQuaternion(qa);
    qb.copy(qa).invert().multiply(q).multiply(qa).multiply(bone.quaternion);
    if (weight >= 1) bone.quaternion.copy(qb); else bone.quaternion.slerp(qb, weight);
    if(local)bone.updateWorldMatrix(true,false);
    else bone.updateMatrixWorld(true);
  }
  // Swing `bone` so its child joint `end` points at world `target`.
  function aim(bone, end, target, weight, local) {
    at(bone, va); at(end, vb);
    vb.sub(va); vc.copy(target).sub(va);
    if (vb.lengthSq() < 1e-12 || vc.lengthSq() < 1e-12) return;
    qc.setFromUnitVectors(vb.normalize(), vc.normalize());
    turn(bone, qc, weight, local);
  }
  /**
   * @param {THREE.Vector3} target world point
   * @param {'L'|'R'} side
   * @param {object} [o] weight 0..1, hand (world quaternion), palmWeight (orientation only), contact (palm space), brace (0..1 floor support), run (0..1 jogging arm guide), elbowOut (lateral pole bias), relax (0..1 swivel the elbow round the shoulder–wrist line until the forearm meets the hand; the hand stays put), tuck (0..1 let the elbows hang by the ribs, not behind the back, for handwork close to the chest)
   */
  function reachTo(target, side = 'R', { weight = 1, hand = null, contact = null, palmWeight = 1, wristLimits = null, brace = 0, run = 0, overhead = 0, armArc = 0, cross = 0, elbowOut = 0, relax = 0, tuck = 0, bend = null, bendWeight = 0, wind = false, localSolve = false, shoulderFollow = true } = {}) {
    const s = sides[side === 'L' || side === 'left' ? 'L' : 'R'];
    result.error = 0; result.reachable = true;
    if (!s.arm || !s.fore || !s.palm || weight <= 0) return result;
    if(localSolve)root.updateWorldMatrix(true,false);
    else root.updateMatrixWorld(true);
    const rootScale = root.getWorldScale(scaleV).x || 1;
    goal.copy(target);
    // Only the supporting palm carries weight through the heel of the
    // hand. Compensate for the rounded, thinner palm of the outfit.
    if (brace && s.fingers.length) goal.y -= .74 * rootScale * brace;
    if (hand && contact) {
      // Wrist = target minus the contact point carried by the requested hand orientation.
      const palmScale = s.palm.getWorldScale(scaleV).x;
      goal.sub(vd.copy(contact).multiplyScalar(palmScale).applyQuaternion(hand));
    }
    // Let the collarbone carry some of a reach before solving the arm.
    // Repeated solves for the same grip share the socket for this frame.
    const collar = s.arm.parent;
    if (shoulderFollow && collar?.isBone && /^shoulder/i.test(collar.name) && !collarSeen.has(collar)) {
      collarSeen.add(collar);
      if (localSolve) at(s.arm, shoulder); else shoulder.setFromMatrixPosition(s.arm.matrixWorld);
      collarAim.copy(goal).sub(shoulder).normalize();
      collarUp.set(0, 1, 0).applyQuaternion(root.quaternion);
      collarForward.set(0, 0, -1).applyQuaternion(root.quaternion);
      const elevation = Math.asin(clampNumber(collarAim.dot(collarUp), -1, 1));
      const lift = Math.min(25 * Math.PI / 180, Math.max(0, elevation - Math.PI / 6) / 3);
      const forward = Math.max(0, collarAim.dot(collarForward));
      collarDir.copy(shoulder).sub(vc.setFromMatrixPosition(collar.matrixWorld)).normalize();
      collarAim.copy(collarDir).addScaledVector(collarUp, lift)
        .addScaledVector(collarForward, .085 * forward * forward).normalize();
      if (lift || forward) {
        collarQ.setFromUnitVectors(collarDir, collarAim);
        if (collarParent !== collar.parent) {
          collarParent = collar.parent;
          collarParent.matrixWorld.decompose(collarUp, collarParentQ, collarDir);
        }
        collarQ.premultiply(qb.copy(collarParentQ).invert()).multiply(collarParentQ);
        keep(collar);
        collar.quaternion.slerp(collarQ.multiply(collar.quaternion), weight);
        collar.updateMatrix();
        collar.matrixWorld.multiplyMatrices(collar.parent.matrixWorld, collar.matrix);
        s.arm.matrixWorld.multiplyMatrices(collar.matrixWorld, s.arm.matrix);
        s.fore.matrixWorld.multiplyMatrices(s.arm.matrixWorld, s.fore.matrix);
        s.palm.matrixWorld.multiplyMatrices(s.fore.matrixWorld, s.palm.matrix);
      }
    }
    if (localSolve) {
      at(s.arm, shoulder); at(s.fore, elbow); at(s.palm, wrist);
    } else {
      shoulder.setFromMatrixPosition(s.arm.matrixWorld);
      elbow.setFromMatrixPosition(s.fore.matrixWorld);
      wrist.setFromMatrixPosition(s.palm.matrixWorld);
    }
    const upper = shoulder.distanceTo(elbow), fore = elbow.distanceTo(wrist);
    // Elbow down, out to its own side and a little back (root +Z is behind the owner).
    root.getWorldQuaternion(qa);
    // Pull the raised elbow inward only as the arm folds. At full reach
    // the pole and the forearm would otherwise coincide over the crown.
    const folded=overhead ? overhead*clampNumber(2.2*(1-shoulder.distanceTo(goal)/(upper+fore)),0,1) : 0;
    const reach=clampNumber((s.sign*armArc-1.9)/.98,0,1);
    const assist=reach*reach*(3-2*reach);
    const raised=clampNumber((-s.sign*armArc-1.9)/.98,0,1);
    const cradle = Math.max(0, s.sign * cross);
    // The arm lying across the chest bends forward, away from the shirt, not down into it.
    const across = Math.max(0, -s.sign * cross);
    // The triceps helper reaches behind the head: its elbow stays out and
    // high and its forearm passes behind the skull, never across the face.
    const over=Math.sin(Math.PI*assist); // only while the helper travels
    pole.set((.55 - .2*tuck + elbowOut + .04*brace - .40*run - .46*folded - 2.2*assist + 1.34*over + .31*raised) * s.sign,
      -1 + brace + 2*overhead + 2*assist + 2.05*over + .85*across, .3 + .66*brace - .46*overhead + 3.2*assist - .96*raised - .94*cradle - 2.3*across - .5*tuck).applyQuaternion(qa);
    // A form that names where the elbow goes (string arm, fists at the waist).
    if (bend && bendWeight > 0) pole.lerp(va.copy(bend).multiplyScalar(2), clampNumber(bendWeight, 0, 1));
    solveTwoBone(shoulder, upper, fore, goal, pole, solved, .995 + .004 * brace);
    elbow.set(solved.elbow.x, solved.elbow.y, solved.elbow.z);
    wrist.set(solved.wrist.x, solved.wrist.y, solved.wrist.z);
    aim(s.arm, s.fore, elbow, weight, localSolve);
    aim(s.fore, s.palm, wrist, weight, localSolve);
    if (hand) {
      keep(s.palm);
      s.palm.parent.getWorldQuaternion(qa);
      qb.copy(qa).invert().multiply(hand);
      const share = weight * clampNumber(palmWeight, 0, 1);
      if (wind) windPalm(s, qb, share); else s.palm.quaternion.slerp(qb, share);
      if (brace > 0) {
        // Ease the resting fingertip curl and fan the digits for support.
        // Use keep() so releasing a hand also restores the original grip.
        for (let i = 0; i < s.fingers.length; i++) {
          const chain = s.fingers[i];
          if (!chain?.[0]) continue;
          const rootJoint = chain[0];
          keep(rootJoint);
          rootJoint.rotateZ(-s.sign * (i - 1.5) * .066 * brace * weight);
          rootJoint.rotateX((.042 + .015 * i) * brace * weight);
          if (chain[2]) {
            keep(chain[2]);
            chain[2].rotateX(.054 * brace * weight);
          }
        }
      }
      if(localSolve)s.palm.updateWorldMatrix(true,false);
      else s.palm.updateMatrixWorld(true);
      if (relax > 0) straightenWrist(s, weight * clampNumber(relax, 0, 1),localSolve);
      if (wristLimits) limitWrist(s, wristLimits);
    }
    at(s.palm, result.wrist);
    result.reachable = !solved.clamped;
    result.error = result.wrist.distanceTo(goal) / rootScale;
    return result;
  }
  // Restrict the forearm direction in palm space while preserving the requested roll.
  // Turn the hand towards `goal` the way a forearm can: the twist goes inwards, never whichever way
  // is shorter. Halfway to palms together overhead the shortest way changed sides in one frame.
  const windTwist = new THREE.Quaternion(), windSwing = new THREE.Quaternion(), still = new THREE.Quaternion(), windAxis = new THREE.Vector3();
  function windPalm(s, goal, share) {
    const q = s.palm.quaternion, axis = windAxis.copy(s.palm.position).normalize();
    windSwing.copy(goal).multiply(windTwist.copy(q).invert());
    let angle = 2 * Math.atan2(windSwing.x * axis.x + windSwing.y * axis.y + windSwing.z * axis.z, windSwing.w);
    const centre = s.sign * Math.PI / 2;
    angle -= 2 * Math.PI * Math.round((angle - centre) / (2 * Math.PI));
    windSwing.multiply(windTwist.setFromAxisAngle(axis, -angle)).slerp(still, 1 - share);
    q.premultiply(windTwist.setFromAxisAngle(axis, angle * share)).premultiply(windSwing);
  }
  function limitWrist(s, limits) {
    at(s.arm, shoulder); at(s.fore, elbow); at(s.palm, wrist);
    s.palm.getWorldQuaternion(qd);
    const local = vd.copy(wrist).sub(elbow).normalize().applyQuaternion(qc.copy(qd).invert());
    const side = Math.atan2(local.x, local.y);
    const flex = Math.atan2(local.z, local.y);
    const maxSide = (limits.side ?? 30) * Math.PI / 180;
    const flexMin = -(limits.extension ?? 70) * Math.PI / 180;
    const flexMax = (limits.flexion ?? limits.flex ?? 75) * Math.PI / 180;
    const nextSide = clampNumber(side, -maxSide, maxSide);
    const nextFlex = clampNumber(flex, flexMin, flexMax);
    if (!limits.history && Math.abs(nextSide - side) < 1e-6 && Math.abs(nextFlex - flex) < 1e-6) return;
    // Keep the cup and fingers registered. Search only a bounded swivel
    // about the shoulder-wrist line, holding both endpoints and palm fixed.
    if(limits.fixedGrip){
      const pivot=va.copy(wrist).sub(shoulder).normalize();
      let best=Infinity,turnBy=0;
      for(let i=-20;i<=20;i++){
        const a=i*(limits.swivel??1.1)/20;
        const dir=vb.copy(wrist).sub(elbow).applyAxisAngle(pivot,a).applyQuaternion(qc);
        const lateral=Math.max(0,Math.abs(Math.atan2(dir.x,dir.y))-maxSide);
        const bend=Math.atan2(dir.z,dir.y);
        const loss=lateral*lateral+Math.max(0,bend-flexMax,flexMin-bend)**2+.0005*a*a;
        if(loss<best){best=loss;turnBy=a;}
      }
      const excess=Math.max(Math.abs(nextSide-side),Math.abs(nextFlex-flex));
      let swivel=turnBy*Math.min(1,excess/.38);
      const past=limits.history;
      if(past){
        // The pose clock also runs backwards: a cup put back early retraces its way (finishCoffee).
        const dt=Math.abs(limits.time-past.t);
        const maxStep=(limits.rate??2.4)*dt;
        swivel*=limits.weight;
        if(past.t!=null&&dt<.12)
          swivel=past.angle+clampNumber(swivel-past.angle,-maxStep,maxStep);
        past.angle=swivel;past.t=limits.time;
      }
      turn(s.arm,qc.setFromAxisAngle(pivot,swivel));
      s.palm.parent.getWorldQuaternion(qa);
      s.palm.quaternion.copy(qa.invert().multiply(qd));
      s.palm.updateMatrixWorld(true);
      return;
    }
    va.set(Math.tan(nextSide), 1, Math.tan(nextFlex)).normalize();
    vb.copy(local);
    qb.setFromUnitVectors(va, vb);
    qd.multiply(qb);
    s.palm.parent.getWorldQuaternion(qa);
    s.palm.quaternion.copy(qa.invert().multiply(qd));
    s.palm.updateMatrixWorld(true);
  }
  // A wrist folds when the elbow sits on the wrong side of the hand. The elbow is free to
  // circle the shoulder–wrist line, so pick the point on it that lines the forearm up best.
  function straightenWrist(s, weight, local = false) {
    at(s.arm, shoulder); at(s.fore, elbow); at(s.palm, wrist);
    s.palm.getWorldQuaternion(qd);
    const fingers = vd.set(0, 1, 0).applyQuaternion(qd);
    const axis = va.copy(wrist).sub(shoulder).normalize();
    const out = vb.copy(elbow).sub(shoulder);
    out.addScaledVector(axis, -out.dot(axis)).normalize();
    const side = vc.crossVectors(axis, out);
    const angle = Math.atan2(-side.dot(fingers), -out.dot(fingers));
    turn(s.arm, qc.setFromAxisAngle(axis, clampNumber(angle, -1.4, 1.4) * weight),1,local);
    s.palm.parent.getWorldQuaternion(qa);
    s.palm.quaternion.copy(qa.invert().multiply(qd));
    if(local)s.palm.updateWorldMatrix(true,false);
    else s.palm.updateMatrixWorld(true);
  }
  /** Curl the mitten fingers (MiddleHand) towards the palm face and swing the thumb in. */
  function grip(side, amount, curl = 2.5, roll = 0, opposition = 0, rest = 0, restPulse = 0, restScale = 1) {
    const s = sides[side === 'L' || side === 'left' ? 'L' : 'R'];
    if (!s.palm || !(amount > 0 || rest > 0)) return;
    const k = clampNumber(amount, 0, 1);
    // Rotate about the long axis of a free hand. Leave the wrist point
    // where the arm solver put it, including on the first and final beat.
    if (roll) {
      keep(s.palm);
      s.palm.rotateY(-s.sign*roll);
      s.palm.updateMatrixWorld(true);
    }
    s.palm.getWorldQuaternion(qa);
    if(rest)palmFrame.copy(qa);
    // Palm space: +Y runs to the fingertips, -Z is the palm face. `curl` is the angle summed over a finger's three
    // joints at k = 1; the little finger closes a little more than the index.
    if (s.fingers.length) {
      axis.set(1, 0, 0).applyQuaternion(qa);
      for (let f = 0; f < s.fingers.length; f++) {
        if(rest)axis.set(1, 0, 0).applyQuaternion(palmFrame);
        const stagger = FINGER_STAGGER[f] ?? 1;
        const relaxed = (REST_MCP[f] ?? REST_MCP[3]) + restPulse + (s.sign > 0 ? .025 : 0);
        const total = curl * k * stagger * (1-rest) + (relaxed / SEGMENT_SHARE[0] * restScale + restPulse * (1-restScale)) * rest;
        for (let j = 0; j < 3; j++) if (s.fingers[f]?.[j])
          turn(s.fingers[f][j], qc.setFromAxisAngle(axis, -total * SEGMENT_SHARE[j]));
        if (restScale !== 1 && rest > 0 && s.fingers[f]?.[0]) {
          axis.set(0, 0, 1).applyQuaternion(s.palm.getWorldQuaternion(thumbParent));
          turn(s.fingers[f][0], qc.setFromAxisAngle(axis, s.sign * FINGER_FAN[f] * rest * .5));
        }
      }
    } else if (s.middle) {
      turn(s.middle, qc.setFromAxisAngle(axis.set(1, 0, 0).applyQuaternion(qa), -curl * 0.5 * k));
    }
    if (s.thumb) {
      turn(s.thumb, qc.setFromAxisAngle(axis.set(0, 1, 0).applyQuaternion(rest?palmFrame:qa), -s.sign * (.7*k*(1-opposition) + .22*rest)));
      if (opposition && s.fingers.length) {
        // The GLB thumb origins differ between hands. Fold from the
        // web of the fitted thumb, keeping that point planted in the palm.
        if (!s.thumbMoved) s.thumbRest.copy(s.thumb.position);
        s.thumbMoved = true;
        s.palm.getWorldQuaternion(qa);
        s.thumb.parent.getWorldQuaternion(qb);
        qa.premultiply(qb.invert());
        axis.set(-.87, 0, -s.sign*.49).normalize().applyQuaternion(qa);
        qc.setFromAxisAngle(axis, .55*opposition);
        va.set(-s.sign*.063, .016, -.007);
        s.thumb.parent.worldToLocal(s.palm.localToWorld(va));
        s.thumb.position.sub(va).applyQuaternion(qc).add(va);
        s.thumb.quaternion.premultiply(qc);
        s.thumb.updateMatrixWorld(true);
      }
    }
  }
  // Rotate the thumb about the web, keeping its base in the thenar pad.
  const thumbPivot = new THREE.Vector3(), thumbVector = new THREE.Vector3(), thumbGoal = new THREE.Vector3();
  const thumbLocal = new THREE.Vector3(), thumbTurn = new THREE.Quaternion(), thumbParent = new THREE.Quaternion(), thumbParentInv = new THREE.Quaternion();
  function aimThumb(side, worldGoal, weight) {
    const s = sides[side], thumb = s?.thumb;
    if (!thumb?.userData.handTip || weight <= 0) return;
    if (!s.thumbMoved) s.thumbRest.copy(thumb.position);
    s.thumbMoved = true;
    keep(thumb);
    s.palm.localToWorld(thumbPivot.set(-s.sign*.063, .016, -.007));
    thumb.localToWorld(thumbVector.fromArray(thumb.userData.handTip)).sub(thumbPivot).normalize();
    thumbGoal.copy(worldGoal).sub(thumbPivot).normalize();
    thumbTurn.setFromUnitVectors(thumbVector, thumbGoal);
    thumbTurn.slerp(qd.identity(), 1 - weight);
    thumb.parent.getWorldQuaternion(thumbParent);
    thumbTurn.premultiply(thumbParentInv.copy(thumbParent).invert()).multiply(thumbParent);
    thumbLocal.copy(thumbPivot);
    thumb.parent.worldToLocal(thumbLocal);
    thumb.position.sub(thumbLocal).applyQuaternion(thumbTurn).add(thumbLocal);
    thumb.quaternion.premultiply(thumbTurn);
    thumb.updateMatrixWorld(true);
  }
  function shiftThumb(side, delta) {
    const s=sides[side], thumb=s?.thumb;
    if (!thumb) return;
    if (!s.thumbMoved) s.thumbRest.copy(thumb.position);
    s.thumbMoved=true;
    const a=thumb.parent.worldToLocal(thumb.getWorldPosition(new THREE.Vector3()));
    const b=thumb.parent.worldToLocal(thumb.getWorldPosition(new THREE.Vector3()).add(delta));
    thumb.position.add(b.sub(a));
    thumb.updateMatrixWorld(true);
  }
  // Cap the sum of the three joint rotations of each finger. Local rotations
  // remain overlays, so interrupted gestures can return to the mixer pose.
  function settleFingers(dt, reset = false, limit = true) {
    const max = FINGER_RATE * Math.max(0, dt) / 3;
    for (let h = 0; h < 2; h++) for (let f = 0; f < hands[h].fingers.length; f++) {
      const chain = hands[h].fingers[f];
      for (let j = 0; j < 3; j++) {
        const bone = chain?.[j], prev = previousFingers[h][f*3+j];
        if (!bone || !prev) continue;
        if (fingersReady && !reset && limit) {
          const angle = prev.angleTo(bone.quaternion);
          if (angle > max && angle > 1e-8) {
            keep(bone);
            qc.copy(bone.quaternion);
            bone.quaternion.copy(prev).slerp(qc, max / angle);
          }
        }
        prev.copy(bone.quaternion);
      }
    }
    fingersReady = true;
  }
  // Solve both arms before guiding the opposite hand to the actual
  // elbow. Fade out before unfolding, even on a mid-stretch interruption.
  function cupElbow(arc, weight) {
    const t = clampNumber((Math.abs(arc) - 2.52) / .6, 0, 1);
    const k = weight * t*t*(3-2*t);
    const raised = arc > 0 ? sides.L : sides.R;
    const other = arc > 0 ? sides.R : sides.L;
    if (!k || !raised.fore || !raised.palm || !other.palm) return;
    // The free hand relaxes down the back, instead of pointing away.
    va.set(0, 1, 0).applyQuaternion(raised.palm.getWorldQuaternion(qa));
    turn(raised.palm, qc.setFromUnitVectors(va, vb.set(0, -1, 0)), .43*k);
    grip(arc > 0 ? 'L' : 'R', .1*k);

    // Aim the open hand just over the sleeve, then curl its fingers.
    // Limit the turn so a distant elbow never torques the wrist.
    const scale = root.getWorldScale(scaleV).x;
    at(raised.fore, goal).y += 5.2*scale;
    goal.sub(at(other.palm, wrist));
    if (goal.lengthSq() < 1e-10) return;
    va.set(0, 1, 0).applyQuaternion(other.palm.getWorldQuaternion(qa));
    qc.setFromUnitVectors(va, goal.normalize());
    turn(other.palm, qc, k * (.5 / Math.max(.5, va.angleTo(goal))));
    grip(arc > 0 ? 'R' : 'L', .34*k);
  }
  // Support a cross-body stretch on the sleeve, just above the
  // elbow. Both arms have been solved, including the idle clip's sway.
  function supportSleeve(cross, weight) {
    const arm = cross > 0 ? sides.L : sides.R;
    const support = cross > 0 ? sides.R : sides.L;
    if (!arm.fore || !arm.arm || !support.palm) return;
    const k = Math.abs(cross) * weight;
    const scale = root.getWorldScale(scaleV).x;
    at(arm.fore, goal).lerp(at(arm.arm, shoulder), .21);
    // Bring the fingers up under the sleeve, allowing for its radius.
    goal.addScaledVector(vb.set(0, -3.4, -4.2).applyQuaternion(root.getWorldQuaternion(qa)), scale);
    goal.sub(at(support.palm, wrist));
    if (goal.lengthSq() < 1e-10) return;
    va.set(0, 1, 0).applyQuaternion(support.palm.getWorldQuaternion(qa));
    qc.setFromUnitVectors(va, goal.normalize());
    turn(support.palm, qc, k * (.66 / Math.max(.66, va.angleTo(goal))));
    grip(cross > 0 ? 'R' : 'L', .3 * k);
  }
  function boundCarryWrist(side, maxAngle) {
    const s=sides[side], palm=s.palm;
    if(!palm||!s.neutralPalm)return false;
    const angle=palm.quaternion.angleTo(s.neutralPalm);
    if(angle<=maxAngle)return false;
    keep(palm);
    palm.quaternion.slerp(s.neutralPalm,1-maxAngle/angle);
    palm.updateWorldMatrix(true,false);
    return true;
  }
  const freeHand=(side,weight,phase,dt,walking,blend)=>freeHands?.(side,weight,phase,dt,walking,blend);
  const freeHands=makeFreeHands?.({THREE,parts,sides,turn,clampNumber,root});
  // Keep target history in world space. Interpolating joint rotations can
  // swing the elbow around a nearly straight arm even when the wrist barely
  // moves. Blend the target and pole before the fixed-length solve instead.
  const motion=hands.map(()=>({
    wrist:new THREE.Vector3(),elbow:new THREE.Vector3(),shoulder:new THREE.Vector3(),hand:new THREE.Quaternion(),trail:0
  }));
  const mShoulder=new THREE.Vector3(),mElbow=new THREE.Vector3(),mWrist=new THREE.Vector3(),
    mTarget=new THREE.Vector3(),mDir=new THREE.Vector3(),mPole=new THREE.Vector3(),
    mGoalElbow=new THREE.Vector3(),mGoalWrist=new THREE.Vector3(),mCheck=new THREE.Vector3(),
    mTurn=new THREE.Quaternion(),mHand=new THREE.Quaternion(),mIdentity=new THREE.Quaternion();
  const motionReach={hand:mHand,bend:mPole,bendWeight:1,shoulderFollow:false};
  // While he walks, last frame's hands first travel with his body, so that
  // the limits are on the swing of the arms, not on how fast he goes.
  const mTravel=new THREE.Matrix4(),mBody=new THREE.Matrix4();
  let motionReady=false;
  function finishMotion(dt,active,freeTransition=false,walking=false,passing=false,release=false){
    if(!sides.L.arm||!sides.R.arm)return;
    let pending=false;
    if(active&&motionReady&&dt>0){
      const ease=1-Math.exp(-dt/.07),speed=(release?70:walking?(passing?330:240):freeTransition?180:360*.8)*dt,
        elbowSpeed=(release?70:walking?600:freeTransition?120:168)*dt,turnRate=release?3:10;
      if(walking){
        mTravel.multiplyMatrices(root.matrixWorld,mBody);
        mTurn.setFromRotationMatrix(mTravel);
        for(let i=0;i<2;i++){
          const old=motion[i];
          old.wrist.applyMatrix4(mTravel);old.elbow.applyMatrix4(mTravel);old.hand.premultiply(mTurn);
        }
      }
      for(let i=0;i<2;i++){
        const s=hands[i],old=motion[i];
        s.arm.getWorldPosition(mShoulder);
        s.fore.getWorldPosition(mGoalElbow);
        s.palm.getWorldPosition(mGoalWrist);
        s.palm.getWorldQuaternion(mHand);
        const upper=mShoulder.distanceTo(mGoalElbow),fore=mGoalElbow.distanceTo(mGoalWrist);
        // Track an already reachable drawing exactly. In particular, a page
        // edge and its palm must remain in contact during a slow page turn.
        // A hand that has trailed closes the last few centimetres over a tenth
        // of a second, not in the one frame in which it comes within reach.
        if(mGoalElbow.distanceTo(old.elbow)<=elbowSpeed&&mGoalWrist.distanceTo(old.wrist)<=speed&&
          old.hand.angleTo(mHand)<=turnRate*dt){
          old.trail=walking?0:Math.max(0,old.trail-dt/.1);
          if(old.trail<=1e-6)continue;
        }else old.trail=1;
        const follow=1-(1-ease)*old.trail;
        pending=true;
        if(walking){
          // Limit the wrist directly. Projecting an interpolated elbow first
          // can move the wrist farther when the shoulder is turning.
          const distance=old.wrist.distanceTo(mGoalWrist);
          mTarget.copy(old.wrist).lerp(mGoalWrist,distance?Math.min(1,speed/distance):1);
          mDir.copy(mTarget).sub(mShoulder).normalize();
          mPole.copy(mGoalElbow).sub(mShoulder);
          mPole.addScaledVector(mDir,-mPole.dot(mDir)).normalize();
          const angle=old.hand.angleTo(mHand);
          mTurn.copy(mHand);
          mHand.copy(old.hand).slerp(mTurn,angle?Math.min(1,turnRate*dt/angle):1);
          reachTo(mTarget,i?'R':'L',motionReach);
          continue;
        }
        let lo=0,hi=follow;
        // Project each candidate onto the two fixed-length segments. This
        // keeps a moving shoulder from sending the elbow around the pole.
        for(let j=0;j<12;j++){
          const k=(lo+hi)/2;
          mCheck.copy(old.elbow).lerp(mGoalElbow,k).sub(mShoulder).setLength(upper).add(mShoulder);
          mTarget.copy(old.wrist).lerp(mGoalWrist,k).sub(mCheck).setLength(fore).add(mCheck);
          if(mCheck.distanceTo(old.elbow)<=elbowSpeed&&mTarget.distanceTo(old.wrist)<=speed)lo=k;else hi=k;
        }
        mCheck.copy(old.elbow).lerp(mGoalElbow,lo).sub(mShoulder).setLength(upper).add(mShoulder);
        mTarget.copy(old.wrist).lerp(mGoalWrist,lo).sub(mCheck).setLength(fore).add(mCheck);
        mDir.copy(mTarget).sub(mShoulder).normalize();
        mPole.copy(mCheck).sub(mShoulder);
        mPole.addScaledVector(mDir,-mPole.dot(mDir)).normalize();
        const angle=old.hand.angleTo(mHand);
        mTurn.copy(mHand);
        mHand.copy(old.hand).slerp(mTurn,angle?Math.min(follow,turnRate*dt/angle):1);
        reachTo(mTarget,i?'R':'L',motionReach);
      }
    }
    for(let i=0;i<2;i++){
      const s=hands[i],m=motion[i];
      if(!pending)m.trail=0;
      s.palm.getWorldPosition(m.wrist);
      s.arm.getWorldPosition(m.shoulder);
      s.fore.getWorldPosition(m.elbow);
      s.palm.getWorldQuaternion(m.hand);
    }
    mBody.copy(root.matrixWorld).invert();
    motionReady=true;
    return pending;
  }
  return { rememberFree:()=>freeHands?.remember(), resetFree:()=>freeHands?.reset(), reachTo, finishMotion, grip, restore, turn, sides, cupElbow, supportSleeve, limitWrist, boundCarryWrist, settleFingers, aimThumb, shiftThumb, freeHand, stride:(side,weight,cycle,pace)=>freeHands?.stride(side,weight,cycle,pace), tuck:(side,weight)=>freeHands?.tuck(side,weight) };
}

/**
 * Procedural body language layered over the walk and idle clips. Only bone
 * transforms change (no meshes, no allocations after construction). All
 * angles are rotations about the model's own axes: +X is the character's left,
 * +Y is up and +Z is forward. "Pitch" is positive when the limb swings forward.
 *
 * The Man_Walk clip puts the left foot furthest forward at cycle phase 0.25,
 * and the right foot at 0.75; legL = cos(2*pi*(phase-0.25)) is the left foot's
 * forward amount, so the arms follow -legL (opposite arm and leg).
 */
const STRIKE_AT = .21;   // a heel lands this far ahead of him, of a walk cycle
export function createAvatarGait({ THREE, model, bones, root = model, soleHeight }) {
  const side = (base, s) => bones[`${base}${s}`] ?? bones[`${base}.${s}`] ?? null;
  const parts = {
    abdomen: bones.abdomen ?? null, torso: bones.torso ?? null,
    armL: side('upperarm', 'l'), armR: side('upperarm', 'r'),
    foreL: side('lowerarm', 'l'), foreR: side('lowerarm', 'r'),
    palmL: side('palm', 'l'), palmR: side('palm', 'r'),
    thighL: side('upperleg', 'l'), thighR: side('upperleg', 'r'),
    shinL: side('lowerleg', 'l'), shinR: side('lowerleg', 'r'),
    footL: side('foot', 'l'), footR: side('foot', 'r')
  };
  const ready = Boolean(parts.abdomen && parts.torso && parts.armL && parts.armR && parts.foreL && parts.foreR &&
    parts.palmL && parts.palmR && parts.thighL && parts.thighR && parts.shinL && parts.shinR && parts.footL && parts.footR);
  const saved = new Map();
  for (const bone of Object.values(parts)) if (bone) saved.set(bone, new THREE.Quaternion());
  const shoulders = [side('shoulder','l'), side('shoulder','r')];
  const clavicleRest = shoulders.map(b => b ? b.position.clone() : null);
  const shirtGuides = ['l','r'].map(s => parts.torso?.getObjectByName?.('shirt-yoke-'+s));
  const armAtRest = new THREE.Vector3();
  let rolledShoulders = false;
  const spine = createSpine(THREE, parts.torso);
  for (const bone of shoulders) if (bone) saved.set(bone, new THREE.Quaternion());
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const qDelta = new THREE.Quaternion(), qParent = new THREE.Quaternion(), qInverse = new THREE.Quaternion();
  const ankles = [new THREE.Vector3(), new THREE.Vector3()];
  const tip = new THREE.Vector3(), localTip = new THREE.Vector3();
  const inverseModel = new THREE.Matrix4();
  const pointA = new THREE.Vector3(), pointB = new THREE.Vector3();
  let touched = false;

  // ---- Foot plant (R3). Walking feet follow an analytic path in the avatar's own frame: while a foot is on the
  // ground it moves back at exactly the speed the avatar travels (the walk cycle advances with travelled distance,
  // so that is linear in phase), then it swings forward and lands one stride later. Standing feet are planted in
  // the world and step to catch up when the body turns. Two-bone leg IK then puts hip, knee and ankle through
  // those points. Everything below is preallocated; nothing allocates per frame.
  const bodyBone = bones.body ?? null, hipsBone = bones.hips ?? null;
  const bodyRest = new THREE.Vector3(), bodyQuatRest = new THREE.Quaternion(), hipsRest = new THREE.Quaternion();
  const leg = [0, 1].map((i) => ({
    thigh: i ? parts.thighR : parts.thighL, shin: i ? parts.shinR : parts.shinL, foot: i ? parts.footR : parts.footL,
    sign: i ? -1 : 1, thighAxis: new THREE.Vector3(), shinAxis: new THREE.Vector3(), restX: 0, thighLen: 1, shinLen: 1,
    seatMark: new THREE.Vector3(), shoe: new THREE.Vector3(), grounded: false, touch: new THREE.Vector3(), contact: 1, rise: 0, heel: 0, toe: 0, roll: 0, stepLift: 0, lastPhase: -1, q: -1, strike: new THREE.Vector3(),
    plant: new THREE.Vector3(), plantYaw: 0, swing: -1, from: new THREE.Vector3(), fromYaw: 0, pivot: false, stepTime: 0, pivotLift: 0, stepRate: 0,
    target: new THREE.Vector3(), clip: new THREE.Vector3(), oldThigh: new THREE.Quaternion(), oldShin: new THREE.Quaternion()
  }));
  let supportRoll = 0;
  let footZ = 0, legAxesReady = false, plantReady = false, lastClock = -9;
  const pivot = Pivot.createPivotSteps?.(THREE, leg);
  const hipW = new THREE.Vector3(), kneeW = new THREE.Vector3(), ankleW = new THREE.Vector3(), vForward = new THREE.Vector3(), vSide = new THREE.Vector3();
  const vDir = new THREE.Vector3(), vOrigin = new THREE.Vector3(), poleW = new THREE.Vector3(), vTmp = new THREE.Vector3(), vTmp2 = new THREE.Vector3();
  const qWorld = new THREE.Quaternion(), qPar = new THREE.Quaternion(), qAim = new THREE.Quaternion();
  const solved = { elbow: { x: 0, y: 0, z: 0 }, wrist: { x: 0, y: 0, z: 0 } };
  const smooth01 = (x) => { const u = clampNumber(x, 0, 1); return u * u * (3 - 2 * u); };
  // Allow for the last half centimetre of heel roll. Beyond 6 cm the
  // correction would hold the ankle too far from the next step.
  const CONTACT_CM = .5, LOCK_CM = 6;
  const STANCE = 0.55;         // fraction of the cycle a foot is on the ground
  const SWING_QUICK = .5, STRIKE_AHEAD = STRIKE_AT, SWING_AHEAD = .03;   // where the heel lands ahead of him (of a cycle), and how early the swinging foot gets there
  // Lengths below are in model units (GLB metres; the avatar is 4.84 tall = 170 cm).
  const LIFT = 0.185;          // swing clearance of the ankle (about 6.5 cm)
  const STEP_AT = 0.256;       // a standing foot steps once it is this far (about 9 cm) from where it should be
  const NOMINAL_CYCLE = 2.62;  // one walk cycle (two steps), about 92 cm
  const PELVIS_RAISE = 0.4;
  const FOOT_ARM = 0.53;   // ankle to the outsole toe spring (model units)
  // Standing, knees are only just soft (about 6 deg): the pelvis may sit this far above the clip's slouched
  // idle. The allowance fades out with the walk.
  // READY_WIDTH is of the idle clip's 31 cm. At a job he keeps the stance its reaches were fitted to; narrower lets the feet come too
  // close in a turn (home3d_motion_pivot). Free standing brings them under the hips.
  const READY_WIDTH = .94;
  const IDLE_SOFT = 0.998, SEAT_SOFT = 0.985, STAND_RAISE = 1.8, TALL_TIME = 0.6;
  let tall = 1;   // 0 while getting out of a seat, then eases back to standing tall
  const ANKLE_CM = 4.72;       // the ankle joint over the floor the shoe stands on
  const WALK_SOFT = 0.998, HEEL_OFF = 0.22, HEEL_OFF_AT = 0.4, SWING_LIFT = 1.5, SWING_RELIEF = 0.7;
  const STEP_TIME = 0.3;       // seconds a turning step takes
  const CM_PER_MODEL = 35.1;   // the 170 cm owner is 4.84 model units tall

  // Swing `bone` so that its local `axis` points along world direction `dir`.
  function aimAxis(bone, axis, dir, local = false) {
    bone.getWorldQuaternion(qWorld);
    vTmp.copy(axis).applyQuaternion(qWorld);
    qAim.setFromUnitVectors(vTmp, dir);
    bone.parent.getWorldQuaternion(qPar);
    bone.quaternion.copy(qPar).invert().multiply(qAim).multiply(qWorld);
    if(local)bone.updateWorldMatrix(true,false);
    else bone.updateMatrixWorld(true);
  }
  // Fit the pitch to each rounded outsole. A fixed ankle-to-toe radius
  // sinks one shoe in plank and lifts the other when raising the heels.
  // The sole is rigidly bound, so cache its 2D support profile once.
  const soleSamples = 32;
  function soleAngles(foot, side) {
    const mesh = root.getObjectByName?.('outfit-baked');
    const part = mesh?.userData?.parts?.find?.(p => p.name === 'outfit-sneaker-sole-' + side);
    const inverse = mesh?.skeleton?.boneInverses?.[mesh.skeleton.bones.indexOf(foot)];
    if (!part || !inverse) return null;
    const world = new THREE.Matrix4().multiplyMatrices(foot.matrixWorld, inverse).multiply(mesh.bindMatrix);
    const ankle = new THREE.Vector3().setFromMatrixPosition(foot.matrixWorld);
    const v = new THREE.Vector3();
    const angles = new Float32Array(soleSamples + 1).fill(Infinity);
    for (let i = 0; i < part.vertexCount; i++) {
      v.fromBufferAttribute(mesh.geometry.attributes.position, part.vertexStart + i).applyMatrix4(world).sub(ankle);
      const f = v.dot(vForward), r = Math.hypot(f, v.y);
      if (f <= 0) continue;
      const rest = Math.atan2(v.y, f);
      for (let j = 1; j <= soleSamples; j++) {
        const t = j / soleSamples;
        const height = footU(t) - .13;
        if (height < r) angles[j] = Math.min(angles[j], rest + Math.asin(height / r));
      }
    }
    angles[0] = 0;
    return angles.every(Number.isFinite) ? angles : null;
  }
  function shoePitch(l, angle) {
    if (angle <= 0 || angle > 1) return angle;
    const map = l.sole;
    if (!map) return angle;
    const u = angle * soleSamples, j = Math.min(soleSamples - 1, Math.floor(u));
    return map[j] + (map[j+1] - map[j]) * (u - j);
  }

  function initLegAxes() {
    root.updateMatrixWorld(true);
    vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
    // Preserve a small anatomical asymmetry in arm lengths. With two
    // planted palms the shorter arm needs its shoulder slightly lower.
    if (parts.palmL && parts.palmR) {
      const distance = (a,b) => pointA.setFromMatrixPosition(a.matrixWorld)
        .distanceTo(pointB.setFromMatrixPosition(b.matrixWorld));
      const armLength = side => distance(parts['arm'+side], parts['fore'+side])
        + distance(parts['fore'+side],parts['palm'+side]);
      const span = Math.max(.01, distance(parts.armL,parts.armR));
      supportRoll = clampNumber((armLength('L') - armLength('R'))/span, -.06, .06);
    }
    inverseModel.copy(model.matrixWorld).invert();
    for (const l of leg) {
      l.sole = soleAngles(l.foot, l.sign > 0 ? 'l' : 'r');
      l.thighAxis.copy(l.shin.position).normalize();
      l.thighLen = l.shin.position.length();
      l.shin.worldToLocal(vTmp.setFromMatrixPosition(l.foot.matrixWorld)); l.shinLen = vTmp.length(); l.shinAxis.copy(vTmp).normalize();
      l.restX = vTmp.setFromMatrixPosition(l.foot.matrixWorld).applyMatrix4(inverseModel).x;
    }
    footZ = vTmp.setFromMatrixPosition(leg[0].thigh.matrixWorld).applyMatrix4(inverseModel).z;
    legAxesReady = true;
  }
  if (ready) initLegAxes();

  // Rotate `bone` about a model-space axis, around the bone's own joint.
  function rotate(bone, axis, angle) {
    if (!bone || !angle) return;
    qParent.identity();
    for (let node = bone.parent; node && node !== model; node = node.parent) qParent.premultiply(node.quaternion);
    qInverse.copy(qParent).invert();
    qDelta.setFromAxisAngle(axis, angle).premultiply(qInverse).multiply(qParent);
    bone.quaternion.premultiply(qDelta);
  }
  const pitchBetween = (from, to) => {
    pointA.setFromMatrixPosition(from.matrixWorld).applyMatrix4(inverseModel);
    pointB.setFromMatrixPosition(to.matrixWorld).applyMatrix4(inverseModel);
    pointB.sub(pointA);
    return Math.hypot(pointB.y, pointB.z) > 1e-6 ? Math.atan2(pointB.z, -pointB.y) : null;
  };
  // Swing a limb about its joint until it points `target` radians forward of vertical.
  function aimPitch(bone, child, target, weight) {
    const current = pitchBetween(bone, child);
    if (current === null || weight <= 0) return;
    rotate(bone, X, -(target - current) * weight);
    bone.updateMatrixWorld(true);
  }


  // Two-bone IK for both legs towards leg[i].target. `w` blends the result over the clip's own legs; a planted
  // foot keeps its heading (`yawK` of the way) while the body turns above it.
  function solveLegs(w, yawK, facing, local = false, rest = 0, standing = 0) {
    const unit = model.matrixWorld.getMaxScaleOnAxis() || 1;
    for (const l of leg) {
      hipW.setFromMatrixPosition(l.thigh.matrixWorld);
      kneeW.setFromMatrixPosition(l.shin.matrixWorld);
      // The skinned leg has fixed lengths; the ankle target is clamped to them.
      const upper = l.thighLen * unit, fore = l.shinLen * unit;
      l.oldThigh.copy(l.thigh.quaternion); l.oldShin.copy(l.shin.quaternion);
      poleW.copy(vForward).addScaledVector(vSide, kneeOut * l.sign + (rest ? rest*.085*vTmp.copy(l.target).sub(hipW).dot(vSide) : 0));
      if (standing && rest) {
        // Keep the knee in the hip–ankle plane of forward bend while standing.
        vTmp.copy(l.target).sub(hipW);
        vDir.copy(vForward); vDir.y=Math.abs(vTmp.y)>1 ? -vForward.dot(vTmp)/vTmp.y : 0;
        poleW.lerp(vDir,.64*standing*rest);
      }
      solveTwoBone(hipW, upper, fore, l.target, poleW, solved, 0.9995);
      kneeW.set(solved.elbow.x, solved.elbow.y, solved.elbow.z); ankleW.set(solved.wrist.x, solved.wrist.y, solved.wrist.z);
      // aimAxis works in vTmp, so the target directions live in their own vector.
      aimAxis(l.thigh, l.thighAxis, vDir.copy(kneeW).sub(hipW).normalize(),local);
      if(local)l.shin.updateWorldMatrix(true,false);
      aimAxis(l.shin, l.shinAxis, vDir.copy(ankleW).sub(vTmp2.setFromMatrixPosition(l.shin.matrixWorld)).normalize(),local);
      if (w < 0.999) {
        qAim.copy(l.thigh.quaternion); l.thigh.quaternion.copy(l.oldThigh).slerp(qAim, w);
        qAim.copy(l.shin.quaternion); l.shin.quaternion.copy(l.oldShin).slerp(qAim, w);
        if(local)l.shin.updateWorldMatrix(true,false);
        else l.thigh.updateMatrixWorld(true);
        ankleW.lerp(l.clip, 1 - w);
      }
      l.foot.position.copy(l.foot.parent.worldToLocal(vTmp.copy(ankleW)));
      if (yawK > 0) rotate(l.foot, Y, (l.plantYaw - facing) * yawK);
      if (l.turn) rotate(l.foot, Y, l.turn);
      if (rest) {
        l.foot.updateWorldMatrix(true,false);
        vDir.setFromMatrixColumn(l.foot.matrixWorld,1);
        rotate(l.foot,Y,rest*(l.plantYaw-facing+l.sign*.14-Math.atan2(vDir.dot(vSide),vDir.dot(vForward))));
      }
      if (l.heel > 1e-4) rotate(l.foot, X, Math.asin(clampNumber(l.heel / (FOOT_ARM * unit), 0, 0.9)));
      if (Math.abs(l.toe) > 1e-4) rotate(l.foot, X, l.toe);
    }
  }

  // The swinging ankle's height over its planted height (cm), by the share of the swing done: up behind him,
  // down as it passes, and barely clear for the last of it. From `heel` at toe-off to 0 at contact.
  const SWING_PATH = [[0, 0], [.06, 13.5], [.2, 15], [.34, 10.5], [.48, 4.5], [.66, 2.4], [.85, 1.8], [1, 0]];
  function swingHeight(swing, heel, size) {
    let i = 1;
    while (i < SWING_PATH.length - 1 && SWING_PATH[i][0] < swing) i++;
    const [a, low] = SWING_PATH[i - 1], [b, high] = SWING_PATH[i];
    const t = (swing - a) / (b - a), from = i === 1 ? heel : low * size;
    return Math.max(heel, from + (high * size - from) * (i === 1 ? t * (2 - t) : smooth01(t) * .5 + t * .5));
  }

  // Put both feet where the plant model says and solve the legs through them. `level` is the walk weight on level
  // ground, `idle` the standing weight; their sum is how much of the clip's own leg pose this replaces.
  const heelLift = [0, 0];
  const landing = new THREE.Vector3();
  // Outdoor treads: how far above (or below) the body's floor each ankle is carried, for the grounding pass.
  const footRise = [0, 0];
  let kneeOut = 0.12;
  let freeStandSettle = 0;
  // Feet placed on purpose around a seat (see owner_life STAND_F): three small steps,
  // the leading shoe, then the other, then the leading shoe closes. Nothing else moves them.
  const step = { sat: false, key: null, footing: null, lead: 0, from: [new THREE.Vector3(), new THREE.Vector3()], to: [new THREE.Vector3(), new THREE.Vector3()] };
  const held = { on: false, w: 0, at: [new THREE.Vector3(), new THREE.Vector3()] };
  const mid = new THREE.Vector3(), spotSide = new THREE.Vector3();
  function findSpots(footing, floorY) {
    step.sat = false;
    step.key = footing.key;
    spotSide.set(-Math.cos(footing.yaw), 0, -Math.sin(footing.yaw));
    for (let i = 0; i < 2; i++) {
      const l = leg[i];
      step.from[i].copy(l.plant);
      // Under the hips, whichever way he happens to be facing as the first step starts.
      const side = -root.worldToLocal(hipW.setFromMatrixPosition(l.thigh.matrixWorld)).x;
      step.to[i].set(footing.x, floorY, footing.z).addScaledVector(spotSide, side);
    }
    step.lead = step.from[0].distanceTo(step.to[0]) > step.from[1].distanceTo(step.to[1]) ? 0 : 1;
  }
  function holdSpots() {
    held.on = true; held.w = 1; held.at[0].copy(step.to[0]); held.at[1].copy(step.to[1]);
  }
  function placeFeet(footing, unit, floorY) {
    if (step.key !== footing.key) findSpots(footing, floorY);
    const k = clampNumber(footing.k, 0, 1), lift = LIFT * unit;
    for (let i = 0; i < 2; i++) {
      const l = leg[i], first = i === step.lead;
      mid.copy(step.from[i]).lerp(step.to[i], .5);
      let a = step.from[i], b = step.to[i], s = k * 3 - 1;
      if (first) {
        if (k < 2 / 3) { b = mid; s = k * 3; } else { a = mid; s = k * 3 - 2; }
      }
      s = clampNumber(s, 0, 1);
      l.plant.lerpVectors(a, b, smooth01(s));
      l.stepArc = lift * Math.sin(Math.PI * s) * clampNumber(a.distanceTo(b) / (4 * unit / 4.84), 0, 1);
      l.plantYaw = root.rotation.y;
      l.swing = -1;
      l.pivotLift = l.stepLift = 0;
    }
    if (k >= 1) {
      // Getting up: hold the shoes where he had them on the seat, not on the spots he sat down from.
      if (step.sat && sitLast < 1) { step.sat = false; leg.forEach((l, i) => l.plant.copy(step.to[i].copy(l.shoe).setY(floorY))); }
      holdSpots();
    }
  }
  // The building's flights: both shoes are placed where the footfalls say (journey_stair_steps.js), and the hips ride
  // the line of the stair, high enough that the leading leg lands nearly straight going down.
  let climbHip = null;
  // Passing between placed feet and the walking clip (and back, or turning round on the flights) is eased over
  // HANDOVER s of story time: what was drawn minus what is wanted now, dying away. Kept in his own frame.
  const HANDOVER = 0.35;
  const hand = { mode: null, t: 1, clock: 0, story: 0, snap: true, last: new Float64Array(9), from: new Float64Array(9), now: new Float64Array(9) };
  let turnedRound = false, stairReverse;
  function handover(mode, w, unit, clock) {
    const cos = Math.cos(root.rotation.y), sin = Math.sin(root.rotation.y), at = root.position, now = hand.now;
    now[0] = (hipW.setFromMatrixPosition(leg[0].thigh.matrixWorld).y + vTmp.setFromMatrixPosition(leg[1].thigh.matrixWorld).y) / 2 - at.y;
    leg.forEach((l, i) => {
      const x = l.target.x - at.x, z = l.target.z - at.z, k = 1 + i * 4;
      now[k] = x * cos - z * sin; now[k + 1] = l.target.y - at.y; now[k + 2] = x * sin + z * cos; now[k + 3] = l.toe;
    });
    if (hand.snap || Math.abs(clock - hand.clock) > 0.2) hand.t = 1;
    else if (hand.mode !== null && mode !== hand.mode) { for (let n = 0; n < 9; n++) hand.from[n] = hand.last[n] - now[n]; hand.t = 0; }
    else hand.t = Math.min(1, hand.t + hand.story / HANDOVER);
    hand.mode = mode; hand.clock = clock;
    const left = 1 - smooth01(hand.t);
    for (let n = 0; n < 9; n++) hand.last[n] = now[n] + hand.from[n] * left;
    if (left <= 0) return;
    if (bodyBone) { bodyBone.position.y += hand.from[0] * left * w / unit; bodyBone.updateMatrixWorld(true); }
    leg.forEach((l, i) => {
      const k = 1 + i * 4, x = hand.from[k] * left, z = hand.from[k + 2] * left;
      l.target.x += x * cos + z * sin; l.target.z += z * cos - x * sin;
      l.target.y += hand.from[k + 1] * left; footRise[i] += hand.from[k + 1] * left;
      l.toe += hand.from[k + 3] * left;
    });
  }
  function climbStairs(tread, w, unit, dt, clock) {
    const { feet, ahead } = tread.feet, long = (leg[0].thighLen + leg[0].shinLen) * unit;
    // Walking the flights backwards in time (回家 pressed there) he faces the other way: the shoes change sides,
    // what was a climb is a descent, and no toe points down.
    const side = (feet[0].x - feet[1].x) * vSide.x + (feet[0].z - feet[1].z) * vSide.z;
    if (stairReverse !== undefined) turnedRound = stairReverse;
    else if (side < -8 * unit / CM_PER_MODEL) turnedRound = true; else if (side > 8 * unit / CM_PER_MODEL) turnedRound = false;
    const climb = turnedRound ? -tread.feet.climb : tread.feet.climb;
    const riser = 7.3;     // how far the line of the stair is above the tread he steps down to
    const want = climb < 0 ? Math.sqrt(Math.max(0, (.987 * long) ** 2 - 14 ** 2)) - riser : (climb > 0 ? .94 : .975) * long;
    climbHip = climbHip == null ? want : climbHip + (want - climbHip) * (1 - Math.exp(-dt * 6));
    hipW.setFromMatrixPosition(leg[0].thigh.matrixWorld).add(vTmp.setFromMatrixPosition(leg[1].thigh.matrixWorld)).multiplyScalar(.5);
    // Relative to the root, which stands at the height of the path.
    const rootY = root.position.y, drop = hipW.y - rootY - ANKLE_CM - climbHip;
    if (bodyBone) { bodyBone.position.y -= drop * w / unit; bodyBone.updateMatrixWorld(true); }
    for (let i = 0; i < 2; i++) {
      const l = leg[i], f = feet[turnedRound ? 1 - i : i], rise = f.y - tread.y, pitch = turnedRound ? 0 : f.pitch;
      l.target.set(f.x, rootY + ANKLE_CM + rise, f.z);
      // Out of reach behind, the heel comes up: he pushes off from the toes.
      hipW.setFromMatrixPosition(l.thigh.matrixWorld);
      const reach = (l.thighLen + l.shinLen) * unit * .998, dx = l.target.x - hipW.x, dz = l.target.z - hipW.z;
      const short = Math.max(0, hipW.y - Math.sqrt(Math.max(0, reach * reach - dx * dx - dz * dz)) - l.target.y);
      l.target.y += short;
      l.heel = 0; l.turn = 0; l.toe = pitch + Math.min(.6, Math.asin(Math.min(1, short / (FOOT_ARM * unit))));
      l.rise = footRise[i] = l.target.y - rootY - ANKLE_CM; heelLift[i] = 0;
      l.plant.copy(l.target); l.strike.copy(l.target); l.lastPhase = -1; l.swing = -1; l.stepLift = l.pivotLift = 0; l.grounded = false;
    }
    handover(turnedRound ? 'back' : 'stairs', w, unit, clock);
    solveLegs(w, 0, root.rotation.y);
    for(let i=0;i<2;i++){
      const f=feet[turnedRound?1-i:i];
      if(Number.isFinite(f.yaw)){
        const angle=f.yaw+(turnedRound?Math.PI:0)-root.rotation.y;
        rotate(leg[i].foot,Y,Math.atan2(Math.sin(angle),Math.cos(angle))*w);
      }
    }
  }

  function plantLegs(level, idle, phase, cycle, dt, clock, floor, seatedWeight, moving, travel, mayStand, scene, ease, tread, slope, low, levelMix, pace, freeWalk, turnExit, keepPlants) {
    const stanceWidth = freeWalk ? .58 : READY_WIDTH;
    const w = clampNumber(level + idle, 0, 1);
    if (w <= 0.001 || !legAxesReady) return;
    root.updateMatrixWorld(true);
    inverseModel.copy(model.matrixWorld).invert();
    vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
    vSide.set(1, 0, 0).transformDirection(model.matrixWorld);
    const facing = root.rotation.y, unit = model.matrixWorld.getMaxScaleOnAxis() || 1;   // world units per model unit
    const lift = LIFT * unit, stepAt = freeWalk && !turnExit && idle>.99 && !keepPlants ? 1.5 : STEP_AT * unit, cycleW = cycle > 0 ? cycle : NOMINAL_CYCLE * unit;
    const floorY = Number.isFinite(floor) ? floor : Math.min(leg[0].foot.matrixWorld.elements[13], leg[1].foot.matrixWorld.elements[13]);
    for (const l of leg) l.clip.setFromMatrixPosition(l.foot.matrixWorld);
    if (bodyBone) bodyStart.copy(bodyBone.position);
    const reset = !plantReady || clock - lastClock > 0.2 || clock < lastClock || travel?.cut;
    if (reset) {
      for (const l of leg) {
        l.plant.copy(l.clip); l.plantYaw = facing;
        if (!moving) freeWalk ? l.plant.set(l.restX*stanceWidth,0,footZ).applyMatrix4(model.matrixWorld)
          : l.plant.addScaledVector(vSide, -l.restX * unit * (1 - READY_WIDTH));
        l.lastPhase = l.swing = -1;
        l.roll = l.stepLift = l.pivotLift = 0;
      }
      for (const l of leg) l.rise = 0;
      plantReady = true;
    }
    lastClock = clock;
    const total = Math.max(1e-6, level + idle);
    const flat = expressive && Number.isFinite(floor);
    const stepGain = clampNumber(cycleW / 128, .5, 1.15);
    const briskWalk = clampNumber((pace-.98)/.13,0,1);
    if (tread?.feet && flat) { climbStairs(tread, w, unit, dt, clock); return; }
    climbHip = null; turnedRound = false;
    // Off the flights the floor is level again: what the shoes stood above it is left to the hand-over.
    if (!tread && (hand.mode === 'stairs' || hand.mode === 'back')) for (const l of leg) l.rise = 0;
    const footing = !moving && step.footing?.k > 0 ? step.footing : null;
    if (footing) placeFeet(footing, unit, Number.isFinite(floor) ? floor : floorY);
    const walkingBlend = smooth01(level / total);
    const settle = flat && !moving;
    const support = flat && moving && travel?.onGround;
    // Finish the step in flight first, before the other shoe can gather.
    const leading = leg[0].stepLift >= leg[1].stepLift ? 0 : 1;
    pivot?.update?.(root, dt, settle && level < .05 && idle > .95, reset);

    for (let i = 0; i < 2; i++) {
      const l = leg[i], other = leg[1 - i];
      // Rest column under the hip, in the world.
      vOrigin.set(l.restX * (settle ? stanceWidth : 1), 0, footZ).applyMatrix4(model.matrixWorld);
      // Halted where the ground differs between his shoes (a kerb, a cross slope), he brings this foot in beside the
      // other, so that both knees can be straight.
      let uneven = false;
      if (tread && settle) {
        const beside = tread(other.plant.x, other.plant.z), side = vSide.dot(vTmp.copy(other.plant).sub(vOrigin));
        const off = Math.abs(tread(vOrigin.x, vOrigin.z) - beside);
        if (off > 1.5) {
          // Never nearer than the shoes are wide.
          const most = Math.max(0, Math.abs(side) - 12 * unit / CM_PER_MODEL);
          for (let step = 1; step <= 5; step++) {
            const x = vOrigin.x + vSide.x * Math.sign(side) * most * step / 5, z = vOrigin.z + vSide.z * Math.sign(side) * most * step / 5;
            const left = Math.abs(tread(x, z) - beside);
            // On an even cross slope nearer is at least better; at a kerb that does not level them, stay put.
            if (left <= 1.5 || (step === 5 && left < .7 * off)) { vOrigin.x = x; vOrigin.z = z; break; }
          }
        }
        uneven = Math.abs(tread(l.plant.x, l.plant.z) - beside) > 1.5 && Math.hypot(l.plant.x - vOrigin.x, l.plant.z - vOrigin.z) > 3 * unit / CM_PER_MODEL;
      }
      let idleY = 0;
      if (footing) idleY = l.stepArc;
      else if (idle > 0.001 && (!flat || settle)) {
        const dx = l.plant.x - vOrigin.x, dz = l.plant.z - vOrigin.z;
        const airborne = settle && l.stepLift > .3;
        const mayStart = !settle || i === leading || other.stepLift <= .3;
        const turnStep = pivot?.wants?.(i);
        if (mayStart && l.swing < 0 && other.swing < 0 && (airborne || turnStep || uneven || Math.hypot(dx, dz) > stepAt)) {
          pivot?.start?.(l, airborne);
          l.swing = 0;
          l.from.copy(l.plant);
          l.fromYaw = l.plantYaw;
        }
        if (l.swing >= 0) {
          // Coming out of a scene the shoe is well clear of the floor before it travels.
          const trim = scene ? .12 : 0;
          if(l.pivot&&freeWalk)vOrigin.addScaledVector(vSide,l.restX*unit*(1-stanceWidth));
          let s = pivot?.swing?.(l, vOrigin, dt, trim);
          if (s == null) {
            l.swing += dt / (settle && level > .05 ? .25 : STEP_TIME);
            s = smooth01((l.swing - trim) / (1 - 2 * trim));
            l.plant.lerpVectors(l.from, vOrigin, s);
            l.plantYaw = l.fromYaw + (facing - l.fromYaw) * s;
          }
          idleY = lift * (l.pivot ? .71 : freeWalk ? .64 : 1) * Math.sin(Math.PI * smooth01(l.swing)) ** (scene ? .25 : 1);
          if (settle) {
            idleY = Math.max(idleY, l.stepLift * (1 - s));
            if (l.swing >= 1) l.stepLift = 0;
          }
          if (l.swing >= 1) l.swing = -1;
        }
      }
      // Walking: on the ground the foot slides back at the travel speed; then it swings to one stride ahead.
      let walkX = 0, walkZ = 0, walkY = 0, heel = 0;
      let push = 0, pass = 0, walkRise = 0;
      l.q = -1;
      if (level > 0.001 && !settle) {
        const q = (((phase - 0.25 + (i ? 0.5 : 0)) % 1) + 1) % 1;
        if (flat) l.q = q;
        let rel;
        if (flat) {
          // Keep the foot under the hip instead of walking on the wide
          // bind-pose tracks. Push through the trailing toes before lift-off.
          const swing = clampNumber((q - STANCE) / (1 - STANCE), 0, 1);
          const roll = smooth01((q - .36) / .22) * (1 - smooth01(swing / .61));
          // Neither on a flight nor going down is the shoe kicked up behind him: less heel there.
          heel = (5 + 4.9 * stepGain) * roll * (slope?.step ? .5 : 1 - .7 * downhill(slope?.g ?? 0));
          // The ankle is highest just after toe-off, still behind him; it then comes through low and the heel
          // glides the last of the way down.
          walkY = swing > 0 ? swingHeight(swing, heel, Math.min(1.05, .6 + .4 * stepGain)) : heel;
          // On a slope the shoe swings through low: downhill the ground falls away from it anyway, and on a steep
          // climb a high swing is a march.
          walkY = heel + (walkY - heel) * (1 - .75 * downhill(slope?.g ?? 0)) * (1 - .6 * clampNumber(((slope?.g ?? 0) - .15) / .25, 0, 1));
          if(!scene && !tread && !footing && !slope?.step) walkY = Math.max(heel, walkY + levelMix*(2*Math.sin(Math.PI*swing)**8 - briskWalk*Math.sin(Math.PI*swing)**2));
          // Carry ground velocity through both ends of the swing (C1).
          // A turn finishes with short, low steps. Keep the toe on the ground
          // through push-off and carry only a little clearance into the next step.
          if (turnExit > 0) {
            heel *= 1 - .65 * turnExit;
            walkY += (Math.max(heel, Math.min(walkY, 4.5)) - walkY) * turnExit;
          }
          const swingArc = swing + SWING_AHEAD * Math.sin(Math.PI * swing ** 1.6) ** 2;
          // The foot gets going as soon as the toe is off, which folds the knee without lifting the foot high.
          pass = smooth01(swingArc) + SWING_QUICK * swingArc * (1 - swingArc) ** 2;
          rel = cycleW * (STRIKE_AHEAD - q + pass);
          vOrigin.addScaledVector(vSide, -l.restX * unit * (.54 - .04 * Math.sin(Math.PI * swing) ** 1.5));
          const strike = smooth01((q - .82) / .16) + (1 - smooth01(q / .11));
          // Heel first on the level; flat on the tread going up; toe first going down a flight.
          l.roll = Math.asin(heel / (FOOT_ARM * unit)) + (slope?.step ? (slope.step.up ? 0 : .3) : -.31) * strike;
          // The ankle rolls forward around a stationary toe at push-off.
          push = roll * (9 + 1.4 * stepGain);
          rel += push;
        } else if (q < STANCE) {
          rel = cycleW * (STANCE / 2 - q);
          // Heel-off: the trailing ankle rises while the toes stay down, so the pelvis need not sink to keep it planted.
          const e = clampNumber((q / STANCE - HEEL_OFF_AT) / (1 - HEEL_OFF_AT), 0, 1);
          heel = unit * HEEL_OFF * e * e * (3 - 2 * e);
          walkY = heel;
        }
        else { const s = (q - STANCE) / (1 - STANCE); rel = cycleW * STANCE * (-0.5 + smooth01(s)); heel = HEEL_OFF * unit * (1 - smooth01(clampNumber(s * 3, 0, 1))); walkY = lift * SWING_LIFT * Math.sin(Math.PI * s) ** 1.3 + heel; }
        if (support) {
          // Strike is a WORLD point. Keep it through the entire support
          // interval, then interpolate to the predicted next landing. With
          // constant velocity this reduces to the in-place stride below.
          const { ux, uz } = travel;
          const fromX = vOrigin.x + ux * (rel - push - pass * cycleW);
          const fromZ = vOrigin.z + uz * (rel - push - pass * cycleW);
          const flightStep = tread ? slope?.step : null;
          if (flightStep) push *= .4;
          if (l.lastPhase < 0 || q < l.lastPhase) {
            l.strike.set(fromX, floorY, fromZ);
            if (flightStep) onTread(flightStep, l.strike, ux, uz);
          }
          l.lastPhase = q;
          landing.set(fromX + ux * cycleW, floorY, fromZ + uz * cycleW);
          if (flightStep) onTread(flightStep, landing, ux, uz);
          walkX = l.strike.x + pass * (landing.x - l.strike.x) + ux * push;
          walkZ = l.strike.z + pass * (landing.z - l.strike.z) + uz * push;
          if (tread) {
            // On steps the ankle leaves one tread and lands on the next, clearing the edge between them.
            const up = tread(l.strike.x, l.strike.z), next = pass > 0 ? tread(landing.x, landing.z) : up;
            const swung = clampNumber((q - STANCE) / (1 - STANCE), 0, 1);
            // Extra clearance is for edges only: on a smooth slope the ground under the foot is already the straight
            // line from lift-off to landing, and lifting over that made him march uphill.
            let rough = 0, proud = 0;
            if (swung > 0 && Math.abs(next - up) > 2)
              for (let k = 1 / 6; k < .9; k += 1 / 6) {
                const off = tread(l.strike.x + ux * cycleW * k, l.strike.z + uz * cycleW * k) - up - (next - up) * k;
                rough = Math.max(rough, Math.abs(off));
                proud = Math.max(proud, off);   // an edge standing out above that line
              }
            const edge = clampNumber((rough - 1) / 4, 0, 1);
            walkRise = up + (next - up) * pass + Math.max(Math.abs(next - up) * .35 * edge, proud * 1.2) * Math.sin(Math.PI * swung);
            if (flightStep) {
              // Up: the shoe is at the next tread's height before it reaches the nose. Down: it stays up until it
              // is past the nose. Little lift of its own either way.
              const climbing = next > up + 3;
              const h = climbing ? smooth01(swung * 1.7) : smooth01(swung * 1.15);
              walkRise = up + (next - up) * h + (climbing ? 2 : 4) * Math.sin(Math.PI * swung);
              walkY = heel + (walkY - heel) * .1;
            }
          }
          // A hard U-turn can consume the leg's entire reach before
          // toe-off. Yield progressively near the limit instead of yanking
          // the hips down, or dropping the lock in a single frame.
          const rx = walkX - vOrigin.x, rz = walkZ - vOrigin.z;
          const reach = Math.hypot(rx, rz);
          const limit = 40 + 1.17 * walkY;
          if (reach > limit) {
            walkX = vOrigin.x + rx * limit / reach;
            walkZ = vOrigin.z + rz * limit / reach;
          }
        } else {
          walkX = vOrigin.x + vForward.x * rel;
          walkZ = vOrigin.z + vForward.z * rel;
        }
        l.contact = q < STANCE ? 1 : 1 - 0.9 * Math.sin(Math.PI * (q - STANCE) / (1 - STANCE));
      }
      if (level <= 0.001) l.contact = 1;
      if (settle) {
        // A shoe left farther than the leg reaches would drag the body down: bring it back under him.
        if (!keepPlants && Math.hypot(l.plant.x - vOrigin.x, l.plant.z - vOrigin.z) > 1.3 * unit) { l.plant.copy(vOrigin).setY(floorY); l.swing = -1; }
        // Keep supporting feet fixed, then take a settling step, rather
        // than sliding both feet outward as the walking clip fades.
        walkX = l.plant.x; walkZ = l.plant.z; walkY = idleY;
        l.contact = 1;
        l.roll *= Math.exp(-dt * 14);
        l.strike.copy(l.plant);
        l.lastPhase = 0;
      } else if (!support) {
        l.lastPhase = -1;
      }
      // Let the shoe already in the air start the walk. Preserve its
      // clearance through the idle-to-walk blend instead of stamping it
      // down for a frame and immediately lifting the other shoe.
      if (settle) {
        l.pivotLift = l.pivot ? idleY : 0;
      } else {
        if (!flat || idle < .01) l.pivotLift = 0;
        idleY = l.pivotLift;
        l.stepLift = flat ? (walkY * level + idleY * idle) / total : 0;
      }
      l.heel = heel * level / total;   // ankle height gained by rolling over the toes (the foot pitches down to keep them on the floor)
      heelLift[i] = l.heel;
      l.stepArc = idle * idleY / total;
      l.target.set((level * walkX + idle * l.plant.x) / total, floorY + (level * walkY + idle * idleY) / total, (level * walkZ + idle * l.plant.z) / total);
      // The swing can touch down one frame before phase wraps. Keep that
      // first contact through the change of stride or heading at the corner.
      const low = flat && !tread && !footing && !reset && (support || (settle && scene)) && l.target.y <= floorY + CONTACT_CM + (freeWalk ? .5 : 0);
      if (low && l.grounded) {
        const dx = l.touch.x - l.target.x, dz = l.touch.z - l.target.z;
        const lock = Math.min(1, LOCK_CM / (Math.hypot(dx, dz) || 1));
        l.target.x += dx * lock; l.target.z += dz * lock;
        if (support && l.q < .36) l.strike.copy(l.target);
      }
      if (low) {
        l.touch.copy(l.target);
        if (settle && l.swing < 0) l.plant.copy(l.target);
      }
      l.grounded = low;
      // Each shoe stands on the tread under it; hips, knee and ankle are then solved to that height like any other.
      let goal = 0;
      if (tread) {
        if (!support && !settle && level > 0.001) walkRise = tread(walkX, walkZ);
        const stand = tread(l.plant.x, l.plant.z);
        goal = settle ? stand : (level * walkRise + idle * stand) / total;
      }
      const most = (tread?.most ?? 300 * dt);
      l.rise = reset ? goal : l.rise + clampNumber(goal - l.rise, -most, most);
      footRise[i] = l.rise * w;
      l.target.y += l.rise;
      if (level > 0.05 && !settle) { l.plant.x = l.target.x; l.plant.z = l.target.z; l.plantYaw = facing; l.swing = -1; }
      // Relaxed standing: the toes a little out; the unloaded foot lifts a touch while it turns.
      l.turn = ease ? l.sign * (l.sign > 0 ? ease.turnL : ease.turnR) * ease.k : 0;
      if (ease) l.target.y += (l.sign > 0 ? ease.liftL : ease.liftR) * ease.k * unit / CM_PER_MODEL;
    }
    // Walking: the pelvis stays between the feet it stands on (weighted towards the support foot), so a leading or
    // trailing leg is not asked to stretch while the other one folds.
    if (flat && level > 0.001 && bodyBone) {
      // Waist travels with the root. Tracking an average of both ankles
      // would jerk the torso backwards twice per stride, especially at toe-off.
      const mid = vTmp.setFromMatrixPosition(leg[0].thigh.matrixWorld)
        .lerp(vTmp2.setFromMatrixPosition(leg[1].thigh.matrixWorld), .5);
      bodyBone.position.z += vOrigin.sub(mid).dot(vForward) * walkingBlend / unit;
      bodyBone.updateMatrixWorld(true);
    } else if (level > 0.05 && bodyBone) {
      let sum = 0, along = 0;
      for (const l of leg) {
        hipW.setFromMatrixPosition(l.thigh.matrixWorld);
        along += l.contact * vTmp.copy(l.target).sub(hipW).dot(vForward); sum += l.contact;
      }
      bodyBone.position.z += (along / sum) * level / total / unit; bodyBone.updateMatrixWorld(true);
    }
    // What difference of level is left between his shoes at rest (a cross slope) the pelvis takes up, leaning with
    // the ground, so that neither knee has to.
    if (tread && !moving && bodyBone) {
      const tilt = clampNumber(Math.atan((leg[0].rise - leg[1].rise) / 18), -.15, .15) * smooth01(idle);
      if (tilt) { rotate(bodyBone, Z, tilt); rotate(parts.abdomen, Z, -tilt); bodyBone.updateMatrixWorld(true); }
    }
    // Pelvis: the height at which the more demanding leg is just short of straight (a soft knee standing, a nearly
    // straight support knee walking), so both legs reach their feet. The hips dip at double support and rise over the
    // support leg; the clip's own height only matters when the legs have more slack than that.
    // Getting out of a seat keeps the softer stance until he is nearly up, so the hips do not leap.
    tall = seatedWeight > 0.001 ? 0 : clampNumber(tall + (mayStand ? dt : -dt) / TALL_TIME, 0, 1);
    const stand = smooth01(tall);
    const still = SEAT_SOFT + (IDLE_SOFT - SEAT_SOFT) * stand;
    const soft = still + (WALK_SOFT - still) * clampNumber(level / total, 0, 1)
      + (freeWalk && !scene && !keepPlants ? .001*freeStandSettle*idle*(1-clampNumber(level/total,0,1)) : 0);
    let drop = -Infinity;
    for (const l of leg) {
      hipW.setFromMatrixPosition(l.thigh.matrixWorld);
      kneeW.setFromMatrixPosition(l.shin.matrixWorld);
      const upper = l.thighLen * unit, fore = l.shinLen * unit;
      const reach = (upper + fore) * soft, dx = l.target.x - hipW.x, dz = l.target.z - hipW.z;
      // A settling step is judged by where it lands, so the hips do not drop in the frame it touches down.
      const need = hipW.y - (l.target.y - l.stepArc) - Math.sqrt(Math.max(0, reach * reach - dx * dx - dz * dz));
      // A leg in mid-swing has nothing to carry: its knee folds instead of lowering the pelvis.
      const eff = level < 0.05 ? need : need - smooth01(clampNumber((0.8 - l.contact) / 0.6, 0, 1)) * SWING_RELIEF * unit;   // fades in over the swing, so the pelvis never jumps
      if (eff > drop) drop = eff;
    }
    if (drop === -Infinity) drop = 0;
    if (expressive && level>.05 && Number.isFinite(floor)) {
      // Limit the rise before heel strike. Smooth maximum keeps the
      // analytical arc below both leg reach limits at double support.
      const hipsY=(leg[0].thigh.matrixWorld.elements[13]+leg[1].thigh.matrixWorld.elements[13])*.5;
      const legLength = (leg[0].thighLen + leg[0].shinLen) * unit;
      const dip = (1 - Math.cos(2 * TAU * (phase + .013))) * .5;
      // Brisk walking (the longest step) dips a little deeper, or the pelvis was caught with a jolt at each landing.
      const levelWalk = !scene && !tread && !footing && !slope?.step;
      const arc = hipsY - floor - (legLength + .33 - ((freeWalk ? .15 : .76) + 3.78 * stepGain ** 2 + 3 * clampNumber((stepGain - 1.12) / .03, 0, 1)) * dip - (levelWalk ? (freeWalk ? 0 : 1.2+4*briskWalk)*levelMix*(1-dip) : 0));
      const blend=smooth01((level-.05)/.75);
      drop+=blend*.5*(arc-drop+Math.hypot(arc-drop,.77));
    // On a flight the hips ride the line of the stair: they do not sink after the shoe left behind (its heel
    // comes up instead, as it does pushing off).
    if (flat && moving && slope?.step) {
      drop = Math.min(drop, (slope.step.up ? 5 : 16) * walkingBlend + drop * (1 - walkingBlend));
      leg.forEach((l, i) => {
        hipW.setFromMatrixPosition(l.thigh.matrixWorld);
        const reach = (l.thighLen + l.shinLen) * unit * soft, dx = l.target.x - hipW.x, dz = l.target.z - hipW.z;
        const up = hipW.y - drop - Math.sqrt(Math.max(0, reach * reach - dx * dx - dz * dz)) - l.target.y;
        if (up > 0) { l.target.y += up; l.heel += up; heelLift[i] += up; }
      });
    }
    // Downhill the knees stay softly bent.
    if (flat && moving && slope) drop += 1 * downhill(slope.g) * walkingBlend;
    }
    // The grounding pass only ever follows the feet, so a pelvis that has sunk (a leg out of reach for a moment) would stay
    // low. Whatever raise the clip pose cannot give is handed back slowly to the model's own height.
    const raise = (PELVIS_RAISE + STAND_RAISE * stand * smooth01(clampNumber(idle, 0, 1))) * unit;
    if (level > 0.05 && drop < -raise) model.position.y += clampNumber((-raise - drop) * 0.25, 0, 0.6 * unit) / unit;
    drop = clampNumber(drop, -raise * (1 - seatedWeight), 1e3);
    // Half on a seat, a shoe out of reach must not pull the pelvis down through it.
    if (drop > 0) drop *= 1 - smooth01(seatedWeight * 2);
    // Right down to set the dogs' dishes on the floor.
    if (low) {
      vTmp.setFromMatrixPosition(bodyBone.matrixWorld).addScaledVector(vForward,-24*low);
      vTmp.y -= 56*low;
      bodyBone.position.copy(bodyBone.parent.worldToLocal(vTmp));
    }
    if (bodyBone && drop !== 0) bodyBone.position.y -= drop * w / unit;
    if (bodyBone && (drop !== 0 || low)) bodyBone.updateMatrixWorld(true);
        // 'loose': no floor given yet, the shoes follow the clip. Planting them eases in too.
        handover(flat ? 'clip' : 'loose', w, unit, clock);
        solveLegs(w, idle > 0.001 ? idle / total : 0, facing,false,freeWalk ? idle : 0,
          freeWalk && !scene && !keepPlants ? freeStandSettle : 0);
    // Remember this stance (pelvis correction, feet beside the root): sitting down starts from it.
    if (bodyBone && seatedWeight <= 0.001) {
      standShift.copy(bodyBone.position).sub(bodyStart);
      leg.forEach((l, i) => {
        root.worldToLocal(stood[i].copy(l.target));
        // What the standing pose adds to the clip's own leg pose.
        stoodBend[i][0].copy(saved.get(l.thigh) || l.oldThigh).invert().multiply(l.thigh.quaternion);
        stoodBend[i][1].copy(saved.get(l.shin) || l.oldShin).invert().multiply(l.shin.quaternion);
      });
      hasStood = true; sitLast = 0;
    }
    // The GLB already pitches the shoe at push-off. Limit the combined
    // clip and IK pitch to what the actual ankle clearance permits.
    if (level > 0 && Number.isFinite(floor)) for (const l of leg) {
      l.foot.updateMatrixWorld(true);
      const e = l.foot.matrixWorld.elements;
      const down = -e[5] / unit;
      if (flat) {
        // Set one resulting pitch instead of stacking GLB, toe and IK
        // rotations. The heel leads the landing, then the sole settles.
        rotate(l.foot, X, (l.roll - Math.atan2(down, e[9] / unit)) * walkingBlend);
        continue;
      }
      const allowed = clampNumber((e[13] - floor + 0.7) / (0.56 * unit), 0, 0.95);
      if (down > allowed) rotate(l.foot, X, Math.asin(allowed) - Math.atan2(down, e[9] / unit));
    }
    root.updateMatrixWorld(true);
  }

  // Re-aim the two bones after a shoe's contact point has been held.
  // The foot targets are independent of the shin in this skeleton.
  let lockedDrop=0,ballLock=false;
  const lockedAt=new THREE.Vector3(),lockedQ=new THREE.Quaternion();
  function reachLockedFeet(dt,active,targets=null,ball=false){
    if(!active){lockedDrop=0;ballLock=false;return;}
    if(ball!==ballLock){lockedDrop=0;ballLock=ball;}
    // The first sitting frame can precede the gait's own pose pass.
    // Save the current joints before solving toward the carried ankles.
    if(targets&&!touched&&legAxesReady)saveRest();
    if(!legAxesReady||!touched)return;
    const unit=model.matrixWorld.getMaxScaleOnAxis()||1;
    // Transfer the pelvis down just enough for both locked ankles to remain
    // within the fixed lengths of the legs.
    let drop=0;
    for(let i=0;i<2;i++){
      const l=leg[i];
      hipW.setFromMatrixPosition(l.thigh.matrixWorld);
      if(targets)ankleW.copy(targets[i].toP);else ankleW.setFromMatrixPosition(l.foot.matrixWorld);
      const reach=(l.thighLen+l.shinLen)*unit*.9999;
      const horizontal=Math.hypot(hipW.x-ankleW.x,hipW.z-ankleW.z);
      drop=Math.max(drop,hipW.y-ankleW.y-Math.sqrt(Math.max(0,reach*reach-horizontal*horizontal)));
    }
    lockedDrop=Math.max(drop,lockedDrop-40*dt);
    if(lockedDrop>0&&bodyBone){bodyBone.position.y-=lockedDrop/unit;bodyBone.updateMatrixWorld(true);}
    for(let i=0;i<2;i++){
      const l=leg[i],target=targets?lockedAt.copy(targets[i].toP):lockedAt.setFromMatrixPosition(l.foot.matrixWorld);
      const footQ=targets?lockedQ.copy(targets[i].toQ):l.foot.getWorldQuaternion(lockedQ);
      hipW.setFromMatrixPosition(l.thigh.matrixWorld);
      poleW.setFromMatrixPosition(l.shin.matrixWorld).sub(hipW);
      solveTwoBone(hipW,l.thighLen*unit,l.shinLen*unit,target,poleW,solved,.9999);
      kneeW.set(solved.elbow.x,solved.elbow.y,solved.elbow.z);
      ankleW.set(solved.wrist.x,solved.wrist.y,solved.wrist.z);
      aimAxis(l.thigh,l.thighAxis,vDir.copy(kneeW).sub(hipW).normalize());
      aimAxis(l.shin,l.shinAxis,vDir.copy(ankleW).sub(vTmp2.setFromMatrixPosition(l.shin.matrixWorld)).normalize());
      l.foot.position.copy(l.foot.parent.worldToLocal(vTmp.copy(ankleW)));
      l.foot.quaternion.copy(l.foot.parent.getWorldQuaternion(qPar)).invert().multiply(footQ);
      l.foot.updateMatrixWorld(true);
    }
  }

  // ---- Sitting (R4). The seat is `seatTop` above the floor; the hip sockets settle just above it and both ankles go
  // to the floor `SIT_REACH` in front of the hips, so the thighs run level (or slope with the seat height) and the
  // shoes stand on the floor whatever the seat height. `weight` eases the pose in and out; the planted feet it leaves
  // behind carry over into the standing pass, so a foot does not jump when he stands up.
  const SIT_RISE = 0.24;       // hip socket above the seat top (model units, about 8.4 cm: the hips sink a little into the cushion)
  const SIT_REACH = 0.78;      // ankle in front of the hip socket (about 27 cm)
  let sitSaved = false, sitLift = 0, hasStood = false, sitLast = 0;
  const stoodBend = [[new THREE.Quaternion(), new THREE.Quaternion()], [new THREE.Quaternion(), new THREE.Quaternion()]], noBend = new THREE.Quaternion();
  const standShift = new THREE.Vector3(), bodyStart = new THREE.Vector3(), stood = [new THREE.Vector3(), new THREE.Vector3()];
  function saveRest() {
    for (const [bone, quaternion] of saved) quaternion.copy(bone.quaternion);
    touched = true;
    ankles[0].copy(parts.footL.position);
    ankles[1].copy(parts.footR.position);
    if (bodyBone) { bodyRest.copy(bodyBone.position); bodyQuatRest.copy(bodyBone.quaternion); }
    if (hipsBone) hipsRest.copy(hipsBone.quaternion);
  }
  // Foot controls are independent of the pelvis. Capture their world
  // positions before moving the body, then refresh them after solving.
  function refreshLegControls(){
    for(const l of leg){
      l.shin.updateWorldMatrix(true,false);
      l.foot.updateWorldMatrix(true,false);
    }
  }
  function sit(weight, seatTop, floorY, clock = 0, legs = true, ease = null, own = null, local = false, preserve = false) {
    const w = clampNumber(weight, 0, 1);
    if (!ready || !legAxesReady || !bodyBone || w <= 0.001) return false;
    // The gait pass may already have saved and changed these joints.
    // Keep its original rest pose for the next frame's restore.
    if(!preserve||!touched)saveRest(); sitSaved = true;
    const planted = sitLast === 1 && w === 1;
    const down = hasStood && w >= sitLast; sitLast = w;
    if(local)refreshLegControls();
    else root.updateMatrixWorld(true);
    inverseModel.copy(model.matrixWorld).invert();
    vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
    vSide.set(1, 0, 0).transformDirection(model.matrixWorld);
    const unit = model.matrixWorld.getMaxScaleOnAxis() || 1;
    const socketY = (hipW.setFromMatrixPosition(leg[0].thigh.matrixWorld).y + hipW.setFromMatrixPosition(leg[1].thigh.matrixWorld).y) * 0.5;
    // Standing up, the hips keep the last seated correction and let go of it as the weight falls.
    if (legs) sitLift = seatTop + SIT_RISE * unit - socketY;
    bodyBone.position.y += sitLift * w / unit;
    // Going down, leave the standing pelvis and feet gradually, not in one frame.
    if (legs && down) bodyBone.position.addScaledVector(standShift, 1 - w);
    if(local){
      bodyBone.updateWorldMatrix(true,false);
      for(const l of leg)l.shin.updateWorldMatrix(true,false);
    }else bodyBone.updateMatrixWorld(true);
    if (!legs) { if(!local)root.updateMatrixWorld(true); return true; }
    for (const l of leg) {
      l.clip.setFromMatrixPosition(l.foot.matrixWorld);
      hipW.setFromMatrixPosition(l.thigh.matrixWorld);
      l.target.copy(hipW).addScaledVector(vForward, SIT_REACH * unit); l.target.y = floorY;
      l.turn = 0;
    }
    if (down) for (let i = 0; i < 2; i++) leg[i].clip.lerp(root.localToWorld(vTmp.copy(stood[i])), 1 - w);
    // Feet he stepped into place stay there going down and sitting. Let go of one the leg cannot reach.
    if (held.w > 0 && leg.some((l, i) => Math.hypot(held.at[i].x - hipW.setFromMatrixPosition(l.thigh.matrixWorld).x,
      held.at[i].z - hipW.z) > 1.3 * unit)) { held.on = false; held.w = 0; }
    for (let i = 0; i < 2; i++) {
      heelLift[i] = 1.65 * Math.sin(Math.PI * w) ** 0.45 * (1 - held.w);
      leg[i].clip.y += heelLift[i];
      leg[i].target.y += heelLift[i];
    }
    if (held.w > 0) for (let i = 0; i < 2; i++) {
      const l = leg[i];
      l.target.lerp(vTmp.copy(held.at[i]).setY(floorY), held.w); l.clip.lerp(vTmp, held.w);
    }
    // Save each landing before the ankle gestures. Neither the idle clip nor
    // releasing a seat reservation should drag a planted shoe along the floor.
    for (const l of leg) {
      if (planted && l.target.distanceToSquared(l.seatMark) < LOCK_CM * LOCK_CM) l.target.copy(l.seatMark);
      else l.seatMark.copy(l.target);
    }
    // Now and then a foot moves a little: lifted, carried and set down.
    if (ease?.seatK > 0 && held.w <= 0) for (let i = 0; i < 2; i++) {
      const l = leg[i], j = l.sign > 0 ? 0 : 1, cm = ease.seatK * unit / CM_PER_MODEL;
      l.target.addScaledVector(vForward, ease.footF[j] * cm).addScaledVector(vSide, l.sign * ease.footS[j] * cm);
      l.target.y += ease.footLift[j] * cm;
    }
    // A scene's own small changes (life_seated): the pelvis shifts over planted feet, a foot is moved.
    if (own) {
      const cm = unit / CM_PER_MODEL;
      for (let i = 0; i < 2; i++) {
        const l = leg[i], j = l.sign > 0 ? 0 : 1;
        l.target.addScaledVector(vForward, own.footF[j] * cm).addScaledVector(vSide, l.sign * own.footS[j] * cm);
        l.target.y += own.footLift[j] * cm;
      }
      // vSide points to his left.
      vTmp.setFromMatrixPosition(bodyBone.matrixWorld).addScaledVector(vSide, -own.hip * cm);
      bodyBone.position.copy(bodyBone.parent.worldToLocal(vTmp));
      if(local){
        bodyBone.updateWorldMatrix(true,false);
        for(const l of leg)l.shin.updateWorldMatrix(true,false);
      }else bodyBone.updateMatrixWorld(true);
    }
    if (w === 1) { step.sat = true; for (const l of leg) l.shoe.copy(l.target); }
    solveLegs(w + (1 - w) * held.w, 0, 0,local);
    if (down) leg.forEach((l, i) => {
      l.thigh.quaternion.multiply(qAim.copy(noBend).slerp(stoodBend[i][0], (1 - w) * (1 - held.w)));
      l.shin.quaternion.multiply(qAim.copy(noBend).slerp(stoodBend[i][1], (1 - w) * (1 - held.w)));
    });
    for (const l of leg) { l.grounded = false; l.plant.copy(l.target); l.plantYaw = root.rotation.y; l.swing = -1; l.pivotLift = 0; }
    plantReady = true; lastClock = clock;
    if(local)refreshLegControls();
    else root.updateMatrixWorld(true);
    return true;
  }
  // ---- One knee down (R5). For a low target (a dog's head) the pelvis settles to about 34 cm, the front foot stays where
  // it is planted and the other knee comes to the floor with its shin trailing behind. Both legs are solved with the
  // same two-bone IK; `weight` eases the pose in and out, and everything is undone by restore() on the next frame.
  const KNEEL_SOCKET = 0.97, KNEEL_BACK = 1.08, KNEEL_ANKLE = 0.23;
  let knelt = -1;   // the leg whose knee kneel() put down this frame, or -1
  function kneel(weight, side = 0, forwardShift = 0) {
    const w = clampNumber(weight, 0, 1);
    if (!ready || !legAxesReady || !bodyBone || w <= 0.001) return false;
    if (!touched) saveRest();
    knelt = side;
    refreshLegControls();
    inverseModel.copy(model.matrixWorld).invert();
    vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
    vSide.set(1, 0, 0).transformDirection(model.matrixWorld);
    const unit = model.matrixWorld.getMaxScaleOnAxis() || 1;
    const socketY = (hipW.setFromMatrixPosition(leg[0].thigh.matrixWorld).y + hipW.setFromMatrixPosition(leg[1].thigh.matrixWorld).y) * 0.5;
    for (const l of leg) l.clip.setFromMatrixPosition(l.foot.matrixWorld);
    const lower = Math.max(0, socketY - KNEEL_SOCKET * unit) * w;
    // Initiate the fold at the hip sockets, then solve both legs
    // against their world targets. Body is restored with the gait.
    if (expressive) rotate(bodyBone, X, .17*w);
    bodyBone.position.y -= lower / unit + (forwardShift ? .18*w : 0);
    bodyBone.updateWorldMatrix(true,false);
    for(const l of leg)l.shin.updateWorldMatrix(true,false);
    // Shift the pelvis toward the muzzle while both foot targets remain planted.
    if(forwardShift){
      bodyBone.getWorldPosition(hipW).addScaledVector(vForward,forwardShift*.01*w*unit);
      bodyBone.position.copy(bodyBone.parent.worldToLocal(hipW));
      bodyBone.updateWorldMatrix(true,false);
      for(const l of leg)l.shin.updateWorldMatrix(true,false);
    }
    for (let i = 0; i < 2; i++) {
      const l = leg[i];
      l.target.copy(l.clip);
      if (i === side) {
        hipW.setFromMatrixPosition(l.thigh.matrixWorld);
        vTmp.copy(hipW).addScaledVector(vForward, -(KNEEL_BACK+(forwardShift?.4:0)) * unit); vTmp.y = KNEEL_ANKLE * unit;
        l.target.lerp(vTmp, w);
        l.target.y += 5 * Math.sin(Math.PI * w);   // he steps back, the shoe does not drag
      }
    }
    solveLegs(1, 0, 0,true);
    // the trailing foot points its toes down
    // The rear ankle rises only ~3.4 cm. Match toe roll to that rise
    // over the 19 cm sole instead of rotating the shoe through the floor.
    rotate(leg[side].foot, X, 0.18 * w);
    refreshLegControls();
    return true;
  }
  // The top of a seated thigh, where a resting hand lies (world point, `lift` cm above the thigh's centre line).
  function thighTop(i, out, lift = 6.8, along = .5) {
    const l = leg[i];
    hipW.setFromMatrixPosition(l.thigh.matrixWorld); kneeW.setFromMatrixPosition(l.shin.matrixWorld);
    return out.copy(hipW).lerp(kneeW, along).addScaledVector(Y, lift);
  }

  function restore() {
    spine?.clear();
    knelt = -1; sitSaved = false; heelLift[0] = heelLift[1] = footRise[0] = footRise[1] = 0; kneeOut = 0.12; leg[0].toe = leg[1].toe = 0;
    if (exSaved) { neckBone?.quaternion.copy(exNeck); headBone?.quaternion.copy(exHead); exSaved = false; }
    if (!touched) return;
    if (rolledShoulders) {
      for (let i = 0; i < 2; i++) {
        if (shoulders[i]) shoulders[i].position.copy(clavicleRest[i]);
        shirtGuides[i]?.position.set(0,0,0);
      }
      rolledShoulders = false;
    }
    parts.footL.position.copy(ankles[0]);
    parts.footR.position.copy(ankles[1]);
    for (const [bone, quaternion] of saved) bone.quaternion.copy(quaternion);
    if (bodyBone) { bodyBone.position.copy(bodyRest); bodyBone.quaternion.copy(bodyQuatRest); }
    if (hipsBone) hipsBone.quaternion.copy(hipsRest);
    touched = false;
  }

  /**
   * @param {object} s
   * @param {number} s.phase     clip cycle 0..1 (0.25 = left foot furthest forward)
   * @param {number} s.walk      0..1 how much of the walk layer is active
   * @param {number} s.idle      0..1 how much of the standing layer is active
   * @param {number} s.stairs    0..1 stair climbing amount
   * @param {number|number[]} s.hold      0..1 leash hands held (arms swing less)
   * @param {number} s.speed     speed-matched stride scale (1 = nominal 1.35 m/s)
   * @param {number} s.clock     seconds, drives breathing and weight shift
   * @param {number} s.cycle     travel per full walk cycle (two steps) in world units, so planted feet match the speed
   * @param {number} s.dt        frame time in seconds (drives the turning steps)
   * @param {boolean} [s.moving] true until the root stops, before fading the clip
   * @param {object} [s.travel] ground contact, heading and position discontinuities
   * @param {number} [s.floor]   world height of the ankle on the floor (default: the lowest clip ankle); set while standing up from a seat
   */
  function apply({ stairBackwards, serveLow: low = 0, phase = 0, walk = 0, idle = 0, stairs = 0, hold = 0, carried = null, shade = 0, speed = 1, clock = 0, cycle = 0, dt = 1 / 60, floor, drive = 0, seatedWeight = 0, moving = walk > .5, travel, tread, slope = null, mayStand = true, scene = false, ease = null, figureIdle = false, freeWalk = false, armWalk = freeWalk, turnExit = 0, keepPlants = false, calm = 1 } = {}) {
    stairReverse=stairBackwards;
    const settleTarget = freeWalk && !moving && walk < .001 && !scene && !keepPlants && seatedWeight < .001 ? 1 : 0;
    freeStandSettle += (settleTarget-freeStandSettle)*(1-Math.exp(-Math.max(0,dt)/.45));
    if (!ready || (walk <= 0.001 && idle <= 0.001)) return null;
    if (!sitSaved) saveRest();
    const legL = Math.cos(TAU * (phase - 0.25));      // + when the left foot is forward
    const sway = Math.cos(TAU * (phase - 0.43));      // + while the weight is over the left leg
    const flat = expressive && Number.isFinite(floor);
    const gain = walk * (flat ? .46 + .44 * speed : clampNumber(speed, 0.55, 1.35));
    // Keep the spine upright on level ground. Preserve the climbing clip on stairs.
    root.updateMatrixWorld(true);
    inverseModel.copy(model.matrixWorld).invert();
    const level = walk * (1 - stairs);
    const lean = pitchBetween(parts.abdomen, parts.torso);
    if (lean !== null) rotate(parts.abdomen, X, Math.atan2(-Math.sin(lean), -Math.cos(lean)) * level);
    const breath = Math.sin(clock * TAU / 4.3 + (expressive ? .25*Math.sin(clock*.51) : 0));
    // Relaxed: the weight rests on one leg (`ease.side`) instead of swinging with the clock.
    const loose = ease ? ease.k : 0;
    let shift = Math.sin(clock * TAU / 9.5);
    if (loose) shift += (ease.side - shift) * loose;
    // Pelvis and shoulders counter-rotate: the hips follow the leading leg, the chest swings the other way.
    const brisk = expressive ? smooth01((speed-.72)/.58) : 0;
    const transfer = expressive ? (flat ? .045 : .036) * sway * level : 0;
    rotate(bodyBone,Z,transfer);
    rotate(parts.abdomen,Z,-transfer*.85);
    // UpperLegs are siblings of Hips in the GLB. Turn their common
    // Body parent to advance the swing hip, then unwind at the waist.
    const pelvicYaw = expressive ? -(flat ? .225 : .205) * legL * level : 0;
    rotate(bodyBone,Y,pelvicYaw);
    rotate(hipsBone,Y,-pelvicYaw);
    rotate(hipsBone, Y, -(0.05+.035*brisk) * legL * gain);
    rotate(parts.abdomen, Y, (0.095+.035*brisk) * legL * gain);
    rotate(parts.torso, Y, 0.05 * legL * gain);
    // Shoulders turn against the hips by about as much as the hips turn, not twice it.
    if (expressive) rotate(parts.torso, Y, -0.095 * legL * level * calm);
    // The pelvis shifts over the stance leg (walking) and over the resting leg (standing), a couple of cm.
    if (bodyBone) bodyBone.position.x += (flat ? .06 + (freeWalk ? .04*Number(figureIdle) : 0) : .04) * sway * gain + (0.03 * Math.sin(clock * TAU / 9.5 + 0.6) * (1 - loose) + (loose ? (freeWalk ? .123-.003*freeStandSettle:.11) * ease.side * loose : 0)) * idle * (tread ? 0 : 1);
    rotate(parts.abdomen, Z, -(flat ? .009 : .037) * sway * gain + 0.016 * shift * idle);
    rotate(parts.torso, Z, -(flat ? .004 : .012) * sway * gain + 0.014 * shift * idle);
    rotate(parts.abdomen, X, 0.12 * stairs * walk + 0.012 * breath * idle + .085*drive + .034*brisk*level + (flat ? .06 * level * (1 - downhill(slope?.g ?? 0)) - .085 * downhill(slope?.g ?? 0) * level + .03 * level * clampNumber(((slope?.g ?? 0) - .25) / .2, 0, 1) : 0));
    rotate(parts.torso, X, 0.016 * breath * idle - 0.008 * shift * idle);
    let settle = Math.sin(clock * TAU / 9.5 + 0.6);
    if (loose) settle += (ease.side - settle) * loose;
    rotate(parts.abdomen, Z, 0.022 * settle * idle);
    // Standing weight shift: the hips settle over one leg and the other knee relaxes
    // (thigh forward, shin back, foot kept flat), swapping sides every few seconds.
    // The pelvis tilts: the loaded hip rises, the relaxed side drops, so that knee softens while the standing leg stays straight.
    // Halted on a walk (with the pack, a lead in each hand) he stands square: both knees all but straight.
    const hipTilt = tread ? 0 : 1;
    rotate(bodyBone, Z, (0.03 + (freeWalk ? .055-.014*freeStandSettle:.019) * loose) * settle * idle * hipTilt);
    rotate(parts.abdomen, Z, -(0.03 + (freeWalk ? .058-.014*freeStandSettle:.022) * loose) * settle * idle * hipTilt);
    // Breathing shows in the chest and shoulders.
    if (loose) {
      rotate(parts.torso, X, -.018 * breath * loose * idle);
      for (let i = 0; i < 2; i++) rotate(shoulders[i], Z, (i ? -1 : 1) * .022 * breath * loose * idle);
    }
    const upright = level + idle;
    // Legs: climbing lifts the knee of the swinging leg; the foot rolls heel-to-toe.
    for (const left of [true, false]) {
      const p = left ? phase : phase + 0.5;
      if (upright > 0.001) {
        // A nearly straight stance leg carries the pelvis. Flex on the return
        // swing only, cancelling the change at the ankle to preserve foot roll.
        const thigh = left ? parts.thighL : parts.thighR;
        const shin = left ? parts.shinL : parts.shinR;
        const foot = left ? parts.footL : parts.footR;
        const reach = (.258 * Math.sin(TAU * p) - .022 * Math.sin(3 * TAU * p)) * walk;
        const relax = .16 * Math.max(0, left ? settle : -settle);
        const bend = .08 + .91 * Math.max(0, Math.cos(TAU * (p + .025))) ** 2 * walk + relax * idle;
        // FootL/R are independent IK targets, not children of LowerLeg.
        // Carry the clip's ankle offset through the corrected shin transform.
        localTip.setFromMatrixPosition(foot.matrixWorld);
        shin.worldToLocal(localTip);
        aimPitch(thigh, shin, reach + bend * .6, upright);
        tip.copy(localTip).applyMatrix4(shin.matrixWorld).applyMatrix4(inverseModel);
        pointA.setFromMatrixPosition(shin.matrixWorld).applyMatrix4(inverseModel);
        tip.sub(pointA);
        rotate(shin, X, (Math.atan2(tip.z, -tip.y) - reach + bend * .4) * upright);
        shin.updateMatrixWorld(true);
        foot.position.copy(foot.parent.worldToLocal(tip.copy(localTip).applyMatrix4(shin.matrixWorld)));
      }
      if (stairs > 0.001) {
        const swing = Math.max(0, Math.sin(Math.PI * clampNumber((((p - 0.62) % 1 + 1) % 1) / 0.6, 0, 1)));
        rotate(left ? parts.thighL : parts.thighR, X, -0.5 * swing * stairs * walk);
        rotate(left ? parts.shinL : parts.shinR, X, 0.75 * swing * stairs * walk);
      }
      // toe up at heel strike (cycle ~0.22), toe down while pushing off (~0.62).
      // The foot lands at phase 0.25 (heel first, toe up) and rolls onto the toes as the heel lifts before leaving the ground.
      const toeUp = (expressive ? .24 : .2) * bump(p, 0.25, 0.08) - 0.32 * bump(p, 0.8, 0.09);
      rotate(left ? parts.footL : parts.footR, X, -toeUp * gain);
    }
    plantLegs(level, idle, phase, cycle, dt, clock, floor, seatedWeight, moving, travel, mayStand, scene, ease, tread, slope, low, freeWalk ? Number(figureIdle) : 0, speed, freeWalk, turnExit, keepPlants);
    // Arms: opposite to the legs. The leash hands keep a bent elbow and swing less.
    root.updateMatrixWorld(true);
    const armWeight = Math.min(1, walk + idle);
    for (const left of [true, false]) {
      const grip = Array.isArray(hold) ? (hold[left ? 0 : 1] || 0) : hold;
      // Elbows trail the shoulder at brisk pace. An occasional wrist
      // adjustment is suppressed when gripping a leash or rising.
      const fidget = expressive ? idle*(1-grip)*(1-seatedWeight)*Math.max(0,Math.sin(clock*.78+(left?0:3.1)))**12 : 0;
      const swing = (left ? -legL : legL) * gain;
      const upper = left ? parts.armL : parts.armR;
      const fore = left ? parts.foreL : parts.foreR;
      const palm = left ? parts.palmL : parts.palmR;
      // Loose elbows follow the shoulder with a small delay. The grip and
      // swing offsets fade back to the exact same standing pose at rest.
      const side = left ? 1 : -1;
      const target = -.06 + .09 * grip + .02 * breath * idle + (flat
        ? (.30 - .23 * grip) * swing - .045 * (1 - grip) * level
        : (.39 - .25 * grip) * swing);
      const flex = .16 + .27 * grip + .12 * fidget + (flat
        ? .11 * Math.max(0, swing) + (.06 + .065 * brisk) * level
        : .13 * Math.max(0, swing) + .19 * brisk * level);
      // Walking on the level: a free arm swings from the shoulder with a soft elbow. A lead is held low by the
      // hip and gives a little as the dog pulls; alone in one hand it sits forward, the other arm quite free.
      const stroll = flat ? level : 0, one = carried ? carried[left ? 0 : 1] : 0, high = left ? 0 : shade;
      const pull = .05 * Math.sin(clock * 2.3) * Math.max(0, Math.sin(clock * .71));
      const otherGrip = Array.isArray(hold) ? (hold[left ? 1 : 0] || 0) : 0;
      const walkTarget = (1 - grip) * (-.04 + (armWalk ? (.32 + .18 * otherGrip) : .50) * swing) + grip * (-.02 + .12 * swing + one * .04 + pull) + .25 * high;
      const walkFlex = (1 - grip) * ((armWalk ? .47 : .30) + (armWalk ? .12 : .16) * Math.max(0, swing) - .05 * Math.max(0, -swing)) + grip * (.26 + .16 * one) + .9 * high;
      const lag = .045 * side * (flat
        ? Math.cos(TAU * phase) * gain : -brisk * level * Math.sin(TAU * phase));
      // Combine the shoulder's lateral adjustments before updating its subtree.
      const soft = loose * (1 - grip) * idle;
      const hangClear = expressive ? (.20-.18*figureIdle) * idle * (1 - seatedWeight) : 0;
      const lateral = side * (hangClear - (flat && level > .001 ? .064 * level : 0) - .075 * soft);
      if (lateral) {
        rotate(upper, Z, lateral);
        upper.updateMatrixWorld(true);
      }
      const aimed = target + (walkTarget - target) * stroll;
      aimPitch(upper, fore, aimed - .03 * soft, armWeight);
      aimPitch(fore, palm, aimed + flex + (walkFlex - flex) * stroll + lag + (soft ? .19 - .05 * side * ease.side : 0) * soft, armWeight);
      if(expressive&&figureIdle)rotate(fore,Z,side*.20*figureIdle*idle*(1-seatedWeight));
    }
    // The head looks where he is going while the shoulders turn under it.
    if (expressive && neckBone && headBone && level > .001) {
      headBone.updateWorldMatrix(true, false);
      tip.set(0, 0, 1).transformDirection(headBone.matrixWorld);
      vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
      vSide.set(1, 0, 0).transformDirection(model.matrixWorld);
      rotate(neckBone, Y, -.85 * level * Math.atan2(tip.dot(vSide), tip.dot(vForward)));
      neckBone.updateMatrixWorld(true);
    }
    return { legL, sway };
  }

  // ---- Bodyweight exercise (R6). The pose (avatar_exercise.js) is a few targets in the avatar's own frame: the pelvis
  // and the lean of the trunk, both ankles with their toe roll, the hands, the head tilt. The trunk is swung so the
  // line hip sockets - shoulders points along the lean, the legs and arms go through the usual two-bone IK, so feet and
  // palms stay exactly where the pose puts them. `w` fades the result in over the clip's own pose.
  let neckBone = null, headBone = null;
  parts.torso?.traverse((n) => { if (!n.isBone) return; if (!neckBone && /^neck/i.test(n.name)) neckBone = n; if (!headBone && /^head$/i.test(n.name)) headBone = n; });
  const exNeck = new THREE.Quaternion(), exHead = new THREE.Quaternion();
  if (neckBone) saved.set(neckBone, new THREE.Quaternion());
  let exSaved = false;
  const exOrigin = new THREE.Vector3(), exHip = new THREE.Vector3(), exShoulder = new THREE.Vector3(), exDir = new THREE.Vector3(), exTmp = new THREE.Vector3();
  const exSnap = { body: new THREE.Vector3(), bodyQ: new THREE.Quaternion(), thigh: [new THREE.Quaternion(), new THREE.Quaternion()], shin: [new THREE.Quaternion(), new THREE.Quaternion()],
    foot: [new THREE.Vector3(), new THREE.Vector3()], footQ: [new THREE.Quaternion(), new THREE.Quaternion()], neck: new THREE.Quaternion(), head: new THREE.Quaternion() };
  const placeW = (s, f, u, out) => { out.copy(exOrigin).addScaledVector(vForward, f).addScaledVector(vSide, s); out.y = exOrigin.y + u; return out; };
  // Rotate the bone in world space around its own joint.
  function reorient(bone, change) {
    bone.getWorldQuaternion(qWorld);
    qAim.multiplyQuaternions(change, qWorld);
    bone.parent.getWorldQuaternion(qPar);
    bone.quaternion.copy(qPar).invert().multiply(qAim);
    bone.updateMatrixWorld(true);
  }
  const unlean = new THREE.Quaternion();
  const midOf = (a, b, out) => out.setFromMatrixPosition(a.matrixWorld).add(tip.setFromMatrixPosition(b.matrixWorld)).multiplyScalar(0.5);
  const RAISE = 4.5;   // cm, shoulder blade with the arm straight up
  const climbs = [0, 0];   // the hands go up by the same amount, or the elbows would bend
  function exercise(spec, w, exiting) {
    if (!ready || !legAxesReady || !bodyBone || !spec || w <= 0.001) return false;
    if (!touched) saveRest();
    if (!exSaved) { if (neckBone) exNeck.copy(neckBone.quaternion); if (headBone) exHead.copy(headBone.quaternion); exSaved = true; }
    root.updateMatrixWorld(true);
    vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
    vSide.set(1, 0, 0).transformDirection(model.matrixWorld);
    exOrigin.setFromMatrixPosition(root.matrixWorld);
    const full = w >= 0.999;
    if (!full) {
      exSnap.body.copy(bodyBone.position); exSnap.bodyQ.copy(bodyBone.quaternion);
      for (let i = 0; i < 2; i++) { exSnap.thigh[i].copy(leg[i].thigh.quaternion); exSnap.shin[i].copy(leg[i].shin.quaternion); exSnap.foot[i].copy(leg[i].foot.position); exSnap.footQ[i].copy(leg[i].foot.quaternion); }
      if (neckBone) exSnap.neck.copy(neckBone.quaternion); if (headBone) exSnap.head.copy(headBone.quaternion);
    }
    // The curve of the back (zero unless the pose asks): first, so the hip-to-shoulder line below includes it.
    spine?.set((spec.spineBend || 0) * w, (spec.spineSide || 0) * w, (spec.spineTwist || 0) * w);
    // trunk: swing the hip-to-shoulder line onto the lean, then put the hip sockets on the pelvis target
    exDir.copy(vForward).multiplyScalar(Math.sin(spec.trunk)); exDir.y = Math.cos(spec.trunk);
    if(spec.lean) exDir.addScaledVector(vSide,Math.tan(spec.lean)).normalize();
    midOf(leg[0].thigh, leg[1].thigh, exHip); midOf(parts.armL, parts.armR, exShoulder);
    reorient(bodyBone, qAim.setFromUnitVectors(exTmp.copy(exShoulder).sub(exHip).normalize(), exDir));
    // Bend above the pelvis so a lateral stretch does not lift the
    // extended-side foot. Both spine bones are restored by restore().
    if (spec.waist) {
      const lateral = spec.waist * w;
      tip.crossVectors(Y, vSide).normalize();
      reorient(parts.abdomen, qAim.setFromAxisAngle(tip, .58 * lateral));
      reorient(parts.torso, qAim.setFromAxisAngle(tip, .42 * lateral));
    }
    // Turning at the waist (八段錦, trunk rotations): the two spine bones share it.
    if (spec.twist) {
      reorient(parts.abdomen, qAim.setFromAxisAngle(Y, .5 * spec.twist * w));
      reorient(parts.torso, qAim.setFromAxisAngle(Y, .5 * spec.twist * w));
    }
    // The idle clip rolls the shoulders as weight shifts from one leg
    // to the other. Replace only that roll while supporting the torso.
    const support = Math.min(spec.hands?.[0]?.floor ?? 0, spec.hands?.[1]?.floor ?? 0);
    if (support > 0) {
      exTmp.setFromMatrixPosition(parts.armL.matrixWorld)
        .sub(tip.setFromMatrixPosition(parts.armR.matrixWorld));
      const roll = Math.atan2(exTmp.dot(tip.crossVectors(exDir,vSide)), exTmp.dot(vSide));
      reorient(bodyBone, qAim.setFromAxisAngle(exDir, (supportRoll - roll) * support));
    }
    midOf(leg[0].thigh, leg[1].thigh, exHip);
    placeW(spec.shift ?? 0, spec.pf, spec.pu, exShoulder).sub(exHip);
    bodyBone.getWorldPosition(exOrigin.set(0, 0, 0)).add(exShoulder);
    bodyBone.position.copy(bodyBone.parent.worldToLocal(exOrigin)); bodyBone.updateMatrixWorld(true);
    exOrigin.setFromMatrixPosition(root.matrixWorld);
    // head: the neck-to-head line follows the trunk, tipped up by headUp
    if (neckBone && headBone) {
      const a = spec.trunk - spec.headUp;
      exDir.copy(vForward).multiplyScalar(Math.sin(a)); exDir.y = Math.cos(a);
      const tilt = (spec.lean || 0) + .92 * (spec.waist || 0);
      if (tilt) exDir.addScaledVector(vSide, Math.tan(tilt)).normalize();
      exTmp.setFromMatrixPosition(headBone.matrixWorld).sub(vTmp2.setFromMatrixPosition(neckBone.matrixWorld));
      reorient(neckBone, qAim.setFromUnitVectors(exTmp.normalize(), exDir));
      // The dressed head looks slightly above the neck's perpendicular.
      // Level its local +Z in the exercise plane, retaining side bend,
      // axial rotation and the small attention cues added later.
      exTmp.set(0, 0, 1).transformDirection(headBone.matrixWorld);
      exShoulder.crossVectors(vSide, exDir).normalize();
      const chin = Math.atan2(exTmp.dot(exDir), exTmp.dot(exShoulder));
      tip.crossVectors(exDir, exShoulder).normalize();
      reorient(headBone, qAim.setFromAxisAngle(tip, clampNumber(chin, -.4, .4)));
      // Eyes raised to the hands: the chin was levelled above, so tip the face itself.
      if (spec.gazeUp) reorient(headBone, qAim.setFromAxisAngle(vSide, -spec.gazeUp * w));
      // Where he looks: a turn of the head to his left (+) or right, shared with the neck.
      if (spec.headYaw) {
        const gaze = clampNumber(spec.headYaw - (spec.twist || 0), -1.38, 1.38) * w;
        reorient(neckBone, qAim.setFromAxisAngle(Y, .4 * gaze));
        reorient(headBone, qAim.setFromAxisAngle(Y, .6 * gaze));
      }
    }
    // Rotate each collarbone about its own joint. The shoulder socket
    // travels around an ellipse while the arm IK keeps the hands relaxed.
    // A raised arm takes its shoulder blade along: past shoulder height the socket climbs a few
    // centimetres. With the socket left behind, the shirt folded into a hook in the armpit.
    const climb = i => {
      const arm = i ? parts.armR : parts.armL, h = spec.hands[i];
      if (!arm || h.floor) return 0;
      const above = h.u - (exTmp.setFromMatrixPosition(arm.matrixWorld).y - root.position.y);
      // In the triceps stretch the other hand holds this elbow: leave the socket where that grip expects it.
      return RAISE * THREE.MathUtils.smoothstep(above, 2, 58) * (1 - (spec.overhead || 0));
    };
    climbs[0] = climb(0); climbs[1] = climb(1);
    if (spec.protract || spec.shrug || climbs[0] || climbs[1]) {
      for (let i = 0; i < 2; i++) {
        const clavicle = shoulders[i], arm = i ? parts.armR : parts.armL;
        if (!clavicle || arm.parent !== clavicle) continue;
        exTmp.setFromMatrixPosition(arm.matrixWorld).sub(tip.setFromMatrixPosition(clavicle.matrixWorld));
        exDir.copy(exTmp).addScaledVector(vForward, (spec.protract || 0) * w);
        // The bind-pose clavicle already rises ~8 cm over an 11 cm bone.
        // Turning it further by itself pinches the shoulders into the neck.
        // Let the shoulder blade glide up the ribcage as the collarbone arcs.
        const lift=((spec.shrug || 0)+climbs[i])*w;
        exDir.y += .28*lift;
        const guide = shirtGuides[i];
        if (guide) arm.getWorldPosition(armAtRest);
        clavicleRest[i].copy(clavicle.position);
        rolledShoulders = true;
        if (lift) {
          tip.y += lift*.72;
          clavicle.position.copy(clavicle.parent.worldToLocal(tip));
        }
        reorient(clavicle, qAim.setFromUnitVectors(exTmp.normalize(),exDir.normalize()));
        if (guide) {
          // Transfer the socket displacement in shirt space. Keeping this
          // independent of arm rotation avoids twisting the edge on a raise.
          arm.getWorldPosition(guide.position);
          // A loose sleeve glides forward with the arm but takes up slack
          // vertically before the cuff and shoulder seam start to rise.
          guide.position.y = THREE.MathUtils.lerp(armAtRest.y, guide.position.y, 0.83);
          parts.torso.worldToLocal(guide.position).sub(parts.torso.worldToLocal(armAtRest));
          guide.updateMatrixWorld(true);
        }
      }
    }
    // legs
    kneeOut = spec.kneeOut;
    for (let i = 0; i < 2; i++) {
      const f = spec.feet[i], l = leg[i];
      const fu = Math.max(f.u, footU(f.toe));   // the toe tip never dips below the floor
      placeW(f.s, f.f, fu, l.target); l.toe = shoePitch(l, f.toe); l.heel = 0;
      if (full && exiting) {
        // The last walking footprints may still be several centimetres
        // behind the workout. Resume from its final standing targets.
        placeW(i ? -DIMS.feetS : DIMS.feetS, DIMS.feetF, DIMS.ankle, l.plant);
        l.plantYaw = root.rotation.y;
        l.swing = -1;
        l.stepLift = l.pivotLift = 0;
      }
      // Ground the blended shoe, not the invisible exercise target: during
      // the hand-off one leg may already have landed in the walking pose.
      heelLift[i] += w * (Math.max(0, fu - 4.72) - heelLift[i]);
    }
    // Aim the legs from hanging, not from where the lean swung them: bent right over they
    // pointed back, the shortest way to a raised knee changed sides and the thigh rolled over.
    tip.copy(vForward).multiplyScalar(Math.sin(spec.trunk)); tip.y = Math.cos(spec.trunk);
    unlean.setFromUnitVectors(tip.normalize(), Y);
    for (const l of leg) reorient(l.thigh, unlean);
    solveLegs(1, 0, 0);
    root.updateMatrixWorld(true);
    if (!full) {
      // The solved transforms already live on the bones. Interpolate
      // towards their saved pre-exercise state without overwriting the
      // destination first, including on the last frame of a stop.
      const idle = 1 - w;
      bodyBone.position.lerp(exSnap.body, idle);
      bodyBone.quaternion.slerp(exSnap.bodyQ, idle);
      for (let i = 0; i < 2; i++) {
        const l = leg[i];
        l.thigh.quaternion.slerp(exSnap.thigh[i], idle);
        l.shin.quaternion.slerp(exSnap.shin[i], idle);
        l.foot.position.lerp(exSnap.foot[i], idle);
        l.foot.quaternion.slerp(exSnap.footQ[i], idle);
      }
      if (neckBone) neckBone.quaternion.slerp(exSnap.neck, idle);
      if (headBone) headBone.quaternion.slerp(exSnap.head, idle);
      root.updateMatrixWorld(true);
    }
    return true;
  }
  const firstPhase = clock => leg[0].pivotLift > .01 && clock - lastClock < .12 ? 0 : .5;
  function footing(next, seatedWeight, floorY, dt = 0) {
    step.footing = next ?? null;
    if (!next) step.key = null;
    // Already at the seat when the page opens: the shoes still belong on their spots.
    else if (next.k >= 1 && !held.on && step.key !== next.key && ready && legAxesReady) {
      root.updateMatrixWorld(true);
      findSpots(next, floorY);
      holdSpots();
    }
    // Anything else taking him over: let the shoes go at once, over a few frames.
    if (next?.k >= 1) return;
    held.on = false;
    held.w = seatedWeight > 0.001 ? Math.max(0, held.w - dt * 5) : 0;
  }

  // Bend knees.
  // The walking pass already rolled the shoes. Preserve their world rotation
  // while resolving the knees again, or the heel roll is applied twice.
  const stoopFeet = [new THREE.Quaternion(), new THREE.Quaternion()];
  const stoopParent = new THREE.Quaternion();
  const stoopSoles = leg.map(l => l.foot);
  function stoop(cm, step, hips, grounded = false) {
    if (!ready || !(cm > .05 || step)) return;
    root.updateMatrixWorld(true);
    // Fit the support targets to the actual outsole before solving the knees.
    // The toe can sit below the floor even when the ankle target is correct.
    const heights = grounded && soleHeight?.(stoopSoles);
    // The right shoe supports the vacuum step even when the left toe is lower.
    const clearance = heights ? root.position.y - heights[1] : 0;
    leg.forEach((l,i) => {
      l.target.setFromMatrixPosition(l.foot.matrixWorld);
      l.target.y += clearance;
      l.foot.getWorldQuaternion(stoopFeet[i]);
    });
    vTmp.setFromMatrixPosition(bodyBone.matrixWorld).y -= cm;
    if (step) {
      vForward.set(0, 0, 1).transformDirection(model.matrixWorld);
      leg.forEach((l, i) => l.target.addScaledVector(vForward, step[i][0]).y += step[i][1]);
      vTmp.addScaledVector(vForward, hips);
    }
    bodyBone.position.copy(bodyBone.parent.worldToLocal(vTmp));
    bodyBone.updateMatrixWorld(true);
    solveLegs(1, 0, 0);
    leg.forEach((l,i) => {
      l.foot.parent.getWorldQuaternion(stoopParent).invert();
      l.foot.quaternion.copy(stoopParent).multiply(stoopFeet[i]);
    });
    root.updateMatrixWorld(true);
    if (grounded && heights) {
      // If the supporting ankle was beyond reach, lower the hips and solve
      // again. Moving the foot alone would stretch the shin.
      const lift = soleHeight(stoopSoles)?.[1] - root.position.y;
      if (lift > .15) {
        vTmp.setFromMatrixPosition(bodyBone.matrixWorld).y -= lift;
        bodyBone.position.copy(bodyBone.parent.worldToLocal(vTmp));
        bodyBone.updateMatrixWorld(true);
        solveLegs(1, 0, 0);
        leg.forEach((l,i) => {
          l.foot.parent.getWorldQuaternion(stoopParent).invert();
          l.foot.quaternion.copy(stoopParent).multiply(stoopFeet[i]);
        });
        root.updateMatrixWorld(true);
      }
    }
  }
  return { resetFreeStand:()=>{freeStandSettle=0;}, stoop, apply, footing, restore, reachLockedFeet, ready, firstPhase, parts, sit, thighTop, kneel, spine, get kneeling() { return knelt; }, turnLift: i => leg[i].pivotLift || 0, story: (seconds, snap) => { hand.story = seconds; hand.snap = snap; }, heelLift, footRise, exercise, climbs, place: (s, f, u, out) => { root.updateMatrixWorld(true); vForward.set(0, 0, 1).transformDirection(model.matrixWorld); vSide.set(1, 0, 0).transformDirection(model.matrixWorld); exOrigin.setFromMatrixPosition(root.matrixWorld); return placeW(s, f, u, out); } };
}

/**
 * Load and pose the human avatar used by the home plan.
 * Coordinates are centimetres, +Y is up, and yaw zero faces local -Z.
 */
export function createAvatar({ THREE, scene, M = {}, home = true, onError } = {}) {
  let petMotion=null;
  const root = new THREE.Group();
  root.name = 'avatar-rig';
  root.userData.isAvatar = true;
  root.visible = false;
  scene.add(root);

  let loadPromise = null;
  let portrait, secondary;
  const launch = Motion.makeSpring();
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let bones = {};
  const focusReader=readerFocus(),focusTV=returnLook();
  const pauseDesk=deskBreak();
  let playPose, lifePose, blendHands, sculptedHands, alive, seatedLife, groundOffset=0;
  let loaded = false;
  let lastPose = {};
  let clearFallbackPose = () => {};
  let normalized = null;
  let avatarScale = 1;
  let clearGazePose = () => {};
  let gazeYaw = 0;
  let gazePitch = 0;
  const balanced = home && !new URLSearchParams(globalThis.location?.search).has('legacyStance');
  let standing = 0;
  const lower = balanced && !new URLSearchParams(globalThis.location?.search).has('legacyBend');
  const support = {hips:0,chest:0,neck:0,nod:0};
  let offerTurn=0;
  const gaze = Motion.makeGaze();
  const relax = createRelaxed();
  const sights = {window:null,windowPitch:0,tree:null,treePitch:0};
  let xmas = null, xmasLook = 0;
  let ease = null, heard = 0, lastFacing = 0, stillX = 0, stillZ = 0, turnAge = Infinity;
  const gestureAt = new THREE.Vector3(), gestureTo = new THREE.Vector3();
  const footState = { left: null, right: null };
  let footVertices = { left: [], right: [] };
  const soleLocks=[null,null],solePoint=new THREE.Vector3(),soleOrigin=new THREE.Vector3();
  const soleRecords=[0,1].map(()=>({index:0,point:new THREE.Vector3()}));
  const ballFeet=[0,1].map(()=>({toP:new THREE.Vector3(),toQ:new THREE.Quaternion(),
    localP:new THREE.Vector3(),localQ:new THREE.Quaternion(),fromP:new THREE.Vector3(),
    fromQ:new THREE.Quaternion(),goalP:new THREE.Vector3(),goalQ:new THREE.Quaternion()}));
  const ballRootQ=new THREE.Quaternion(),ballInvQ=new THREE.Quaternion();
  let ballFeetReady=false,ballSwing=-1,ballTime=0,swingLead=false,swingPlaying=false,leadOn=false;
  let solePoints = null, shortTravel = 0;
  // The shoe soles are rigidly bound to the feet. Use their actual support
  // points during a planted journey turn, including the rolled toe.
  const supportFeet=[null,null],supportHeight=[0,0];
  function soleHeight(feet) {
    if (!solePoints) {
      const mesh=normalized?.getObjectByName('outfit-baked');
      if (!mesh?.skeleton) return null;
      solePoints=feet.map((foot,i)=>{
        const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+(i?'r':'l'));
        const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
        if(!part||!inverse)return [];
        return Array.from({length:part.vertexCount},(_,j)=>new THREE.Vector3()
          .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+j)
          .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
      });
    }
    if(!solePoints[0].length||!solePoints[1].length)return null;
    for(let i=0;i<2;i++){
      const foot=feet[i];
      foot.updateWorldMatrix(true,false);
      const e=foot.matrixWorld.elements;
      let y=Infinity;
      for(const p of solePoints[i])y=Math.min(y,e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13]);
      supportHeight[i]=y;
    }
    return supportHeight;
  }
  // During a ball turn, keep each support shoe in the room. Only the
  // airborne shoe follows the changing stance heading.
  const ballGame=play=>!!play&&!play.ballReturning&&play.swing==null&&(play.phase==='tease'||play.phase==='ready'||play.phase==='throw');
  function placeBallFeet(feet,dt,play,dogs,cx,cy){
    root.getWorldQuaternion(ballRootQ);
    ballInvQ.copy(ballRootQ).invert();
    if(!ballFeetReady){
      for(let i=0;i<2;i++){
        const f=ballFeet[i],foot=feet[i];
        foot.getWorldPosition(f.toP);foot.getWorldQuaternion(f.toQ);
        if(solePoints?.[i]?.length){
          let low=Infinity;
          for(const p of solePoints[i]){
            solePoint.copy(p).applyMatrix4(foot.matrixWorld);
            low=Math.min(low,solePoint.y);
          }
          f.toP.y-=low-root.position.y;
        }
        root.worldToLocal(f.localP.copy(f.toP));
        f.localQ.copy(ballInvQ).multiply(f.toQ);
      }
      ballFeetReady=true;ballSwing=-1;ballTime=0;
    }
    // The game over or broken off: each shoe steps to where the usual solver has it by now, then goes back to it.
    const playing=ballGame(play),lead=playing&&(play.phase==='ready'&&play.age>=.5||play.phase==='throw'&&play.age<.25);
    let best=-1,error=0,lifted=false;
    for(let i=0;i<2;i++){
      const f=ballFeet[i];
      f.goalP.copy(f.localP);
      // A step once begun is finished: its landing spot does not change in the air.
      const begun=ballSwing===i,front=i===0&&(begun?swingLead:lead),own=begun?swingPlaying:playing;
      if(front)f.goalP.z-=12;
      root.localToWorld(f.goalP);
      if(i===0)leadOn=front;
      if(front&&!begun){
        const x=f.goalP.x+cx,y=f.goalP.z+cy;
        let blocked=false;
        for(const d of dogs)if(Math.hypot(x-d.x,y-d.y)<30){blocked=true;break;}
        for(const item of M.furniture||[]){
          if(blocked)break;
          if(item.visible===false||item.hidden||item.category==='dog'||item.solid===false)continue;
          const a=item.angle||0,dx=x-item.x,dy=y-item.y;
          const u=dx*Math.cos(a)+dy*Math.sin(a),v=-dx*Math.sin(a)+dy*Math.cos(a);
          blocked=Math.hypot(Math.max(0,Math.abs(u)-(item.w||0)/2),Math.max(0,Math.abs(v)-(item.d||0)/2))<30;
        }
        if(blocked){leadOn=false;f.goalP.copy(f.localP);root.localToWorld(f.goalP);}
      }
      if(own)f.goalQ.copy(ballRootQ).multiply(f.localQ);
      else{
        const floor=f.goalP.y;
        feet[i].getWorldPosition(f.goalP);feet[i].getWorldQuaternion(f.goalQ);
        if(f.goalP.y-floor>1)lifted=true;
        f.goalP.y=floor;
      }
      const gap=Math.hypot(f.goalP.x-f.toP.x,f.goalP.z-f.toP.z);
      if(gap>error){error=gap;best=i;}
    }
    if(ballSwing<0&&error>(playing?3:.5)&&best>=0){
      ballSwing=best;ballTime=0;swingLead=best===0&&leadOn;swingPlaying=playing;
      const f=ballFeet[best];
      f.fromP.copy(f.toP);f.fromQ.copy(f.toQ);
    }
    if(ballSwing>=0){
      const f=ballFeet[ballSwing];
      ballTime=Math.min(1,ballTime+dt/.26);
      const u=clampNumber((ballTime-.2)/.6,0,1),k=u*u*(3-2*u);
      f.toP.lerpVectors(f.fromP,f.goalP,k);
      f.toP.y+=6*Math.sin(Math.PI*ballTime);
      f.toQ.copy(f.fromQ).slerp(f.goalQ,k);
      if(ballTime>=1)ballSwing=-1;
    }else if(!playing&&!lifted)ballFeetReady=false;
  }
  // Optional gear from the outfit (a cap on the head, a day pack on the back). The pack comes off while seated.
  const gearWanted = { cap: false, pack: true, shoes: true };
  let footwear = null, wardrobe = null, dresser = null, dressed = false;
  let gearMeshes = {};
  let leashRig = null;
  let gait = null;
  let facing=null,seatHeight=0,stepped=false;
  const turnHips = Pivot.createHipTurn?.();
  let neckEase;
  const sides=['left','right'],ankleRest={left:new THREE.Vector3(),right:new THREE.Vector3()};
  const corrected={left:null,right:null};
  const seatFeet=sides.map(()=>({p:new THREE.Vector3(),q:new THREE.Quaternion(),local:new THREE.Quaternion(),toP:new THREE.Vector3(),toQ:new THREE.Quaternion()}));
  const exchangePoint=new THREE.Vector3(),exchangePalm=new THREE.Vector3(),exchangeContact=new THREE.Vector3(0,.18,0);
  const exchangeHand=new THREE.Quaternion(),exchangeTurn=new THREE.Quaternion();
  const EXCHANGE_FRONT=30,EXCHANGE_HEIGHT=96,exchangeGoal=new THREE.Quaternion();   // cm
  // Palm bone: +Y to the knuckles, -Z the palm face. Knuckles forward and a little inward, palms towards each other.
  const exchangeFist=[-1,1].map(q=>{const y=new THREE.Vector3(-.45*q,-.12,-.88).normalize(),z=new THREE.Vector3(q,.35,0);
    z.addScaledVector(y,-z.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y,z),y,z));});
  const exchangeReach={hand:exchangeHand,contact:exchangeContact,localSolve:true,bend:new THREE.Vector3(),bendWeight:0};
  let seatFeetReady=false,seatFeetContinuing=false,seatFeetRestore=false;
  const footGoal=new THREE.Vector3(),footQ=new THREE.Quaternion(),footParent=new THREE.Quaternion();
  const seatRoot=new THREE.Vector3();
  // Feet on the stairs: cm/s a foot may be moved off the walk clip, how high it still counts as down, how far it may be held.
  const STAIR_FOOT_RATE=200,STAIR_STEP_RATE=500,STAIR_PLANTED=1.5,STAIR_REACH=14;
  let stairBase=0;
  const stairWant=new THREE.Vector3();
  const stairFeet={left:{offset:new THREE.Vector3(),last:new THREE.Vector3(),live:false,hold:null},right:{offset:new THREE.Vector3(),last:new THREE.Vector3(),live:false,hold:null}};
  function releaseAnkles(){
    if(seatFeetRestore){
      sides.forEach((side,i)=>footBone(side)?.quaternion.copy(seatFeet[i].local));
      seatFeetRestore=false;
    }
    for(const side of sides)if(corrected[side]){
      corrected[side].position.copy(ankleRest[side]);corrected[side]=null;
    }
  }
  // A quick sit/stand reversal can replace the drawn ankle pose even when
  // the root barely moves. Bound the world-space feet before re-solving legs.
  function easeSeatFeet(active,reset,dt,walking,seatAllowed){
    const left=footBone('left'),right=footBone('right');
    const moved=seatFeetReady?root.position.distanceTo(seatRoot):0;
    reset ||= moved>90;
    // Per second, not per frame: at 30 fps a fixed step left his feet half a metre behind him.
    // The swinging foot travels about 3.2 times as fast as he walks.
    const pace=walking?Math.min(220,moved/Math.max(dt,.001)):0,step=Math.max(seatHandover>0||turnHandover>0?345:300,4*pace)*dt,turn=(pace>20?14:6)*dt;
    seatRoot.copy(root.position);
    if(!left||!right||reset){seatFeetReady=false;seatFeetContinuing=false;}
    if(!left||!right)return;
    let changed=false;
    if(seatFeetReady&&(active||seatFeetContinuing)){
      for(let i=0;i<2;i++){
        const f=i?right:left,old=seatFeet[i];
        f.getWorldPosition(old.toP);f.getWorldQuaternion(old.toQ);
        if(old.toP.distanceTo(old.p)>step||old.toQ.angleTo(old.q)>turn)changed=true;
      }
      const solveSeat=seatAllowed&&(!!seatFlag||sitT>0||seatHandover>0||turnHandover>0);
      if(changed){
        for(let i=0;i<2;i++){
          const f=i?right:left,old=seatFeet[i];
          footGoal.copy(old.toP).sub(old.p).clampLength(0,step).add(old.p);
          const angle=old.q.angleTo(old.toQ);
          footQ.copy(old.q).slerp(old.toQ,angle>0?Math.min(1,turn/angle):1);
          if(solveSeat){old.toP.copy(footGoal);old.toQ.copy(footQ);}
          else{
            corrected[sides[i]]=f;ankleRest[sides[i]].copy(f.position);old.local.copy(f.quaternion);
            f.position.copy(f.parent.worldToLocal(footGoal));
            f.quaternion.copy(f.parent.getWorldQuaternion(footParent)).invert().multiply(footQ);
            f.updateWorldMatrix(true,true);
          }
        }
      }
      if(solveSeat){
        for(let i=0;i<2;i++){
          const f=i?right:left;
          corrected[sides[i]]=f;ankleRest[sides[i]].copy(f.position);seatFeet[i].local.copy(f.quaternion);
        }
        seatFeetRestore=true;gait?.reachLockedFeet(dt,true,seatFeet);
      }else if(changed){seatFeetRestore=true;gait?.reachLockedFeet(dt,true);}

    }
    for(let i=0;i<2;i++){const f=i?right:left;f.getWorldPosition(seatFeet[i].p);f.getWorldQuaternion(seatFeet[i].q);}
    seatFeetReady=true;seatFeetContinuing=changed;
  }
  // Sitting down and standing up ease over SIT_TIME seconds: the hips, the clip crossfade, the leg and hand
  // poses and the slide from where he stood onto the seat all follow the same eased 0..1 weight.
  const SIT_TIME = 0.9, UP_TIME = 1.1, ANKLE_Y = 4.72, LEASH_FIST = 3.6, EXERCISE_FADE = 0.3;
  // Bodyweight exercise (R6): last pose asked for, and how much of it is applied (fades in and out over EXERCISE_FADE).
  const exLast = makePose(), exTarget = new THREE.Vector3(), exHandQ = new THREE.Quaternion(), exHandM = new THREE.Matrix4();
  const exSide = new THREE.Vector3(), exD = new THREE.Vector3(), exN = new THREE.Vector3(), exBend = new THREE.Vector3(), exThigh = new THREE.Vector3();
  const tapQ = new THREE.Quaternion(), tapOffset = [1, -1].map(s =>
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-.45,0,-s*.78,'ZXY')));
  const handQ = new THREE.Quaternion(), exTmpX = new THREE.Vector3();
  const exX = new THREE.Vector3(), exY = new THREE.Vector3(), exZ = new THREE.Vector3(0, 1, 0);
  let exW = 0;
  let placedAgo = 9;
  let figureBlend=1;
  const giveJoints=[]; let giveRelease=false;
  let crouchT = 0, sitT = 0, seatMemo = 0, seatFlag = null, slideT = 1, armsT = 0;
  // At the table the hands are busy with bowl and spoon: there he sits down and gets up a little quicker,
  // with the trunk barely leaning. A slower, deeper sit moves the hands too fast or through the table top.
  const TABLE_SIT_TIME = 0.8;
  let atTable = false, turnedSeatT = 9;
  const offerTarget = new THREE.Vector3(), offerHead = new THREE.Vector3();
  const headLevelQ=new THREE.Quaternion();
  const seatTmp = new THREE.Vector3(), armRest = { half: 0, top: 0 };
  const slide = { x: 0, z: 0 }, seatTopPoint = { y: 0 };
  const SEAT_HAND = .8; // how far from hip to knee a resting hand lies
  const seatLife=id=>id==='read'||id==='pad'||id==='takein';
  let legacySeat=false, wasSeated=false;
  let readFollow=true, seatHandover=0, turnHandover=0, lastLifeKind='', lastLaundryLeg=-1, lifeHandover=0, armSettling=false, leashSettling=false;
  // The standing gait supplies the free-arm offsets. Its solver stops on
  // the first seated frame, so carry those local joint rotations into the
  // sit and release them as the thigh targets take over.
  let seatArmFade = 1, seatArmWas = false, seatArmSaved = false;
  const seatArmCarry = Array.from({length: 6}, () => new THREE.Quaternion());
  const seatPlay = { reaches: [
    { side: 'L', target: new THREE.Vector3(), weight: 0, style: 'rest', thigh: true },
    { side: 'R', target: new THREE.Vector3(), weight: 0, style: 'rest', thigh: true }
  ] };
  const smoothStep = (v) => { const u = clampNumber(v, 0, 1); return u * u * (3 - 2 * u); };
  const travel = { ux: 0, uz: 0, turn: 0, onGround: false, cut: false };
  const leadCarry = { k: [0, 0], live: false, rain: 0 };
  let freePoseWas=false,freePoseHold=0,freePoseBlend=0,strideGate=0,leadsWere=false;
  let releaseMotion=false,releaseTime=0,previousLeadWeight=0,releaseAge=Infinity,previousReleaseLife='';
  const gaitState = { cycle: 0, lastWalk: null, stride: 92, speed: 1, walkW: 0, stairsW: 0, grade: 0, flight: null, clock: 0, lastRootY: null, lastDt: 1 / 60, climb: 0 };

  const resetFootTracking = () => {
    footState.left = footState.right = null;
  };
  const footBone = (side) => bones[`foot.${side === 'left' ? 'l' : 'r'}`]
    ?? bones[`foot${side === 'left' ? 'l' : 'r'}`]
    ?? null;

  // Hold the point of contact while the shoe rolls. The ankle itself moves
  // around the toe or heel as weight transfers to the other foot.
  function lockSoles(feet,live,strength=1,floorRoll=false,ground=null) {
    if(!live||!solePoints){soleLocks.fill(null);return;}
    feet.forEach((foot,i)=>{
      foot.updateWorldMatrix(true,false);
      const points=solePoints[i],old=soleLocks[i],m=foot.matrixWorld;
      if(old){
        solePoint.copy(points[old.index]).applyMatrix4(m);
        const height=solePoint.y-(ground?ground(solePoint.x,solePoint.z):0);
        let touching=height<=(ground?1.5:.5);
        if(floorRoll&&!touching&&height<=3){
          for(const p of points){
            const e=m.elements;
            solePoint.copy(p).applyMatrix4(m);
            if(solePoint.y-(ground?ground(solePoint.x,solePoint.z):0)<=.5){touching=true;break;}
          }
          solePoint.copy(points[old.index]).applyMatrix4(m);
        }
        if(touching){
          const dx=old.point.x-solePoint.x,dz=old.point.z-solePoint.z;
          // A long step has left contact; never stretch a leg to retain it.
          const gap=Math.hypot(dx,dz);
          if(gap<30){
            corrected[sides[i]]=foot;ankleRest[sides[i]].copy(foot.position);
            foot.getWorldPosition(soleOrigin);soleOrigin.x+=dx*strength;soleOrigin.z+=dz*strength;
            foot.position.copy(foot.parent.worldToLocal(soleOrigin));
            foot.updateWorldMatrix(true,true);
          }
        }
      }
      let index=0,low=Infinity;
      for(let j=0;j<points.length;j++){
        const p=points[j],e=foot.matrixWorld.elements,y=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13];
        if(y<low){low=y;index=j;}
      }
      const record=soleRecords[i];
      record.index=index;record.point.copy(points[index]).applyMatrix4(foot.matrixWorld);
      soleLocks[i]=low-(ground?ground(record.point.x,record.point.z):0)<=(ground?1.5:.5)?record:null;
    });
  }

  // The GLB foot-centre measurement uses vertices dominated by the matching foot joint.
  const cacheFootVertices = (model) => {
    footVertices = { left: [], right: [] };
    model.traverse((node) => {
      if (!node.isSkinnedMesh || !node.skeleton) return;
      const indices = node.geometry?.getAttribute?.('skinIndex');
      const weights = node.geometry?.getAttribute?.('skinWeight');
      if (!indices || !weights) return;
      const boneIndex = {};
      node.skeleton.bones.forEach((bone, index) => {
        const name = bone.name.toLowerCase();
        if (/^foot\.?l$/.test(name)) boneIndex.left = index;
        if (/^foot\.?r$/.test(name)) boneIndex.right = index;
      });
      for (const side of ['left', 'right']) {
        if (boneIndex[side] === undefined) continue;
        const getIndex = [indices.getX, indices.getY, indices.getZ, indices.getW];
        const getWeight = [weights.getX, weights.getY, weights.getZ, weights.getW];
        for (let vertex = 0; vertex < indices.count; vertex += 1) {
          let weight = 0;
          for (let slot = 0; slot < indices.itemSize; slot += 1) {
            if (getIndex[slot].call(indices, vertex) === boneIndex[side]) weight += getWeight[slot].call(weights, vertex);
          }
          if (weight >= 0.35) footVertices[side].push({ mesh: node, vertex, weight });
        }
      }
    });
  };

  const positions={left:new THREE.Vector3(),right:new THREE.Vector3()};
  const centers={left:new THREE.Vector3(),right:new THREE.Vector3()},localFoot=new THREE.Vector3();
  const footCenter = (side) => {
    const vertices = footVertices[side];
    if (!vertices.length) return null;
    const point = centers[side].set(0,0,0);
    const local = localFoot;
    let total = 0;
    for (const { mesh, vertex, weight } of vertices) {
      local.fromBufferAttribute(mesh.geometry.getAttribute('position'), vertex);
      mesh.applyBoneTransform(vertex, local);
      mesh.localToWorld(local);
      point.addScaledVector(local, weight);
      total += weight;
    }
    return total > 0 ? point.multiplyScalar(1 / total) : null;
  };

  const reportError = (error) => {
    if (typeof onError === 'function') onError(error);
  };

  let focusBones=null;
  const findBone = (patterns) => {
    const entries = Object.entries(bones);
    for (const pattern of patterns) {
      const match = entries.find(([name]) => pattern.test(name));
      if (match) return match[1];
    }
    return null;
  };

  const applyFallbackPose = ({ crouched, seated, weight }) => {
    clearFallbackPose();
    const hips = findBone([/hips|pelvis|root/i]);
    const spine = findBone([/abdomen|spine/i]);
    const upperLegs = Object.entries(bones).filter(([name]) => /upleg|thigh|upper.?leg/i.test(name)).map(([, bone]) => bone);
    const lowerLegs = Object.entries(bones).filter(([name]) => /leg|calf|shin/i.test(name) && !/upleg|thigh|upper.?leg/i.test(name)).map(([, bone]) => bone);
    if (!hips && !spine && !upperLegs.length) return;

    if (!crouched && !seated) return;

    // Overlay the fallback on the current animation pose. Mixer updates reset
    // animated channels on the next frame, so these offsets never accumulate.
    const bend = seated ? 1.15 : -1.1;
    const changes = [];
    const add = (bone, property, axis, delta) => {
      if (!bone) return;
      const target = property === 'position' ? bone.position : bone.rotation;
      changes.push([target, axis, target[axis]]);
      target[axis] += delta * weight;
    };
    // Lower the shared body frame so both hip and upper-leg joints descend.
    // The normalized group uses centimetres for its position.
    add(bones.body ?? hips, 'position', 'y', -(seated ? 48 : 30) / avatarScale);
    add(spine, 'rotation', 'x', seated ? -0.12 : 0.24);
    upperLegs.slice(0, 2).forEach((bone) => add(bone, 'rotation', 'x', bend));
    lowerLegs.slice(0, 2).forEach((bone) => add(bone, 'rotation', 'x', seated ? -1.45 : 1.78));
    clearFallbackPose = () => {
      changes.forEach(([target, axis, value]) => { target[axis] = value; });
      clearFallbackPose = () => {};
    };
  };

  const setAction = (name, cut) => {
    const next = actions[name];
    if (!next) return;
    // Cut: the sitting clip is not left fading out, or it would hold both shoes in the air.
    if (cut && actions.sit && actions.sit !== next && actions.sit.isRunning()) {
      actions.sit.stop(); activeAction?.stop(); next.reset().play(); activeAction = next; return;
    }
    if (next === activeAction) return;
    next.reset().play();
    if (activeAction) next.crossFadeFrom(activeAction, (next===actions.sit||activeAction===actions.sit)?(atTable?TABLE_SIT_TIME:SIT_TIME):0.25, true);
    activeAction = next;
  };

  const load = () => {
    if (loadPromise) return loadPromise;
    loadPromise = import('./asset_stream.js').then(async stream => {
      const handTools=await import('./free_hands.js');
      makeFreeHands=handTools.createFreeHands;petMotion=handTools.createPetWrists(THREE,root);
      const face = typeof window !== 'undefined' && globalThis.DecompressionStream
        ? import('./owner_portrait.js').then(async mod=>[mod,await mod.loadPortrait(THREE)])
          .catch(error=>{console.warn('V7 portrait unavailable',error);return null})
        : null;
      const sculpt = typeof window !== 'undefined'
        ? import('./owner_hands.js').then(async mod=>[mod,await mod.loadHands()])
          .catch(error=>{console.warn('Sculpted hands unavailable',error);return null})
        : null;
      const gltf=await stream.loadCharacter(new URL('./assets/avatar.glb',import.meta.url).href);
          const model = gltf.scene;
          // Evaluate the idle animation before measuring skinned vertices.
          const poseMixer = new THREE.AnimationMixer(model);
          const idleClip = gltf.animations?.find((clip) => /idle|stand|breath|rest/i.test(clip.name));
          if (idleClip) {
            poseMixer.clipAction(idleClip).play();
            poseMixer.update(3.3);
            model.updateMatrixWorld(true);
          }
          const bounds = new THREE.Box3().setFromObject(model, true);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          bounds.getSize(size);
          bounds.getCenter(center);
          if (!(size.y > 0)) throw new Error('Avatar model has no measurable height');

          // Put the feet on the origin and scale adult height to 170 cm.
          normalized = new THREE.Group();
          avatarScale = 170 / size.y;
          normalized.position.set(-center.x * avatarScale, -bounds.min.y * avatarScale, -center.z * avatarScale);
          normalized.scale.setScalar(avatarScale);
          // glTF character assets face +Z; align the rig's zero yaw to -Z.
          normalized.rotation.y = Math.PI;
          normalized.add(model);
          root.add(normalized);

          model.traverse((node) => {
            if (node.isBone) bones[node.name.toLowerCase()] = node;
          });
          focusBones=null;
          portrait = attachAvatarOutfit({ THREE, normalized, bones, home, cmPerUnit: avatarScale });
          const portraitAsset=await face;
          if(portraitAsset){
            const [mod,geometry]=portraitAsset;
            portrait=mod.mountPortrait(THREE,normalized,geometry,portrait);
          }
          secondary = followThrough(normalized);
          blendHands = handContacts(THREE,root,normalized.getObjectByName('outfit-baked'));
          // The former hands stay in view until the sculpted pair is ready.
          // They are far smaller than the portrait and normally here already; a slow line does not hold him up.
          const handsReady=sculpt?.then(asset=>{if(asset){sculptedHands=asset[0].mountHands(THREE,normalized,asset[1]);root.userData.sculptedHands=sculptedHands?.mesh}})
            .catch(error=>console.warn('Sculpted hands unavailable',error));
          if(handsReady)await Promise.race([handsReady,new Promise(done=>setTimeout(done,2500))]);
          gearMeshes = normalized.userData.gear ?? {};
          footwear = makeFootwear(root);
          wardrobe = makeWardrobe(root); dresser = createDresser(wardrobe);
          gearMeshes.hair = normalized.getObjectByName('owner-v7-r5')?.userData.capOn;
          leashRig = createAvatarLeashes({ THREE, scene, bones, avatarRoot:root });
          cacheFootVertices(model);
          gait = createAvatarGait({ THREE, model, bones, root, soleHeight });
          if(gait.ready)playPose=createPlayPose(THREE,root,gait.parts,gait);
          if(playPose?.arms){playPose.arms.stoop=gait.stoop;}
          if (gltf.animations?.length) {
            mixer = new THREE.AnimationMixer(model);
            const named = gltf.animations.map((clip) => [clip.name.toLowerCase(), mixer.clipAction(clip)]);
            actions.idle = named.find(([name]) => /idle|stand|breath|rest/.test(name))?.[1];
            actions.walk = named.find(([name]) => /walk|locomotion/.test(name))?.[1];
            actions.run = named.find(([name]) => /run/.test(name))?.[1];
            actions.sit = named.find(([name]) => /mansitting|sit|seat/.test(name))?.[1];
            actions.crouch = named.find(([name]) => /crouch|squat/.test(name))?.[1];
            if (actions.sit) { actions.sit.setLoop(THREE.LoopOnce, 1); actions.sit.clampWhenFinished = true; }
            setAction(actions.idle ? 'idle' : Object.keys(actions).find((key) => actions[key]));
          }
          loaded = true;
          update(lastPose);
          stream.warm(root);
          return api;
    }).catch((error) => { loadPromise = null; reportError(error); throw error; });
    return loadPromise;
  };

  const drawnAnkles=[new THREE.Vector3(),new THREE.Vector3()];
  const ankleNow=new THREE.Vector3();
  let lastSupport=-1, floorLeft=0;   // cm the walk's grounding still holds him up or down after it ends
  let drawnValid=false;
  let floorCorrection=0;
  const routeHeadQ=new THREE.Quaternion(),routeParentQ=new THREE.Quaternion(),routeTurnQ=new THREE.Quaternion();
  const routeDir=new THREE.Vector3(),routeUp=new THREE.Vector3(0,1,0);
  const routeHeadRest=new THREE.Quaternion();
  const routeChestRest=new THREE.Quaternion();
  let routeHeadChanged=null,routeChestChanged=null,routeLead=0;
  const wrappedYaw=a=>Math.atan2(Math.sin(a),Math.cos(a));
  let lastChest=NaN,lastHead=NaN;
  function followYaw(shown,target,previous,rate,dt){
    const goal=shown+wrappedYaw(target-shown);
    return Number.isFinite(previous)
      ? previous+clampNumber(wrappedYaw(goal-previous),-rate*dt,rate*dt) : shown;
  }
  function routeYawOffset(bone,offset){
    bone.getWorldQuaternion(routeHeadQ);
    bone.parent.getWorldQuaternion(routeParentQ);
    routeTurnQ.setFromAxisAngle(routeUp,offset);
    bone.quaternion.copy(routeParentQ).invert().multiply(routeTurnQ).multiply(routeHeadQ);
    bone.updateMatrixWorld(true);
  }
  function update({ posed, life, approach, x, z, yaw, stairAt, stairBackwards, walking, walkDistance, playback = 1, crouched, seated, visible, dt, dogs = [], leashDogs = dogs, cx = 0, cy = 0, seatOffset = 0, seatArms, exercise, leashes: leashesInput, holdLeash, play, greet = false, time = 0, lookAt, footing, ahead, viewer, automatic = false, floorWalk = false, stepFacing = false, snapFacing = false, turnIn, freeWalk: indoorWalk = undefined, still = false, snap = false } = {}) {
    if(routeChestChanged){routeChestChanged.quaternion.copy(routeChestRest);routeChestChanged=null;}
    if(routeHeadChanged){routeHeadChanged.quaternion.copy(routeHeadRest);routeHeadChanged=null;}
    // Before the pose restores: some of them put the whole body back where they found it.
    neckEase?.restore();
    normalized?.userData.twists?.forEach(settle => settle(lastPose?.visible !== false));   // the frame just shown
    if(normalized)normalized.position.y-=groundOffset+floorCorrection;
    floorCorrection=0;
    groundOffset=0;
    normalized?.position.sub(carry);
    carry.set(0, 0, 0);
    lifePose?.restore();
    const leashes = Boolean(leashesInput);
    lastPose = { ...lastPose, x, z, yaw, walking, walkDistance, playback, crouched, seated, visible, dt, dogs, leashDogs, cx, cy, seatOffset, leashes: leashesInput, holdLeash };
    // Making juice he side-steps along the counter; his feet follow on their own.
    const along = juiceStep(life);
    if (along) { x += along * Math.cos(life.anchor?.angle || 0); z += along * Math.sin(life.anchor?.angle || 0); }
    // External rope renderers opt in explicitly. An omitted flag means free hands.
    const leashHeld = holdLeash ?? leashes;
    const rootYBefore = root.position.y, wasVisible = root.visible;
    const dx = (x ?? root.position.x) - root.position.x, dz = (z ?? root.position.z) - root.position.z;
    const displacement = Math.hypot(dx, dz);
    const smoothDt=Math.min(.1,Math.max(0,dt||0));
    // Sit down / stand up: a jump of the host's position (onto the seat, back off it) slides in over SIT_TIME.
    const seatChanged=Boolean(seated)!==seatFlag;
    if (seatChanged) {
      if(seatFlag!==null||seated){seatHandover=1.15; if(!seated)turnHandover=2.5;}
      if (seatFlag !== null && Number.isFinite(x) && Number.isFinite(z)) {
        // A rapid reversal can already be back within 1 cm. Never reuse
        // the previous seat's residual offset on that new standing frame.
        slideT = 1;
        const jx = root.position.x - x, jz = root.position.z - z;
        if (Math.hypot(jx, jz) > 1 && Math.hypot(jx, jz) < 150) { slide.x = jx; slide.z = jz; slideT = 0; }
      }
      if (seatFlag !== null) turnedSeatT = 0;
      seatFlag = Boolean(seated);
    }
    if (seated) atTable = life?.id === 'eat';
    const sitTime = !seated ? UP_TIME : atTable ? TABLE_SIT_TIME : SIT_TIME;
    slideT = Math.min(1, slideT + smoothDt / sitTime);
    const slideK = 1 - smoothStep(slideT);
    if (Number.isFinite(x)) root.position.x = x + slide.x * slideK;
    if (Number.isFinite(z)) root.position.z = z + slide.z * slideK;
    releaseAnkles();
    if (seated && Number.isFinite(seatOffset)) seatMemo = seatOffset;
    // Put somewhere else altogether: he is not seen getting up off a seat that is no longer there.
    const elsewhere = !life && !seated && displacement > 150;
    const sitStep = facing === null || elsewhere ? 1 : smoothDt / sitTime;
    sitT = clampNumber(sitT + (seated ? sitStep : -sitStep), 0, 1);
    const sitE = smoothStep(sitT);
    seatHeight = seatMemo * sitE;
    const seatY=seatHeight;
    root.position.y=seatY;
    let lookAhead=0, plantedTurn=false, broughtIn=false;
    if(Number.isFinite(yaw)){
      if(stepFacing||turnIn||walking&&floorWalk&&!stairAt)stepped=true;   // also straight from a walk into the next job
      if(facing===null||!root.visible||!visible||snapFacing||snap)facing=-yaw;
      // An arm coming down after a broken-off throw does not hold his feet: he turns to the next job as usual.
      else if(play&&!play.ballReturning&&!stepFacing){
        if(play.swing!=null||play.phase!=='tease'&&play.phase!=='ready'&&play.phase!=='throw'){
        // His feet may still be stepping round when the next job starts: bring the rest of the turn in, never at once.
        const rest=Math.atan2(Math.sin(-yaw-facing),Math.cos(-yaw-facing)),most=6*smoothDt*Math.max(1,playback||1);
        if(stepped&&Math.abs(rest)>most&&displacement<20){facing+=Math.sign(rest)*most;broughtIn=true;}
        else{facing=-yaw;stepped=false;}
        }
      }
      const delta=Math.atan2(Math.sin(-yaw-facing),Math.cos(-yaw-facing));
      const ballTurn=play?.swing==null&&(play?.phase==='tease'||play?.phase==='ready'||play?.phase==='throw');
      const onFeet = expressive && wasVisible && !walking && !crouched && !sitE && !exercise &&
        !life && (!play || play.ballReturning || stepFacing || ballTurn) && !(stairAt && !stairAt.solve) && displacement < .1 && playback === 1;
      plantedTurn = onFeet;
      if (onFeet && Math.abs(delta) > .17) turnAge = 0;
      let turned = turnHips?.(delta, smoothDt, onFeet, Math.max(1, playback || 1), automatic, ballTurn||indoorWalk && !automatic) ?? delta * (1 - Math.exp(-smoothDt * 9));
      if(ballTurn&&onFeet)turned=clampNumber(turned,-2.1*smoothDt,2.1*smoothDt);
      if(!broughtIn)facing += turned;
      // Walking towards a corner, the head goes round it before the body does.
      const next = walking && Number.isFinite(ahead) ? Math.atan2(Math.sin(-ahead-facing),Math.cos(-ahead-facing)) : 0;
      lookAhead=clampNumber(Math.abs(next)>Math.abs(delta) ? next : delta,-.62,.62);
      root.rotation.set(0,facing,0);
    }
    if (typeof visible === 'boolean') root.visible = visible && loaded;
    if (!loaded || !root.visible) { if(lifePose)setKitchenActivity(null); petMotion?.reset(); gait?.resetFreeStand(); resetFootTracking(); leashRig?.hide(); return { tracked: false, contact: null }; }

    // Restore the unmodified heading even when yaw is omitted on subsequent frames.
    if (!Number.isFinite(yaw)) root.rotation.set(0,facing ?? 0,0);
    // Face the muzzle with the whole stance before reaching across the knee.
    // The caller's yaw is restored at the start of each update.
    let wantedOfferTurn=0;
    if(play?.phase==='give'&&play.target){
      root.worldToLocal(offerTarget.copy(play.target));
      wantedOfferTurn=clampNumber(Math.atan2(offerTarget.x,-offerTarget.z),-1.48,1.48);
    }
    const offerStep=5*smoothDt;
    if(snap)offerTurn=wantedOfferTurn;
    offerTurn+=clampNumber((wantedOfferTurn-offerTurn)*(1-Math.exp(-10*smoothDt)),-offerStep,offerStep);
    if(Math.abs(offerTurn)>1e-5){root.rotation.y-=offerTurn;root.updateMatrixWorld(true);}
    const poseName = seated && actions.sit ? 'sit' : crouched && actions.crouch ? 'crouch' : walking && (actions.walk || actions.run) ? (actions.walk ? 'walk' : 'run') : 'idle';
    setAction(poseName, elsewhere||snap);
    if (gearMeshes.pack) gearMeshes.pack.visible = gearWanted.pack && !seated && sitE < 0.25;
    if (gearMeshes.cap) gearMeshes.cap.visible = gearWanted.cap;
    wardrobe?.workAtBlender(life?.id==='juice');
    footwear?.(inBed(life) ? 'sock' : gearWanted.shoes || exercise?.pose || wardrobe?.worn === 'sport' ? 'sneaker' : 'slipper');
    if (gearMeshes.hair) gearMeshes.hair.value = gearWanted.cap ? 1 : 0;
    playPose?.restore();
    clearGazePose();
    clearFallbackPose();
    gait?.restore();
    const dtStep = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    if(mixer&&snap)mixer.setTime(time);
    else if (mixer && dtStep > 0) mixer.update(dtStep);
    if(snap)gaitState.clock=time;
    else gaitState.clock += dtStep;
    // Climbing rate comes from the owner height the caller applied after the previous update.
    if (gaitState.lastRootY !== null && gaitState.lastDt > 0) {
      const rate = (rootYBefore - gaitState.lastRootY) / gaitState.lastDt;
      gaitState.climb += ((Math.abs(rate) < 160 ? Math.abs(rate) : 0) - gaitState.climb) * 0.35;
    }
    if (dtStep > 0) { gaitState.lastRootY = rootYBefore; gaitState.lastDt = dtStep * Math.max(1, playback || 1); }
    // Placed feet take the flights by themselves: the last of one must not start the climbing clip on the floor.
    // Nor must leaving a seat for another place: the change of height there is no climb.
    if (stairAt?.feet || elsewhere) placedAgo = 0; else placedAgo += dtStep * Math.max(1, playback || 1);
    if (placedAgo < 0.4) gaitState.climb = 0;
    travel.cut = snap || !wasVisible || displacement > 90;
    const walkingNow = poseName === 'walk' && activeAction === actions.walk;
    // Both dogs on one side of him: both leads go into the hand on that side and the other arm is free; one dog
    // each side, one lead in each hand. Only where the ropes are drawn from that hand too (createWorldLeashes
    // says where the dogs are), and not at the buckles, in a scene or in the rain.
    const bothLeads = Array.isArray(leashHeld) && leashHeld[0] > .9 && leashHeld[1] > .9;
    const inRain = Boolean(scene.userData?.umbrella);
    const together = bothLeads && !inRain && !play && !life && !exercise && !seated && !crouched ? scene.userData?.leashSide || 0 : 0;
    const ease1 = leadCarry.live ? 1 - Math.exp(-dtStep * 6) : 1;
    for (let i = 0; i < 2; i++) leadCarry.k[i] += ((together === (i ? 1 : -1) ? 1 : 0) - leadCarry.k[i]) * ease1;
    leadCarry.rain += ((bothLeads && inRain && !play ? 1 : 0) - leadCarry.rain) * ease1;
    leadCarry.live = true;
    const hands = Array.isArray(leashHeld) ? [leashHeld[0] * (1 - leadCarry.k[1]), leashHeld[1] * (1 - leadCarry.k[0])] : Number(leashHeld);
    if (scene.userData) scene.userData.leashCarry = leadCarry.k;
    // Outdoor steps (`stairAt.solve`) keep the level-ground gait, with each foot carried to its own tread.
    const treads = stairAt?.solve ? stairAt : null, flight = treads ? null : stairAt;
    const freeWalk = indoorWalk === true && !exercise && !(Array.isArray(leashHeld) ? leashHeld.some(Boolean) : leashHeld) && home && !automatic && !life && !play && !stairAt && playback === 1;
    // The extra outsole correction is for short indoor moves. Fade it out
    // over the next half metre so a longer walk retains its fitted stride.
    shortTravel=freeWalk&&walkingNow?shortTravel+displacement:0;
    const shortContact=freeWalk&&walkingNow?1-smoothStep(clampNumber((shortTravel-150)/50,0,1)):0;
    turnAge += dtStep;
    const turnFade = clampNumber((turnAge - 1) / .35, 0, 1);
    const turnExit = freeWalk ? 1 - turnFade * turnFade * (3 - 2 * turnFade) : 0;
    if (treads) treads.most = 300 * (dtStep || 1 / 60) * Math.max(1, playback || 1);
    const stairsTarget = walkingNow && !treads ? clampNumber((gaitState.climb - 18) / 14, 0, 1) : 0;
    const motionRate = expressive ? clampNumber(playback || 1, 1, 5) : 1;
    const smoothing = dtStep > 0 ? 1 - Math.exp(-dtStep * 6 * motionRate) : 0;
    gaitState.stairsW += (stairsTarget - gaitState.stairsW) * (snap?1:smoothing);
    // One full walk cycle spans two steps. Drive the clip from travelled
    // distance so speed changes and seeking keep the feet in phase. Stairs use a
    // longer cycle, so the cadence there is slower and each step lifts the knee.
    if(snap)gaitState.lastWalk=null,gaitState.stride=104;
    let cyclePhase = null;
    if (mixer && activeAction === actions.walk) {
      const duration = activeAction.getClip().duration;
      const measured = Number.isFinite(walkDistance);
      const rate = Math.max(1, playback || 1);
      // Free play and the core preview supply only world positions. A
      // centred avatar (walk3d) instead receives route metres as cm.
      const travelled = measured && gaitState.lastWalk !== null ?
        Math.abs(walkDistance - gaitState.lastWalk) : displacement;
      travel.onGround = !snap && expressive && displacement > .001 && displacement <= 26 && rate <= 5 &&
        Math.abs(travelled - displacement) < 1.5;
      if (travel.onGround) {
        const ux = dx / displacement, uz = dz / displacement;
        const a = gaitState.walkW < .01 ? 1 : 1 - Math.exp(-dtStep * 16 * motionRate);
        // Take shorter steps into a tight corner, before the shoe at
        // the outside of the bend would drag the support leg sideways.
        const bend = a === 1 ? 0 : smoothStep((Math.hypot(ux - travel.ux, uz - travel.uz) - .07) / .21);
        travel.turn += (bend - travel.turn) * a;
        travel.ux += (ux - travel.ux) * a;
        travel.uz += (uz - travel.uz) * a;
      } else travel.turn = 0;
      if (duration > 0 && (measured || (expressive && travelled > .001))) {
        if (!Number.isFinite(travelled) || travelled > 400 || (measured && gaitState.lastWalk === null)) {
          gaitState.cycle = measured ? ((walkDistance / gaitState.stride) % 1 + 1) % 1 : .5;
          gaitState.speed = 1;
        } else {
          const starting = expressive && gaitState.walkW < .01;
          if (starting) gaitState.cycle = gait?.firstPhase?.(gaitState.clock) ?? .5;
          if (dtStep > 0) {
            const speed = Math.min(travelled / dtStep / rate / 135, 1.6);
            const blend = expressive ? (starting ? 1 : 1 - Math.exp(-dtStep * 10 * motionRate)) : .2;
            gaitState.speed += (speed - gaitState.speed) * blend;
          }
          // Share changes in speed between stride length and cadence.
          // Integrate distance so changing pace never resets the leading leg.
          const naturalStride = expressive
            ? (Stride.walkingCycle?.(135 * gaitState.speed) ?? 104) * (1 - .36 * travel.turn)
            : 92;
          // Shorter free indoor steps leave room for a straight support leg.
          // Guided, scripted and outdoor walks keep their established cadence.
          const shortStride = Math.min(128, Math.max(24, 135 * gaitState.speed * .55));
          // When leaving a bend the planted foot still belongs to the slower
          // step. Shorten the cycle before accelerating past that foot, then
          // open the stride to 58 cm per step without changing bone lengths.
          const flatStride = floorWalk && !stairAt && !treads
            ? Math.min(naturalStride, clampNumber(135 * gaitState.speed * .84, 42, 116))
            : freeWalk && expressive
            ? Math.min(naturalStride, 128) + (Math.min(naturalStride, shortStride) - Math.min(naturalStride, 128)) * turnExit
            : naturalStride;
          // On the building's flights the cycle shortens with the pace, or an unhurried climb plays in slow motion.
          const climbStride = clampNumber(135 * gaitState.speed * 1.6, 90, 198);
          gaitState.stride = flatStride + (climbStride - flatStride) * gaitState.stairsW;
          // Read the drawn ground a little ahead: downhill he shortens his step, and on a flight takes one tread
          // a step (a cycle is two treads), each footfall on a tread's middle.
          let flight = null;
          if (treads && !treads.feet && travel.onGround) {
            const read = readGround(treads, root.position.x, root.position.z, travel.ux, travel.uz);
            gaitState.grade += (read.g - gaitState.grade) * (dtStep > 0 ? 1 - Math.exp(-dtStep * 4 * motionRate) : 1);
            flight = read.step;
            // Steps shorten on a slope either way: a long stride uphill is a lunge.
            if (!flight) gaitState.stride *= (1 - .16 * downhill(gaitState.grade)) * (1 - .35 * clampNumber((gaitState.grade - .08) / .3, 0, 1));
          } else if (!treads) gaitState.grade = 0;
          gaitState.flight = flight;
          // Match each footfall to ground travel through 5×. Cap only the
          // high-speed route previews so a step is still visible.
          const playbackGain = expressive ? motionRate / rate : 1;
          if (flight) {
            // Come into step with the treads within a stride, never going backwards.
            const span = 2 * flight.run, advance = displacement * playbackGain / span;
            const want = (root.position.x * travel.ux + root.position.z * travel.uz + STRIKE_AT * span - flight.mid) / span + .25;
            // Either foot may take any tread, so only the place within one step matters.
            const off = ((want - gaitState.cycle - advance) % .5 + .75) % .5 - .25;
            gaitState.stride = span;
            gaitState.cycle = (gaitState.cycle + advance + clampNumber(off, -.7 * advance, .7 * advance) + 1) % 1;
          } else gaitState.cycle = (gaitState.cycle + travelled * playbackGain / gaitState.stride) % 1;
        }
        activeAction.time = gaitState.cycle * duration; mixer.update(0);
        cyclePhase = gaitState.cycle;
      } else if (duration > 0) cyclePhase = ((activeAction.time / duration) % 1 + 1) % 1;
    }
    // On the flights the arms keep time with the footfalls.
    if (treads?.feet) cyclePhase = gaitState.cycle = treads.feet.phase;
    gaitState.lastWalk = Number.isFinite(walkDistance) ? walkDistance : null;
    const walkTarget = walkingNow ? 1 : 0;
    if(snap)launch.x=launch.v=0;
    gaitState.walkW += (walkTarget - gaitState.walkW) * (snap?1:smoothing);
    // Seated (and for the 0.7 s of standing up): hips on the cushion, shoes on the floor, planted feet carried over.
    // A fast weight transfer leads the first stride and reverses on braking.
    const drive = expressive ? Motion.stepSpring(launch,walkTarget-gaitState.walkW,dtStep,20,.78) : 0;
    const seatedAnimation = Boolean(seated && actions.sit);
    const sitting = Boolean(gait && sitE > 0.001 && (seatedAnimation || (!seated && !crouched)));
    gait?.footing?.(footing, sitE, ANKLE_Y, smoothDt);
    // Relaxed life: only while nothing else wants his body or hands.
    const turning = Math.abs(Math.atan2(Math.sin(root.rotation.y - lastFacing), Math.cos(root.rotation.y - lastFacing))) > .6 * dtStep;
    lastFacing = root.rotation.y;
    const moved = Math.hypot(root.position.x - stillX, root.position.z - stillZ) > .2;
    stillX = root.position.x; stillZ = root.position.z;
    const free = home && expressive && !walking && !turning && !moved && !crouched && !play && !life && !exercise &&
      !greet && !lookAt && !(Array.isArray(leashHeld) ? leashHeld[0] || leashHeld[1] : Number(leashHeld));
    const mode = !free ? null : seated ? (sitE > .99 ? 'sit' : null) :
      sitE < .001 && gaitState.walkW < .02 && gaitState.stairsW < .01 && exW <= 0 ? 'stand' : null;
    const heardNow = barks !== heard; heard = barks;
    let dogTurn = null, dogDown = 0, viewerTurn = null, viewerDown = 0;
    if (mode) {
      const heading = Number.isFinite(yaw) ? yaw : -root.rotation.y, sin = Math.sin(heading), cos = Math.cos(heading);
      const px = (Number.isFinite(x) ? x : root.position.x) + (Number.isFinite(cx) ? cx : 0);
      const py = (Number.isFinite(z) ? z : root.position.z) + (Number.isFinite(cy) ? cy : 0);
      let best = heardNow ? 420 : 200;
      // Finding the tree walks the whole scene, so while there is none look at most once a second.
      if (!xmas && gaitState.clock >= xmasLook) { xmas = scene.getObjectByName('christmas-tree') ?? null; xmasLook = gaitState.clock + 1; }
      sightsFrom(px, py, heading, Boolean(xmas?.visible), sights);
      for (let i = 0; i < (dogs?.length || 0); i++) {
        const dx = dogs[i].x - px, dy = dogs[i].y - py, d = Math.hypot(dx, dy);
        if (!(d < best)) continue;
        best = d;
        dogTurn = clampNumber(-Math.atan2(cos * dx + sin * dy, sin * dx - cos * dy), -.95, .95);
        dogDown = Math.min(.55, Math.atan2(125, Math.max(1, d)));
      }
      if (viewer) {
        const dx = viewer.x - root.position.x, dz = viewer.z - root.position.z;
        const turn = -Math.atan2(cos * dx + sin * dz, sin * dx - cos * dz);
        if (Math.abs(turn) < 1.1) { viewerTurn = turn; viewerDown = clampNumber(Math.atan2((seated ? 115 : 160) - viewer.y, Math.hypot(dx, dz)), -.2, .3); }
      }
    }
    ease = relax(dtStep, mode, dogTurn, dogDown, heardNow && dogTurn !== null, viewerTurn, viewerDown,
      life ? 1 - clampNumber(life.weight, 0, 1) : 1, sights);
    if(snap&&play)ease={...ease,k:0,attention:0,seatK:0,g:0,leanX:0,leanZ:0};
    const dogList = play?.look ? [play.look] : Array.isArray(dogs) ? dogs : [];
    const avatarPlanX = (Number.isFinite(x) ? x : root.position.x) + (Number.isFinite(cx) ? cx : 0);
    const avatarPlanY = (Number.isFinite(z) ? z : root.position.z) + (Number.isFinite(cy) ? cy : 0);
    life=focusReader(life,dogList,avatarPlanX,avatarPlanY,dtStep);
    life=focusTV(life,dogList,avatarPlanX,avatarPlanY,dtStep);
    life=pauseDesk(life,dogList,avatarPlanX,avatarPlanY);
    // Use the same script clock as the arms, including a break from typing.
    if (home && life?.seat && gait) seatedLife ??= createSeated(THREE, root);
    const sat = seatedLife?.plan(life, dogList, avatarPlanX, avatarPlanY,
      Number.isFinite(yaw) ? yaw : -root.rotation.y, still);
    if (sitting) gait.sit(sitE, seatY + 40, ANKLE_Y, gaitState.clock, Boolean(seated), ease, sat?.on ? sat : null,!life&&!sat?.on&&!play, !life||!(life.weight>0)||seatLife(life.id));
    if (gait && (!crouched || !actions.crouch) && !seated && (poseName === 'walk' || poseName === 'idle')) {
      const speedScale = gaitState.speed > 2.4 ? 0.55 : Math.max(0.6, Math.min(gaitState.speed, 1.35));
      // Pouring the dogs' food was fitted to the softer stance: the fingers clip the grips from any higher.
gait.story(dtStep * Math.max(1, playback || 1), snap || !wasVisible || displacement > 90);
      if(snap)figureBlend=life||play?0:1;
      else figureBlend=clampNumber(figureBlend+((life||play)?-1:1)*dtStep/0.8,0,1);
      gait.apply({ stairBackwards, freeWalk, keepPlants:stepFacing, calm:snap?1:smoothStep(strideGate), armWalk: indoorWalk === true && home && !automatic && playback === 1 && !stairAt && !life && !play && !exercise && !(Array.isArray(leashHeld) ? leashHeld.some(Boolean) : leashHeld), turnExit, figureIdle:figureBlend, carried: leadCarry.k, shade: leadCarry.rain, serveLow: serveLow(life)*(life?.weight??1), mayStand: life?.id !== 'feed', scene: Boolean(life), drive, seatedWeight: sitE, phase: cyclePhase ?? gaitState.cycle, walk: gaitState.walkW, idle: 1 - gaitState.walkW, stairs: gaitState.stairsW,
        hold: hands, speed: speedScale, clock: gaitState.clock,
        cycle: gaitState.stride, moving: walkingNow, travel, tread: treads, slope: !treads ? null : treads.feet ? { g: treads.feet.climb < 0 ? -.1 : 0, step: null } : { g: gaitState.grade, step: gaitState.flight }, ease: dailyStance(life?.id, life?.weight ?? 0, walkingNow, life?.t ?? 0) ?? ease, dt: dtStep || 1 / 60, floor: gaitState.stairsW < 0.01 ? ANKLE_Y : undefined });
    }
    // Bodyweight exercise: the pose comes from avatar_exercise.js; legs, trunk and head here, the arms right after.
    const exPose = exercise?.pose && !seated ? exercise.pose : null;
    if (exPose) {
      copyPose(exLast, exPose);
      if (lower) balanceSquat(exLast);
    }
    exW = clampNumber(exW + (exPose ? 1 : -1) * dtStep / EXERCISE_FADE, 0, 1);
    // Return support to the gait solver before the first travelling step.
    // A raw pose caller without a coached exit still gets the normal fade.
    const exiting = exPose && Number.isFinite(exercise.exitRemaining);
    if (exiting) {
      exW = Math.min(exW, Math.max(0, exercise.exitRemaining / EXERCISE_FADE));
    }
    const exK = smoothStep(exW);
    if (gait && exK > 0.001) {
      gait.exercise(exLast, exK, exiting);
      if (playPose?.arms) {
        gait.place(0, 0, 0, exTarget);
        exY.set(0, 0, 0).sub(exTarget);   // placeholder, replaced below
        gait.place(0, 1, 0, exX); exY.copy(exX).sub(exTarget); exY.y = 0; exY.normalize();   // world forward
        exX.crossVectors(exY, exZ).normalize();
        exHandM.makeBasis(exX, exY, exZ); exHandQ.setFromRotationMatrix(exHandM);
        for (let i = 0; i < 2; i++) {
          const h = exLast.hands[i];
          gait.place(h.s, h.f, h.u + (gait.climbs?.[i] || 0), exTarget);
          const tap=Math.max(0,(i ? 1 : -1)*exLast.kneeTap);
          let hand=tap ? tapQ.multiplyQuaternions(exHandQ,tapOffset[i]) : h.floor>0 ? exHandQ : null;
          let palmWeight=tap||h.floor, turn=h.turn||0;
          // Avatar (to his left, forward, up) as a world direction.
          gait.place(0, 0, 0, exBend); gait.place(1, 0, 0, exSide).sub(exBend);
          const world=(v,s,f,u)=>v.copy(exSide).multiplyScalar(s).addScaledVector(exY,f).addScaledVector(exZ,u);
          if (turn) { world(exD,h.ds,h.df,h.du); world(exN,h.ns,h.nf,h.nu); }
          if (h.thigh) {
            // Resting on the thigh above the knee: palm down on the cloth, fingers turned inward over it.
            gait.thighTop(i, exThigh, 5.8+(h.thighLift||0), .64); exTarget.lerp(exThigh, h.thigh);
            gait.thighTop(i, exD, 5.8+(h.thighLift||0), 1).sub(exThigh).normalize().addScaledVector(exSide, (i ? .85 : -.85)*(h.thighSide || (h.thighLift ? -1 : 1))).addScaledVector(exZ,-.25);
            world(exN,0,0,-1); turn=Math.max(turn,h.thigh);
          }
          if (turn && exD.lengthSq()>1e-6) {
            // Palm space: +Y runs to the fingertips, -Z is the palm face.
            exD.normalize(); exN.addScaledVector(exD,-exN.dot(exD));
            if (exN.lengthSq()>1e-6) {
              exN.normalize().negate();
              exHandM.makeBasis(exTmpX.crossVectors(exD,exN), exD, exN);
              hand=handQ.setFromRotationMatrix(exHandM); palmWeight=turn;
            }
          }
          const bend=h.ew ? world(exBend,h.es,h.ef,h.eu) : null;
          playPose.arms.reachTo(exTarget, i ? 'R' : 'L', { shoulderFollow: false, weight: exK, hand, palmWeight, bend, bendWeight: h.ew,
            brace: h.floor, wind: exLast.wind > 0, run: exLast.run, overhead: exLast.overhead, armArc: exLast.armArc, cross: exLast.cross });
          if (h.fist) playPose.arms.grip(i ? 'R' : 'L', h.fist*exK, 4.3);
        }
        if (exLast.armArc) playPose.arms.cupElbow?.(exLast.armArc, exK);
        if (exLast.cross) playPose.arms.supportSleeve?.(exLast.cross, exK);
      }
    }
    // The home GLB has no squat clip. Ease the fallback on top of
    // the same planted idle stance on both sides of the transition.
    // A photo gesture supplies its own eased descent and rise. Preserve that
    // weight when the game stops so the pelvis rises with the hands.
    // Petting and the leashes keep the timed crouch their hands were fitted to.
    const gestureCrouch=play?.photo&&Number.isFinite(play.bend);
    crouchT = seated ? 0 : gestureCrouch ? clampNumber(play.bend,0,1) :
      clampNumber(crouchT + (crouched && !actions.crouch ? 1 : -1) * smoothDt / .45, 0, 1);
    if ((crouchT > 0 || seated) && !seatedAnimation) {
      applyFallbackPose({ seated: Boolean(seated), crouched: crouchT > 0, weight: seated ? 1 : smoothStep(crouchT) });
    }
    const {neck,head}=focusBones??={neck:findBone([/^neck$/i, /neck/i]),head:findBone([/^head$/i, /head/i])};
    const focusBone = head ?? neck;
    let targetYaw = 0;
    let targetPitch = 0;
    let closestDog = null;
    let closestDistance = Infinity;
    for (const dog of dogList) {
      if (!Number.isFinite(dog?.x) || !Number.isFinite(dog?.y)) continue;
      const dx = dog.x - avatarPlanX;
      const dy = dog.y - avatarPlanY;
      const distance = Math.hypot(dx, dy);
      if (distance < closestDistance) { closestDistance = distance; closestDog = { dx, dy }; }
    }
    const watchingToy=lookAt?.playing===true;
    if (!watchingToy && closestDog && closestDistance < 200 && focusBone) {
      // root yaw is -yaw; transform plan/world XZ into the avatar's local frame.
      const heading = Number.isFinite(yaw) ? yaw : -root.rotation.y;
      const localX = Math.cos(heading) * closestDog.dx + Math.sin(heading) * closestDog.dy;
      const localForward = Math.sin(heading) * closestDog.dx - Math.cos(heading) * closestDog.dy;
      const proximity = Math.max(0, Math.min(1, (200 - closestDistance) / 80));
      targetYaw = Math.max(-0.75, Math.min(0.75, -Math.atan2(localX, localForward))) * proximity;
      const downAngle = Math.atan2(125, Math.max(1, closestDistance));
      targetPitch = Math.min(0.62, downAngle) * proximity;
      // Look ahead between occasional, brief checks on a dog. Otherwise a
      // companion beside the owner pins his neck down for the whole walk.
      if (expressive && !play) {
        const glance = Math.max(0, Math.sin(gaitState.clock * 1.36)) ** 6;
        const attention = 1 - gaitState.walkW * (.89 - .55 * glance);
        targetPitch *= attention;
        targetYaw *= attention;
      }
    }
    // During a throw follow the ball even if the other dog is closer.
    // The rig's pitch is positive downward. Height is measured from the floor.
    if (watchingToy || !closestDog || closestDistance >= 200) {
      if (lookAt && Number.isFinite(lookAt.x) && Number.isFinite(lookAt.z) && focusBone) {
        const heading = Number.isFinite(yaw) ? yaw : -root.rotation.y;
        const dx = lookAt.x - avatarPlanX, dy = lookAt.z - avatarPlanY;
        const a = Motion.lookAngles(Math.sin(heading) * dx - Math.cos(heading) * dy, -(Math.cos(heading) * dx + Math.sin(heading) * dy),
          Number.isFinite(lookAt.y) ? 160 - lookAt.y : 0, 0.75, watchingToy ? .55 : .35);
        targetYaw += a.yaw; targetPitch += a.pitch;
      }
    }
    // Bent over a dog (petting, taking the ball): the trunk already tips the head down to it, so the dog gaze only adds a nod.
    const bendK = play && Number.isFinite(play.bend) ? clampNumber(play.bend, 0, 1) : 0;
    if (bendK > 0 && play?.phase !== 'give') targetPitch += (0.12 - targetPitch) * bendK;
    if(play?.carrying && focusBone && Number.isFinite(play.look?.height)){
      // Look at the held dog's real height.
      focusBone.getWorldPosition(offerHead);
      const dx=play.look.x-avatarPlanX, dz=play.look.y-avatarPlanY;
      const heading=Number.isFinite(yaw)?yaw:-root.rotation.y;
      const side=Math.cos(heading)*dx+Math.sin(heading)*dz;
      const ahead=Math.sin(heading)*dx-Math.cos(heading)*dz;
      const pitch=clampNumber(Math.atan2(offerHead.y-play.look.height,Math.max(12,Math.hypot(side,ahead)))-.32*bendK,-.15,.8);
      const turn=clampNumber(-Math.atan2(side,ahead)*.2,-.15,.15);
      const k=clampNumber(play.gazeWeight||0,0,1);
      targetPitch+=(pitch-targetPitch)*k;
      targetYaw+=(turn-targetYaw)*k;
    }
    // During a hand-off follow the muzzle as the hips descend.
    if (bendK > 0 && play?.phase === 'give' && play.target && focusBone) {
      root.worldToLocal(offerTarget.copy(play.target));
      root.worldToLocal(focusBone.getWorldPosition(offerHead));
      offerTarget.sub(offerHead);
      const yaw = clampNumber(-Math.atan2(offerTarget.x, -offerTarget.z), -.75, .75);
      const pitch = clampNumber(Math.atan2(-offerTarget.y, Math.hypot(offerTarget.x, offerTarget.z)) - .06, 0, .95);
      targetYaw += (yaw - targetYaw) * bendK;
      targetPitch += (pitch - targetPitch) * bendK;
    }
    if(greet)targetPitch+=Math.max(0,Math.sin(time*7))*.22;
    // Waiting (e.g. at a crossing): now and then glance up the road and back.
    if (!watchingToy && !walking && !crouched && !seated && !play?.carrying) {
      const c = gaitState.clock;
      targetYaw += 0.42 * Math.sin(c * 0.37) * Math.max(0, Math.sin(c * 0.13 + 1.1)) * (1 - gaitState.walkW);
    }
    // At ease he chooses where to look, instead of holding on to the nearest dog.
    const own = ease.attention;
    if (own) {
      targetYaw += (ease.headYaw - targetYaw) * own;
      targetPitch += (ease.headPitch - targetPitch) * own;
    }
    // The head finds the destination before the planted pelvis catches up.
    // Hold the glance through the pivot, then release it near the heading.
    if (plantedTurn) {
      const turnGaze = smoothStep(clampNumber((Math.abs(lookAhead)-.08)/.45,0,1));
      targetYaw += (Math.sign(lookAhead)*.55-targetYaw)*turnGaze + lookAhead*(1-turnGaze);
    } else targetYaw+=lookAhead;
    // On a walk he looks about now and then: a couple of seconds at the dogs or along the street.
    if (expressive && walking && !life && !play && !lookAt && !own) {
      const turn = gaitState.clock / 9.3, n = Math.floor(turn), into = (turn - n) * 9.3;
      const look = smoothStep(clampNumber(into / .6, 0, 1)) * smoothStep(clampNumber((3 - into) / .6, 0, 1)) * gaitState.walkW;
      const to = [[.45, .3], [-.3, 0], [-.4, .3], [.35, -.04]][(n % 4 + 4) % 4];
      targetYaw += (to[0] - targetYaw) * look;
      targetPitch += (to[1] - targetPitch) * look;
    }
    const gazeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
    // A living head is never perfectly still: slow drift while idle, a counter-nod against the walking bob.
    const idleW = 1 - gaitState.walkW;
    targetYaw += 0.03 * Motion.drift(gaitState.clock, 1) * idleW;
    targetPitch += 0.02 * Motion.drift(gaitState.clock, 2) * idleW;
    const walkCycle = cyclePhase ?? gaitState.cycle;
    targetPitch += -0.028 * Math.sin(TAU * 2 * walkCycle + 0.6) * gaitState.walkW;
    // Head leads, neck follows a beat later, the torso joins only for big turns.
    if(life){
      targetYaw *= 1-life.weight;
      const pitch=({drink:.1,phone:0,music:.04,stretch:-.26,tv:0,sleep:.55,desk:.16,bowls:1.05,brew:1,juice:1,wash:.9})[life.id]??.38;
      targetPitch+=(pitch-targetPitch)*life.weight;
    }
    // Let the dogs catch a small glance, not pull the head and supporting
    // shoulder round. The exercise envelope also eases attention back out.
    if (exK > 0) {
      const support = Math.max(exLast.hands[0].floor, exLast.hands[1].floor);
      const glance = 1 - exK * (.94 + .06 * support);
      targetYaw *= glance;
      targetPitch *= glance;
    }
    if(snap&&play){targetYaw=0;targetPitch=0;}
    // Eyes lead the head; a dog or the viewer he looks at gets a wider smile.
    const expression=portrait?.(dtStep, !!play, exK, sat?.eyeYaw ?? (own > .5 ? ease.eyeYaw : closestDistance < 200 ? targetYaw : null),
      idleW, expressive ? lookAhead : 0, life, posed ? 0 : own ? Math.min(closestDistance, 155-90*ease.cheer*own) : closestDistance, exPose, undefined, play?.carrying ? play.gazeWeight : 0)?.context;
    if(expression && expressive && !(snap&&play)){targetYaw+=expression.turn; targetPitch+=expression.nod;}
    // Append cloth ranges after portrait has refreshed its eye ranges.
    secondary?.(dtStep,lookAhead,drive,Math.sin(TAU*gaitState.cycle)*gaitState.walkW);
    if(snap)snap(gaze,targetYaw,targetPitch);
    else Motion.stepGaze(gaze,targetYaw,targetPitch,gazeDt);
    gazeYaw = gaze.head.x + gaze.neck.x; gazePitch = gaze.headP.x + gaze.neckP.x;
    // Sitting down / standing up: the trunk goes forward over the feet, most at half way, then comes upright.
    turnedSeatT += gazeDt;
    const seatLean = atTable ? Math.sin(Math.PI * clampNumber(turnedSeatT, 0, 1)) * 0.2 : Math.sin(Math.PI * sitT) * (0.74 - (life && !life.seat ? .24 * (life.weight ?? 1) : 0));   // 42 deg; people rise with 40 to 54 (CMU 13_01, 14_31). Less once a standing scene has his hands.
    if (focusBone) {
      const changes = [];
      const addGaze = (bone, yawPart, pitchPart) => {
        if (!bone) return;
        changes.push([bone.rotation, 'y', bone.rotation.y], [bone.rotation, 'x', bone.rotation.x]);
        bone.rotation.y += yawPart;
        bone.rotation.x += pitchPart;
      };
      if (neck && head && neck !== head) {
        // Keep the cervical column stacked. Counter-rotate at its base so
        // a downward glance pivots near the ears, not down at the clavicle.
        const upright = balanced && !crouched && !play ? (1-sitE)*(1-gaitState.stairsW) : 0;
        if(snap)standing=upright;
        else standing += (upright-standing)*(1-Math.exp(-9*gazeDt));
        const down = Math.max(0,gazePitch);
        // The exercise blend already eases. Applying the idle spring to
        // that blend again makes the chin bob up after the feet settle.
        const carry = standing * (1 - exK);
        const base = carry*(.085+gaze.neckP.x-.04*down);
        const level = carry*(.105-.07*gaitState.walkW-.40*down);
        // The photo retains its bend during the rise.
        if (lower) loweredPose(support,sitE,smoothStep(crouchT),
          play?.phase==='pet'||play?.photo ? bendK : 0,gazePitch,gaze.neckP.x);
        addGaze(neck, gaze.neck.x, gaze.neckP.x-base-support.neck+(sat?.spine[2]??0));
        addGaze(head, gaze.head.x, gaze.headP.x+base+level+support.neck+support.nod);
      } else addGaze(focusBone, gazeYaw, gazePitch);
      changes.push([focusBone.rotation, 'z', focusBone.rotation.z]);
      focusBone.rotation.z += (.033 + .018*Math.sin(gaitState.clock*.93))*idleW*(1-exK);
      if (bones.torso) addGaze(bones.torso, gaze.torso.x+(sat?.twist??0), (sat?.spine[1]??0)+seatLean * 0.6+support.chest+ease.leanX*ease.seatK*.6+(sat?.leanX??0)*.4);
      if (bones.abdomen) {
        addGaze(bones.abdomen, 0, (sat?.spine[0]??0)+seatLean * 0.4+support.hips+ease.leanX*ease.seatK*.4+(sat?.leanX??0)*.6);
        if (ease.seatK || sat?.leanZ) {
          changes.push([bones.abdomen.rotation, 'z', bones.abdomen.rotation.z]);
          bones.abdomen.rotation.z += ease.leanZ*ease.seatK+(sat?.leanZ??0);
        }
      }
      clearGazePose = () => {
        changes.forEach(([rotation, axis, value]) => { rotation[axis] = value; });
        clearGazePose = () => {};
      };
    }
    if(!seated)legacySeat=false;
    else if(!wasSeated)legacySeat=!!(life||sat||play);
    if(life||sat||play)legacySeat=true;
    wasSeated=!!seated;
    let playNow = play;
    if (!play && playPose && gait && sitE > 0.02 && !crouched && exK < 0.001) {
      // Hands rest on the thighs while seated; they let go early when he stands up.
      // Brace on thighs or arm rests before landing and hold through push-off.
      const k = sitE;
      // A chair with arm rests (seatArms = { half, top } in cm): the hands move from the thighs onto the rests, elbows down.
      if (seatArms && Number.isFinite(seatArms.half) && Number.isFinite(seatArms.top)) { armRest.half = seatArms.half; armRest.top = seatArms.top; }
      armsT += ((seated && seatArms && Number.isFinite(seatArms.half) && Number.isFinite(seatArms.top) ? 1 : 0) - armsT) * (1 - Math.exp(-smoothDt * 6));
      for (let i = 0; i < 2; i++) {
        const reach = seatPlay.reaches[i];
        // Towards the knees, so the arms hang nearly straight and the elbows stay by his sides.

        // Activity poses retain the original seated support beneath their own reaches.
        reach.legacySeat=legacySeat && (seated || !!life || !!sat?.on);
        reach.surfaceEligible=!life&&!sat?.on&&!play;
        reach.armRest=armsT;
        reach.neutral=Math.abs(seatMemo)<20&&!life&&!sat?.on&&!play;
        gait.thighTop(i, reach.target, reach.legacySeat ? 6.8 : 9.5, reach.legacySeat ? SEAT_HAND : .95);
        reach.weight = k; reach.wrist = .5;
        if(expressive)reach.target.y += 2.5*Math.sin(Math.PI*k);
        if (armsT > 0.01) {
          root.worldToLocal(seatTmp.copy(reach.target));
          seatTmp.set((seatTmp.x < 0 ? -1 : 1) * armRest.half, 0, seatTmp.z - 4);
          root.localToWorld(seatTmp); seatTmp.y = armRest.top + 0.4;
          reach.target.lerp(seatTmp, smoothStep(armsT));
        }
      }
      playNow = seatPlay;
    }
    // Before anything that needs the hands, so that it takes them over from here.
    if (ease.g > 0 && ease.k > 0 && ease.gesture !== 'window' && playPose?.arms) gesture(ease.gesture, ease.g * ease.k);
    if(playPose?.arms){playPose.arms.onFeet=!seated;playPose.arms.carryBlend=1-sitE;}
    const risingChair=!seated && Math.abs(seatMemo)>0.001 && !life && !sat?.on && !play;
    const chairSupport = playNow===seatPlay && (risingChair || (!life && !sat?.on && !play && (Math.abs(seatMemo)>0.001 || !!seatArms || legacySeat || Math.abs(seatMemo)<0.001)));
    playPose?.apply(playNow,chairSupport?(risingChair?'rising':'chair'):'activity',!life&&!sat?.on&&!play&&playNow===seatPlay);
    // Use the same support blend as the torso. The last 0.3 seconds
    // used to uncurl the fingers fully, then snap to the idle grip one
    // frame after exercise vanished. There is only one grip per free hand.
    const armWalk=indoorWalk === true && home && playback === 1 && !stairAt && !automatic && !exercise && !(Array.isArray(leashHeld) ? leashHeld.some(Boolean) : leashHeld);
    const stroll=expressive && !crouched && !life ? (1-exK)*(1-sitE) : 0;
    const freePose=home && expressive && !leashes && !automatic && !stepFacing && !stairAt && playback===1 && !life && !play && !exercise && !crouched && !seated && !greet &&
      !(Array.isArray(leashHeld)?leashHeld.some(Boolean):leashHeld);
    if(freePose!==freePoseWas){freePoseHold=freePoseWas?.7:0;freePoseWas=freePose;}
    freePoseBlend=freePose?Math.min(1,freePoseBlend+smoothDt*2):0;
    // A hand on its way to a lever or a strap must get there: no easing out of the free pose then.
    if(leashes||life||seated||greet||(play && (play.weight>=.08||play.weight===undefined&&play.reaches?.length)))freePoseHold=0;
    if(exercise){freePoseHold=Math.min(freePoseHold,.15);if(!freePoseHold)armSettling=false;}
    const relaxed=stroll*(.14*gaitState.walkW + (balanced ? (.09+.07*ease.k)*standing*(1-gaitState.walkW) : 0));
    // A change of programme can mix a knee tap straight into a jog.
    // Follow the continuous contact weight right up to the last frame.
    const armDrive=gait && exK>.001 ? exLast.run*exK : 0;
    const tapContact=armDrive ? armDrive*Math.abs(exLast.kneeTap) : 0;
    const running=armDrive-tapContact;
    if (playPose?.arms && (leashHeld || relaxed>.001 || armDrive) && !play) {
      // Opposite hands follow the visible swing, not a second metronome.
      // On a pause both fingers and thumbs stay at the current phase.
      const swing=stroll*gaitState.walkW*Math.sin(TAU*walkCycle-.28);
      const pump=running ? clampNumber((exLast.hands[0].u-exLast.hands[1].u)/21,-1,1) : 0;
      for (const [i, side] of ['L', 'R'].entries()) {
        const held=clampNumber(Number(Array.isArray(hands) ? hands[i] : hands)||0,0,1);
        const sideSwing=i ? swing : -swing;
        const leading=i ? -pump : pump;
        const loose=relaxed+.029*sideSwing+running*(.516+.032*leading)+tapContact*(.34*2.5/LEASH_FIST);
        const roll=(.056*sideSwing+running*(-.269+.056*leading))*(1-held);
        const rest = stroll * (1-held) * (1-running);
        if (held || loose || rest) playPose.arms.grip(side, loose+(1-loose)*held, LEASH_FIST, roll,
          running*(.93+.065*leading)*(1-held) + .88*held, rest, .025*Math.sin(gaitState.clock*.93+i*.7) + .09*sideSwing, .324);
        if (freePose && !held && !running) playPose.arms.freeHand(side,stroll*smoothStep(freePoseBlend),sideSwing,smoothDt,armWalk?gaitState.walkW:0,freePoseBlend);
      }
    }
    // Free arms take the measured walking swing: every level walk, indoors and
    // out. Anything held, led or carried, a scene, a game or a flight keeps the
    // hands it had. A game takes them at once; after a job the swing comes in
    // a moment late, so a hand on its way down from the stove is not hurried.
    const swingOpen=home && expressive && !play && !life && !exercise && !crouched && !seated && !greet && !flight && !stairAt?.feet;
    strideGate=snap ? Number(swingOpen) : play ? -.4 : clampNumber(strideGate+(swingOpen?1.5:-5)*smoothDt,-.4,1);
    if (playPose?.arms && gait && strideGate>0 && gaitState.walkW>.001) {
      const pace=smoothStep(135*gaitState.speed/80);
      const open=smoothStep(strideGate)*smoothStep(gaitState.walkW)*(1-gaitState.stairsW)*(1-exK)*(1-sitE);
      for (let i=0;i<2;i++) {
        const held=clampNumber(Number(Array.isArray(hands) ? hands[i] : hands)||0,0,1);
        playPose.arms.stride(i?'R':'L',open*(1-held),cyclePhase ?? gaitState.cycle,pace);
        playPose.arms.tuck(i?'R':'L',open*held);
      }
    }
    // Ground the animated feet after each moving or lowered pose.
    if (normalized) {
      if((life||sat||play||stepFacing)&&play?.phase!=='give')root.updateMatrixWorld(true);
      const left=footBone('left'),right=footBone('right');
      if (left&&right) {
        const down=gait.kneeling??-1;
        const height=[left.getWorldPosition(positions.left).y-(gait.heelLift?.[0]??0)-(gait.footRise?.[0]??0),
          right.getWorldPosition(positions.right).y-(gait.heelLift?.[1]??0)-(gait.footRise?.[1]??0)];
        // Kneeling, only the front foot counts: the rear ankle is held in world space and does not follow
        // the figure, so correcting by it would lower him for good, a little more at every step.
        // His own turning step is not a rise either, except in the park, where the short dip brings his hand to the ball.
        const lowestFoot=down<0?Math.min(height[0],height[1]):height[1-down]-(play?.underhand?0:gait.turnLift(1-down));
        // Keep the ankle joint 4.72 cm above the floor so the added sneaker
        // shells, whose soles sit below the ankle, make ground contact.
        // Seated with both shoes in the air (one step cut short by the next): nothing to stand on, leave his height.
        if(!(sat?.on&&Math.min(...sat.footLift)>.05)) {
          const soles=stepFacing?soleHeight([left,right]):null;
          normalized.position.y += ANKLE_Y - lowestFoot;
          if(soles) normalized.position.y += -Math.min(...soles) - (ANKLE_Y - lowestFoot);
          // The seat handover and the exercises need their grounding offset
          // returned before the next solve: an exercise pulls the feet back to
          // its own floor, so a kept offset sinks him a little every frame.
          // Other actions retain their original grounding.
          if(playPose?.stooping||(!life||!(life.weight>0)||seatLife(life.id))&&(seatFlag||sitT>0||turnHandover>0||exK>.001||ballFeetReady||ballGame(play)))groundOffset=soles?-Math.min(...soles):ANKLE_Y-lowestFoot;
        }
        if(walkingNow && freeWalk && !treads && gaitState.stairsW < .01) {
          // Match the rounded outsole, without moving the pelvis with it.
          for(const [foot,point] of [[left,positions.left],[right,positions.right]]){
            foot.getWorldPosition(point); point.y-=.4*figureBlend*(turnAge < 1.5 && figureBlend === 1 ? smoothStep(clampNumber((gaitState.walkW-.5)*2,0,1)) : 1);
            foot.position.copy(foot.parent.worldToLocal(point));
          }
        }
        // The rounded shoe extends below the ankle on a short indoor step.
        // Lift only the affected foot; moving the pelvis would introduce head bob.
        if(shortContact&&!treads){
          const heights=soleHeight([left,right]);
          if(heights)for(const [i,foot] of [left,right].entries())if(heights[i]<0){
            const p=foot.getWorldPosition(positions[i?'right':'left']);
            p.y-=heights[i]*shortContact;
            foot.position.copy(foot.parent.worldToLocal(p));
          }
        }
      }
    }
    if((flight||stairFeet.left.live||stairFeet.right.live)&&walkingNow&&normalized){
      // Apply in the ankle parent frame (the source GLB uses metres).
      // Restore before the next mixer pass so a correction cannot accumulate.
      // A foot that comes down stays on the tread it landed on until the clip lifts it; what moves it off the clip is
      // eased, so a tread edge passing under it is a quick step down or up and never a jump.
      root.updateMatrixWorld(true);
      const story=dtStep*Math.max(1,playback||1),base=flight?.y??stairBase,most=STAIR_FOOT_RATE*story,want=stairWant;
      stairBase=base;
      for(const side of sides){
        const foot=footBone(side);if(!foot)continue;
        const p=foot.getWorldPosition(positions[side]),state=stairFeet[side];
        const top=flight?.(p.x,p.z)??null,lift=Math.max(0,p.y-4.72);
        want.set(0,0,0);
        if(top!=null&&lift<STAIR_PLANTED){
          state.hold??={x:p.x,z:p.z,y:base+top};
          // Never further from the clip than the leg can follow.
          const dx=state.hold.x-p.x,dz=state.hold.z-p.z,d=Math.hypot(dx,dz),f=d>STAIR_REACH?STAIR_REACH/d:1;
          want.set(dx*f,state.hold.y-base+4.72-p.y,dz*f);
        }else{
          state.hold=null;
          if(top!=null)want.y=top+4.72+Math.max(0,lift-2)-p.y;
        }
        // A seek or a jump of the whole figure starts again from the clip.
        const live=state.live&&dtStep>0&&displacement<=90;
        if(!live)state.offset.copy(want);
        else{want.sub(state.offset);if(want.length()>most)want.setLength(most);state.offset.add(want);}
        corrected[side]=foot;ankleRest[side].copy(foot.position);
        p.add(state.offset);
        // Nor does the foot as drawn jump when the clip itself does (the hairpin on a landing).
        p.y+=base;
        if(live){want.copy(p).sub(state.last);const far=STAIR_STEP_RATE*story;if(want.length()>far)p.copy(state.last).add(want.setLength(far));}
        state.last.copy(p);p.y-=base;
        // Off the flights the correction runs out and the clip has the foot again.
        state.live=!!flight||state.offset.length()>.5;
        foot.position.copy(foot.parent.worldToLocal(p));
      }
      root.updateMatrixWorld(true);
    }else for(const side of sides){stairFeet[side].live=false;stairFeet[side].hold=null;}
    if(life && playPose?.arms)lifePose ??= lifeRig(THREE,root,playPose.arms,normalized);
    lifePose?.(life,x,z,yaw,sat,cx,cy);
    blendHands?.(playPose?.arms,life,play,leashHeld);
    if(home && life && playPose?.arms){
      alive??=createAlive(THREE,root,playPose.arms,gait.parts);
      let dogYaw=null;
      if(closestDog && closestDistance<200){
        const heading=Number.isFinite(yaw) ? yaw : -root.rotation.y;
        dogYaw=-Math.atan2(Math.cos(heading)*closestDog.dx+Math.sin(heading)*closestDog.dy,
          Math.sin(heading)*closestDog.dx-Math.cos(heading)*closestDog.dy);
      }
      alive?.(dtStep,life,dogYaw);
    }
    if (sat?.look > 0 && playPose?.arms) seatedLife.aim(playPose.arms, neck, head, life);
    // Level the head after the torso and neck have turned into the squeeze.
    const squeeze=squeezeTurn(play);
    if(squeeze>0 && head && playPose?.arms){
      head.getWorldQuaternion(headLevelQ);
      offerTarget.set(1,0,0).applyQuaternion(headLevelQ);
      offerHead.set(0,1,0).applyQuaternion(headLevelQ);
      const roll=Math.atan2(offerTarget.y,offerHead.y);
      const correction=clampNumber(roll,-Math.PI/30,Math.PI/30)-roll;
      offerHead.set(0,0,1).applyQuaternion(headLevelQ);
      headLevelQ.setFromAxisAngle(offerHead,correction*squeeze);
      playPose.arms.turn(head,headLevelQ);
    }
    // Keep fitted prop contacts exact. Bound the free-hand motion.
    const limitDigits = (!life && !play) || !!play || life?.id === 'phone';
    playPose?.arms.settleFingers(dtStep, travel.cut, limitDigits);
    lifePose?.fitThumb();
    sculptedHands?.update(life,dtStep,travel.cut,root.userData.juiceThumb);
    steady(wasVisible&&!snap, smoothDt);
    root.userData.juicePost?.(life);
    // Releasing can cross an IK pole: limit the turn per frame.
    if(gait?.parts){
      const parts=gait.parts;
      if(!giveJoints.length)for(const key of ['armL','foreL','palmL','armR','foreR','palmR']){
        const bone=parts[key]; if(bone)giveJoints.push({bone,last:bone.quaternion.clone()});
      }
      const givingNow=play?.phase==='give';
      if(givingNow)giveRelease=true;
      let settled=true;
      for(const {bone,last} of giveJoints){
        const angle=last.angleTo(bone.quaternion);
        const max=24*Math.PI/180*Math.max(0,dtStep)*60;
        if(wasVisible && giveRelease && angle>max && max>0){
          bone.quaternion.copy(last.clone().slerp(bone.quaternion,max/angle));
          settled=false;
        }
        last.copy(bone.quaternion);
      }
      if(!givingNow&&settled)giveRelease=false;
      if(giveRelease)root.updateMatrixWorld(true);
    }
    petMotion?.update(play,playPose?.arms,smoothDt);
    // Preserve the last free-arm pose in joint space while the seated
    // targets take over. World-space rotations would also cancel the
    // changing torso orientation during the descent.
    const carrySeatArms = home && expressive && !life && !play && !sat?.on &&
      !crouched && !walking && !exercise && !greet && playPose?.arms;
    if (carrySeatArms) {
      const joints = ['L','R'].flatMap(side => {
        const limb = playPose.arms.sides[side];
        return [limb.arm, limb.fore, limb.palm];
      });
      if (seated && !seatArmWas) seatArmFade = seatArmSaved ? 0 : 1;
      if (seated && seatArmFade < 1) {
        const k = smoothStep(seatArmFade);
        joints.forEach((bone, i) => bone.quaternion.slerp(seatArmCarry[i], 1-k));
        seatArmFade = Math.min(1, seatArmFade + smoothDt / .24);
      }
      if (!seated) {
        seatArmFade = 1;
        joints.forEach((bone, i) => seatArmCarry[i].copy(bone.quaternion));
        seatArmSaved = true;
      }
      seatArmWas = !!seated;
    } else {
      seatArmWas = false;
      seatArmFade = 1;
      seatArmSaved = false;
    }
    neckEase ??= Pivot.createNeckEase?.(THREE, head, bones.torso);
    neckEase?.apply(smoothDt, snap || !wasVisible || displacement > 90, Math.max(1, playback || 1));
    leashRig?.update({ enabled:leashes, dogs, leashDogs, cx, cy, rooms:M.rooms || [], walls:M.walls || [] });
    // On level navigation, ground the rendered outsole before locking its
    // contact point. Leave stairs, leashes and scene poses to their own solvers.
    const floorSupport=floorWalk&&!stairAt&&!exercise&&!play&&!seated&&!crouched&&!leashes&&!(life?.weight>0);
    const ballStep=!walking&&!seated&&(ballGame(play)||ballFeetReady&&(!play||!!play.ballReturning)&&
      !exercise&&!crouched&&!(life?.weight>0)&&!snap&&wasVisible&&displacement<20);
    if(stepFacing||shortContact||ballStep)soleHeight([footBone('left'),footBone('right')]);
    if(!floorSupport){
      floorLeft=play&&!seated&&!stairAt&&wasVisible&&displacement<90?floorLeft*Math.exp(-smoothDt*Math.max(1,playback||1)/.06):0;
      if(Math.abs(floorLeft)>.02){floorCorrection=floorLeft;normalized.position.y+=floorLeft;root.updateMatrixWorld(true);}
      lastSupport=-1;
      drawnValid=false;
      if(!ballStep){
        if(treads&&!treads.feet&&wasVisible&&displacement<90&&!play&&!seated&&!exercise&&!life){
          soleHeight([footBone('left'),footBone('right')]);
          lockSoles([footBone('left'),footBone('right')],true,1,true,treads);
        }else lockSoles([footBone('left'),footBone('right')],(stepFacing||shortContact>0)&&wasVisible&&displacement<90,stepFacing?1:shortContact);
        gait?.reachLockedFeet(smoothDt,(stepFacing||shortContact>0||!!(treads&&!treads.feet&&!play&&!seated&&!exercise&&!life))&&wasVisible&&displacement<90);
      }
    }
    // Walking can also replace a seat or turn pose abruptly. Keep the drawn
    // feet continuous through the first walking frames and later clip changes.
    // An activity on his feet places them itself; a walk played faster than real time has no seats.
    const seatAllowed=!life||!(life.weight>0)||seatLife(life.id);
    if(ballStep){seatFeetContinuing=false;}
    else easeSeatFeet(true,playback>1||!wasVisible||stepFacing&&(!seatAllowed||turnHandover<=0)||!!life&&!seated,smoothDt,poseName==='walk'&&activeAction===actions.walk,seatAllowed);
    // Carry the last drawn wrist, elbow pole and hand turn across pose changes.
    // The fixed-length arm is solved toward the blended target.
    const kind=life?.id??'', laundryLeg=kind==='takein'?((life.leg??0)*10+Math.floor(Math.max(0,(life.t??0)-(life.stops?.[life.leg??0]?.at??0))/4)):-1;
    if(kind!==lastLifeKind||laundryLeg!==lastLaundryLeg){
      // An already weighted command needs the handover arc. A ramped pickup
      // supplies its own reach, so the book can stay in its reading position.
      if(kind!==lastLifeKind)readFollow=kind==='read' && (life?.weight??0)>=.99;
      if(kind&&!seatLife(kind)&&(!seatChanged||(life?.weight??0)>0)){
        seatHandover=turnHandover=0;armSettling=false;
      }
      lifeHandover=kind==='takein'?4:kind==='read'||kind==='pad'?2.1:
        (kind==='music'||kind==='desk')&&life.choreography?2.1:kind==='tv'&&life.choreography?1.2:0;
      lastLifeKind=kind;lastLaundryLeg=laundryLeg;
    }
    if(freePose)armSettling=false;
    // The leads gone: his hands travel to the free swing, or to rest, at their own pace.
    const leadsHeld=Array.isArray(leashHeld)?leashHeld.some(Boolean):!!leashHeld;
    const leadWeight=Array.isArray(leashHeld)?(Number(leashHeld[0])||0)+(Number(leashHeld[1])||0):Number(leashHeld)||0;
    releaseAge+=smoothDt;
    if(wasVisible&&!snap&&displacement<=90&&leadWeight<previousLeadWeight-1e-4){releaseMotion=true;releaseAge=0;releaseTime=0;}
    if(life&&kind!==previousReleaseLife&&releaseAge<.8){releaseMotion=true;releaseTime=0;}
    if(play||seated||crouched||exercise||greet||scene.userData?.leashExchange?.passing)releaseMotion=false;
    previousReleaseLife=kind;
    if(!wasVisible||snap||displacement>90)releaseMotion=false;
    previousLeadWeight=leadWeight;
    if(leadsWere&&!leadsHeld)freePoseHold=Math.max(freePoseHold,.6);
    leadsWere=leadsHeld;
    const handover=freePoseHold>0 || seatHandover>0 || (turnHandover>0&&stepFacing) || lifeHandover>0 || armSettling;
    // Only the requested changes hand over the arms. A held prop owns its
    // contact once acquired, and all other actions retain their original pose.
    const holdingProp=!!play?.carrying || ((life?.weight??0)>0.001 && (kind!=='read'||(!readFollow && (life?.weight??0)>=1)) && kind!=='takein' &&
      !((kind==='music'||kind==='desk')&&life.choreography) && !(kind==='pad'&&((life?.weight??0)<1||(life.t??9)<1.7)) &&
      !(kind==='tv'&&life.choreography&&(life.t??0)<1.2));       // the remote is not in his hand before 1.34 s
    const leashWalk=walking&&leadsHeld;
    const leashFollow=(leashWalk||leashSettling)&&!life&&!play&&!exercise&&!seated&&!crouched&&!greet&&!holdingProp;
    if(!leashFollow&&!releaseMotion)armSettling=!!playPose?.arms?.finishMotion(smoothDt,
      wasVisible&&displacement<=90&&playback===1&&handover&&!holdingProp,
      freePoseBlend<1&&freePose||freePoseHold>0,
      // Beside a walking body: against the room his own pace used up the limit, and the hands never caught up.
      walking&&strideGate>0);
    freePoseHold=Math.max(0,freePoseHold-smoothDt);
    const exchange=scene.userData?.leashExchange;
    if(exchange){
      // under the umbrella one hand is taken: undefined leaves the ropes to pass by themselves, as before
      exchange.free=inRain?undefined:bothLeads&&!life&&!play&&!exercise&&!seated&&!crouched&&!greet&&
        leadCarry.k[0]<.01&&leadCarry.k[1]<.01;
      // Fists come together in front of the belt, elbows down by the ribs. An
      // exchange that is broken off lets the hands swing back, never jump.
      const t=exchange.blend,want=exchange.free&&t<1?smoothStep(clampNumber(t/.4,0,1))*(1-smoothStep(clampNumber((t-.6)/.4,0,1))):0;
      const k=exchange.k=(exchange.k||0)+clampNumber(want-(exchange.k||0),-3*smoothDt,3*smoothDt);
      if(k>0&&playPose?.arms){
        root.getWorldQuaternion(exchangeTurn);
        for(let i=0;i<2;i++){
          const side=i?'R':'L',palm=playPose.arms.sides[side].palm;
          if(!palm)continue;
          palm.localToWorld(exchangePalm.copy(exchangeContact));
          palm.getWorldQuaternion(exchangeHand);
          exchangeHand.slerp(exchangeGoal.multiplyQuaternions(exchangeTurn,exchangeFist[i]),k);
          exchangePoint.set(i?4:-4,EXCHANGE_HEIGHT,-EXCHANGE_FRONT).applyMatrix4(root.matrixWorld);
          exchangePalm.lerp(exchangePoint,k);
          exchangeReach.bend.set(i?.3:-.3,-1,.35).applyQuaternion(exchangeTurn);exchangeReach.bendWeight=k;
          playPose.arms.reachTo(exchangePalm,side,exchangeReach);
        }
      }
    }
    if(kind==='read'||kind==='pad')lifePose?.followReader?.((kind==='read'&&readFollow) || (life?.weight??0)<1);
    seatHandover=Math.max(0,seatHandover-smoothDt);
    turnHandover=seated?0:Math.max(0,turnHandover-smoothDt);
    lifeHandover=Math.max(0,lifeHandover-smoothDt);
    // As a kitchen walk blends into a stationary task both rounded soles
    // can clear the floor. Settle the support ankle, leaving the hands and
    // the vessels in the counter frame and the swinging shoe free.
    const task=life?.id??approach;
    if(!seated&&!stairAt&&!play&&!exercise&&
        (task==='bowls'||task==='brew'||task==='brush'||life?.carry&&life.fromKitchen)){
      supportFeet[0]=footBone('left');
      supportFeet[1]=footBone('right');
      const heights=supportFeet[0]&&supportFeet[1]&&soleHeight(supportFeet);
      if(heights&&heights[0]>0&&heights[1]>0){
        const i=heights[0]<=heights[1]?0:1,foot=supportFeet[i];
        foot.getWorldPosition(solePoint);
        solePoint.y-=heights[i];
        foot.position.copy(foot.parent.worldToLocal(solePoint));
        foot.updateMatrixWorld(true);
      }
    }
    // Scene handovers can move the feet after the initial gait pass. Apply
    // the level-floor support last so those handovers cannot undo the lock.
    if(floorSupport){
      supportFeet[0]=footBone('left');supportFeet[1]=footBone('right');
      const heights=soleHeight(supportFeet);
      if(heights){
        floorCorrection=-Math.min(heights[0],heights[1]);
        normalized.position.y+=floorCorrection;floorLeft=floorCorrection;
        root.updateMatrixWorld(true);
        // Transfer weight through the trailing toe as the next heel lands.
        // Only close the small clearance left by rolling the sole, never
        // pull a raised swing foot back to the ground.
        const landing=heights[0]<=heights[1]?0:1;
        if(lastSupport>=0&&lastSupport!==landing&&gaitState.speed>.95){
          const gap=heights[lastSupport]+floorCorrection;
          if(gap>0&&gap<3){
            const toe=supportFeet[lastSupport];
            toe.getWorldPosition(solePoint);
            solePoint.y-=gap;
            toe.position.copy(toe.parent.worldToLocal(solePoint));
            toe.updateMatrixWorld(true);
          }
        }
        lastSupport=landing;
        lockSoles(supportFeet,wasVisible&&displacement<90,1,true);
        const support=soleHeight(supportFeet);
        const planted=landing;
        if(drawnValid&&wasVisible&&displacement<90&&smoothDt>0){
          for(let i=0;i<2;i++){
            if(i===planted)continue;
            const foot=supportFeet[i];
            foot.getWorldPosition(ankleNow);
            const distance=ankleNow.distanceTo(drawnAnkles[i]);
            if(distance>490*smoothDt){
              // A delayed swing must clear the floor even if the clip has
              // already rolled onto the toe. The opposite shoe bears weight.
              const clearY=ankleNow.y-support[i]+Math.min(3,distance*.15);
              ankleNow.lerp(drawnAnkles[i],1-490*smoothDt/distance);
              ankleNow.y=Math.max(ankleNow.y,clearY);
              soleLocks[i]=null;
              foot.position.copy(foot.parent.worldToLocal(ankleNow));
              foot.updateMatrixWorld(true);
            }
          }
        }
        gait?.reachLockedFeet(smoothDt,wasVisible&&displacement<90);
        root.updateMatrixWorld(true);
        for(let i=0;i<2;i++)supportFeet[i].getWorldPosition(drawnAnkles[i]);
        drawnValid=true;
        // The fixed-length solve can move the support point slightly. Carry
        // the point actually displayed into the next frame.
        for(let i=0;i<2;i++)if(soleLocks[i]){
          const points=solePoints[i],m=supportFeet[i].matrixWorld,e=m.elements;
          let low=Infinity,index=0;
          for(let j=0;j<points.length;j++){
            const p=points[j],h=e[1]*p.x+e[5]*p.y+e[9]*p.z+e[13];
            if(h<low){low=h;index=j;}
          }
          soleLocks[i].index=index;
          soleLocks[i].point.copy(points[index]).applyMatrix4(m);
        }
      }
    }
    const routeHead=focusBones?.head,parts=gait?.parts;
    const looking=floorSupport&&walking&&!lookAt;
    if((looking||Number.isFinite(lastHead))&&routeHead?.parent&&parts?.torso&&parts.armL&&parts.armR&&
        !play&&!seated&&!exercise&&!stairAt&&!leashes&&displacement<30){
      // Read the drawn shoulder line, not the controller yaw. Compensate
      // part of the clip's alternating twist so the neck can aim past it.
      const left=parts.armL.matrixWorld.elements,right=parts.armR.matrixWorld.elements;
      const chest=Math.atan2(right[14]-left[14],right[12]-left[12]);
      const course=Math.atan2(dx,-dz);
      const bend=looking&&Number.isFinite(ahead)?wrappedYaw(ahead-course):0;
      routeLead+=(clampNumber(bend,-.30,.30)-routeLead)*(1-Math.exp(-smoothDt*16));
      // At the start of a bend the inside leg may already be forward.
      // Let the ribs lead that rotation without erasing the normal counter-swing.
      const l=parts.thighL.matrixWorld.elements,r=parts.thighR.matrixWorld.elements;
      const hips=Math.atan2(r[14]-l[14],r[12]-l[12]);
      const sign=Math.sign(routeLead);
      const twist=Math.min(.145,Math.max(0,sign*wrappedYaw(hips-course)+.055));
      const lead=sign*Math.max(Math.abs(routeLead)*.22,twist*Math.min(1,Math.abs(routeLead)*4));
      const goal=looking ? chest-clampNumber(wrappedYaw(chest-course-lead)*.92,-.42,.42) : chest;
      lastChest=followYaw(chest,goal,lastChest,4.2,smoothDt);
      lastChest=chest+clampNumber(wrappedYaw(lastChest-chest),-.46,.46);
      routeChestRest.copy(parts.torso.quaternion);routeChestChanged=parts.torso;
      routeYawOffset(parts.torso,wrappedYaw(chest-lastChest));
      routeHeadRest.copy(routeHead.quaternion);routeHeadChanged=routeHead;
      routeHead.getWorldQuaternion(routeHeadQ);
      routeDir.set(0,0,1).applyQuaternion(routeHeadQ);
      const shown=Math.atan2(routeDir.x,-routeDir.z);
      // Aim past the sternum on the approach. Limit the look to the
      // direction of travel as the shoulders catch up at the apex.
      const preview=sign*Math.min(.34,Math.max(Math.abs(routeLead),
        Math.min(1,(Math.abs(routeLead)*4)**2)*(sign*wrappedYaw(lastChest-course)+.215)));
      const target=looking ? shown-clampNumber(wrappedYaw(shown-course-preview)*.95,-.87,.87) : shown;
      lastHead=followYaw(shown,target,lastHead,4.2,smoothDt);
      lastHead=shown+clampNumber(wrappedYaw(lastHead-shown),-.9,.9);
      routeYawOffset(routeHead,wrappedYaw(shown-lastHead));
      if(!looking&&Math.abs(wrappedYaw(shown-lastHead))+Math.abs(wrappedYaw(chest-lastChest))<.001)
        lastHead=lastChest=NaN;
    }else if((play||seated)&&Number.isFinite(lastHead)&&routeHead?.parent&&!exercise&&!stairAt&&!leashes&&displacement<30){
      // He arrives and something else takes over: his chest and head come round to it, they do not snap there.
      if(play&&Number.isFinite(lastChest)&&parts?.torso&&parts.armL&&parts.armR){
        const a=parts.armL.matrixWorld.elements,b=parts.armR.matrixWorld.elements,chest=Math.atan2(b[14]-a[14],b[12]-a[12]);
        lastChest=followYaw(chest,chest,lastChest,6,smoothDt);
        lastChest=chest+clampNumber(wrappedYaw(lastChest-chest),-.6,.6);
        const off=wrappedYaw(chest-lastChest);
        routeChestRest.copy(parts.torso.quaternion);routeChestChanged=parts.torso;
        routeYawOffset(parts.torso,off);
        if(Math.abs(off)<.001)lastChest=NaN;
      }else lastChest=NaN;
      routeHeadRest.copy(routeHead.quaternion);routeHeadChanged=routeHead;
      routeHead.getWorldQuaternion(routeHeadQ);
      routeDir.set(0,0,1).applyQuaternion(routeHeadQ);
      const shown=Math.atan2(routeDir.x,-routeDir.z);
      lastHead=followYaw(shown,shown,lastHead,4.2,smoothDt);
      lastHead=shown+clampNumber(wrappedYaw(lastHead-shown),-1.2,1.2);
      const left=wrappedYaw(shown-lastHead);
      routeYawOffset(routeHead,left);
      routeLead=0;
      if(Math.abs(left)<.001&&!Number.isFinite(lastChest))lastHead=NaN;
    }else{lastHead=lastChest=NaN;routeLead=0;}
    // Lock the soles after all stance corrections, before the final arm and head fits.
    if(ballStep){
      supportFeet[0]=footBone('left');supportFeet[1]=footBone('right');
      if(!wasVisible||displacement>=90)ballFeetReady=false;
      placeBallFeet(supportFeet,smoothDt,play,dogs,cx,cy);
      gait?.reachLockedFeet(smoothDt,true,ballFeet,true);
      for(let i=0;i<2;i++){
        supportFeet[i].getWorldPosition(seatFeet[i].p);
        supportFeet[i].getWorldQuaternion(seatFeet[i].q);
      }
      seatRoot.copy(root.position);seatFeetReady=true;

    }else ballFeetReady=false;
    // The ball-game gaze owns the final head pose after general neck easing.
    playPose?.head(play,smoothDt);
    playPose?.hand(play,smoothDt);
    // Contact comes from the real Man_Walk foot joints after mixer and
    // grounding updates. The lower of the two feet is the planted foot; a
    // transition into that grounded state emits one contact per side.
    // Solve after the gait, exchange and torso corrections. The leash and
    // umbrella follow these palms, so their contacts move with the hands.
    if(releaseMotion){
      const releaseDt=smoothDt*clampNumber(playback||1,1,5);
      releaseTime+=releaseDt;
      armSettling=!!playPose?.arms?.finishMotion(releaseDt,wasVisible&&!snap&&displacement<=90,
        true,walking,exchange?.k>0,releaseTime<.6);
      if(!armSettling||releaseTime>=.6)releaseMotion=false;
    }else if(leashFollow)armSettling=!!playPose?.arms?.finishMotion(smoothDt,
      wasVisible&&!snap&&displacement<=90,false,true,exchange?.k>0);
    leashSettling=leashFollow&&(leashWalk||armSettling);
    playPose?.arms?.rememberFree();
    const canTrackWalk = poseName === 'walk' && activeAction === actions.walk && footBone('left') && footBone('right');
    if (!canTrackWalk) { resetFootTracking(); return { tracked: false, contact: null }; }
    root.updateMatrixWorld(true);
    footBone('left').getWorldPosition(positions.left);
    footBone('right').getWorldPosition(positions.right);
    const lowest = Math.min(positions.left.y, positions.right.y);
    let contact=null,bestHeight=Infinity;
    for (const side of sides) {
      const state = footState[side];
      const height = positions[side].y - lowest;
      const planted = height <= 0.35;
      if (planted && state === false) {
        const center = footCenter(side);
        if(center&&height<bestHeight){bestHeight=height;contact={side,x:center.x,z:center.z};}
      }
      footState[side] = planted;
    }
    return { tracked: true, contact };
  }

  // Hand places are measured from his own joints, so they hold in any room and at any scale.
  function gesture(name, weight) {
    const { thighL, thighR } = gait.parts;
    if (!thighL || !thighR) return;
    root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) {
      const side = i ? 'R' : 'L', out = i ? 1 : -1;   // root: right is +X, forward is -Z
      if (name === 'clasp') {
        // Loosely together in front of him.
        gestureAt.setFromMatrixPosition(thighL.matrixWorld).add(gestureTo.setFromMatrixPosition(thighR.matrixWorld)).multiplyScalar(.5);
        root.worldToLocal(gestureAt);
        gestureAt.x += out * 3.2; gestureAt.y += i ? 3 : 1.6; gestureAt.z -= 17 + i * 1.4;
      } else if (!i) continue;
      else {   // thumb hooked in the trouser pocket, elbow out a little
        gestureAt.setFromMatrixPosition(thighR.matrixWorld); root.worldToLocal(gestureAt);
        gestureAt.x += out * 4.5; gestureAt.y += 9.5; gestureAt.z -= 8.5;
      }
      root.localToWorld(gestureAt);
      playPose.arms.reachTo(gestureAt, side, { weight, elbowOut: name === 'clasp' ? .25 : .45 });
      playPose.arms.grip(side, weight * (name === 'pocket' ? .5 : .28));
    }
  }

  // Around a seat, whatever takes him over mid-move: the hips never leap. The body follows
  // the new pose at up to `HIP_SPEED` cm/s and the difference melts away.
  const HIP_SPEED = 360, carry = new THREE.Vector3(), lag = new THREE.Vector3(), shown = new THREE.Vector3();
  const hipsNow = new THREE.Vector3(), otherHip = new THREE.Vector3(), upAxis = new THREE.Vector3(0, 1, 0);
  let sinceSeat = 9, tracked = false;
  function steady(continuous, dt) {
    carry.set(0, 0, 0);
    const thighs = [gait?.parts.thighL, gait?.parts.thighR];
    if (!normalized || !thighs[0] || !thighs[1]) return;
    sinceSeat = sitT > 0 ? 0 : sinceSeat + dt;
    root.updateMatrixWorld(true);
    hipsNow.setFromMatrixPosition(thighs[0].matrixWorld).add(otherHip.setFromMatrixPosition(thighs[1].matrixWorld)).multiplyScalar(.5);
    // Farther than a seat is deep is a change of place, not a move.
    if (!continuous || !tracked || sinceSeat > 2 || !dt || hipsNow.distanceTo(shown) > 150) { lag.set(0, 0, 0); shown.copy(hipsNow); tracked = true; return; }
    lag.multiplyScalar(Math.max(0, 1 - dt * 8)).add(hipsNow);
    const far = lag.distanceTo(shown), most = HIP_SPEED * dt;
    if (far > most) lag.lerp(shown, 1 - most / far);
    shown.copy(lag);
    lag.sub(hipsNow);
    normalized.position.add(carry.copy(lag).applyAxisAngle(upAxis, -root.rotation.y));
  }

  function hide() {
    leashSettling=false;
    if(lifePose)setKitchenActivity(null);
    petMotion?.reset();
    lastPose = { ...lastPose, visible: false };
    root.visible = false;
    gait?.resetFreeStand();
    freePoseWas=false;freePoseHold=freePoseBlend=0;
    lastHead=lastChest=NaN;routeLead=0;
    playPose?.arms?.resetFree();
    seatFeetReady=false;seatFeetContinuing=false;
    gait?.reachLockedFeet(0,false);
    tracked=false;
    leashRig?.hide();
    resetFootTracking();
  }

  /** Put the cap and the day pack on or take them off: setGear({ cap: false }); shoes: false puts him in house slippers. Omitted keys are unchanged. */
  function setGear({ cap, pack, shoes } = {}) {
    if (typeof shoes === 'boolean') gearWanted.shoes = shoes;
    if (typeof cap === 'boolean') gearWanted.cap = cap;
    if (typeof pack === 'boolean') gearWanted.pack = pack;
  }

  /** 'day', 'sport' or 'sleep' (outfit_choice.js decides); behind a soft cut while he is on screen. */
  function setOutfit(name,between=true,activity="") {
    if(!dresser)return;
    // The first visible frame must already have the right clothes.
    dresser(name,!dressed||!root.visible||between,activity,dressed&&root.visible);
    dressed=true;
  }
  // Re-establish a held prop after a caller has limited the displayed body pose.
  const pinHandQ=new THREE.Quaternion(),pinContact=new THREE.Vector3(0,.24,0);
  function pinHands(reaches){
    if(!playPose?.arms)return;
    for(const r of reaches??[]){
      const hand=playPose.arms.sides[r.side]?.palm?.getWorldQuaternion(pinHandQ);
      playPose.arms.reachTo(r.target,r.side,{hand,contact:pinContact,localSolve:true,...r});
    }
  }
  // A journey guard can blend two planted poses into a frame with both soles in the air.
  function settleShoes(floor) {
    const feet=[footBone('left'),footBone('right')];
    if(!feet.every(Boolean))return;
    const heights=soleHeight(feet);
    if(heights)root.position.y-=Math.max(0,Math.min(...heights)-floor);
  }
  const api = { root, load, update, hide, setGear, setOutfit, pinHands, settleShoes, get outfit(){return wardrobe?.worn ?? 'day';}, get gear(){return { ...gearWanted };}, get playHand(){return root.visible?playPose?.palm:null;}, get ease(){return ease;} };
  return api;
}
