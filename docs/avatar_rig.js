import {createPlayPose} from './owner_play.js';
import { attachAvatarOutfit } from './avatar_outfit.js';
import { createAvatarLeashes } from './avatar_leashes.js';


const TAU = Math.PI * 2;
const clampNumber = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// Circular distance between two phases measured in cycles (0..0.5).
const cycleDistance = (a, b) => { const d = Math.abs(((a - b) % 1 + 1) % 1); return Math.min(d, 1 - d); };
const bump = (phase, centre, width) => Math.exp(-((cycleDistance(phase, centre) / width) ** 2));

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
export function createAvatarGait({ THREE, model, bones, root = model }) {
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
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const qDelta = new THREE.Quaternion(), qParent = new THREE.Quaternion(), qInverse = new THREE.Quaternion();
  const inverseModel = new THREE.Matrix4();
  const pointA = new THREE.Vector3(), pointB = new THREE.Vector3();
  let touched = false;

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

  function restore() {
    if (!touched) return;
    for (const [bone, quaternion] of saved) bone.quaternion.copy(quaternion);
    touched = false;
  }

  /**
   * @param {object} s
   * @param {number} s.phase     clip cycle 0..1 (0.25 = left foot furthest forward)
   * @param {number} s.walk      0..1 how much of the walk layer is active
   * @param {number} s.idle      0..1 how much of the standing layer is active
   * @param {number} s.stairs    0..1 stair climbing amount
   * @param {number} s.hold      0..1 leash hands held (arms swing less)
   * @param {number} s.speed     speed-matched stride scale (1 = nominal 1.35 m/s)
   * @param {number} s.clock     seconds, drives breathing and weight shift
   */
  function apply({ phase = 0, walk = 0, idle = 0, stairs = 0, hold = 0, speed = 1, clock = 0 } = {}) {
    if (!ready || (walk <= 0.001 && idle <= 0.001)) return null;
    for (const [bone, quaternion] of saved) quaternion.copy(bone.quaternion);
    touched = true;
    const legL = Math.cos(TAU * (phase - 0.25));      // + when the left foot is forward
    const sway = Math.cos(TAU * (phase - 0.43));      // + while the weight is over the left leg
    const gain = walk * clampNumber(speed, 0.55, 1.35);
    // Spine: counter-twist against the pelvis, lateral sway, a little lean (more on stairs).
    const breath = Math.sin(clock * TAU / 4.3), shift = Math.sin(clock * TAU / 9.5);
    rotate(parts.abdomen, Y, 0.045 * legL * gain);
    rotate(parts.torso, Y, 0.05 * legL * gain);
    rotate(parts.abdomen, Z, -0.022 * sway * gain + 0.016 * shift * idle);
    rotate(parts.torso, Z, -0.012 * sway * gain + 0.014 * shift * idle);
    rotate(parts.abdomen, X, (0.03 + 0.09 * stairs) * walk + 0.012 * breath * idle);
    rotate(parts.torso, X, 0.016 * breath * idle - 0.008 * shift * idle);
    // Standing weight shift: the hips settle over one leg and the other knee relaxes
    // (thigh forward, shin back, foot kept flat), swapping sides every few seconds.
    if (idle > 0.001) {
      const settle = Math.sin(clock * TAU / 9.5 + 0.6);
      rotate(parts.abdomen, Z, 0.022 * settle * idle);
      for (const left of [true, false]) {
        const relax = 0.11 * Math.max(0, left ? settle : -settle) * idle;
        rotate(left ? parts.thighL : parts.thighR, X, -relax);
        rotate(left ? parts.shinL : parts.shinR, X, 2 * relax);
        rotate(left ? parts.footL : parts.footR, X, -relax);
      }
    }
    // Legs: climbing lifts the knee of the swinging leg; the foot rolls heel-to-toe.
    for (const left of [true, false]) {
      const p = left ? phase : phase + 0.5;
      if (stairs > 0.001) {
        const swing = Math.max(0, Math.sin(Math.PI * clampNumber((((p - 0.62) % 1 + 1) % 1) / 0.6, 0, 1)));
        rotate(left ? parts.thighL : parts.thighR, X, -0.5 * swing * stairs * walk);
        rotate(left ? parts.shinL : parts.shinR, X, 0.75 * swing * stairs * walk);
      }
      // toe up at heel strike (cycle ~0.22), toe down while pushing off (~0.62).
      const toeUp = 0.2 * bump(p, 0.22, 0.09) - 0.3 * bump(p, 0.62, 0.1);
      rotate(left ? parts.footL : parts.footR, X, -toeUp * gain);
    }
    // Arms: opposite to the legs. The leash hands keep a bent elbow and swing less.
    if (walk > 0.001) {
      root.updateMatrixWorld(true);
      inverseModel.copy(model.matrixWorld).invert();
      const swingGain = clampNumber(speed, 0.55, 1.35);
      // A loose leash lets the held hands swing too, just less and a little ahead of the hip.
      const amplitude = (0.5 * (1 - hold) + 0.2 * hold) * swingGain;
      const rest = 0.04 + 0.09 * hold;
      for (const left of [true, false]) {
        const swing = left ? -legL : legL;
        const upper = left ? parts.armL : parts.armR, fore = left ? parts.foreL : parts.foreR, palm = left ? parts.palmL : parts.palmR;
        const target = rest + amplitude * swing;
        aimPitch(upper, fore, target, walk);
        const flex = (0.22 + 0.3 * Math.max(0, swing) * (1 - hold)) * (1 - hold) + (0.36 + 0.12 * Math.max(0, swing)) * hold;
        aimPitch(fore, palm, target + flex, walk);
      }
    }
    return { legL, sway };
  }
  return { apply, restore, ready, parts };
}

/**
 * Load and pose the human avatar used by the home plan.
 * Coordinates are centimetres, +Y is up, and yaw zero faces local -Z.
 */
export function createAvatar({ THREE, scene, M = {}, onError } = {}) {
  const root = new THREE.Group();
  root.name = 'avatar-rig';
  root.userData.isAvatar = true;
  root.visible = false;
  scene.add(root);

  let loadPromise = null;
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let bones = {};
  let playPose;
  let loaded = false;
  let lastPose = {};
  let clearFallbackPose = () => {};
  let normalized = null;
  let avatarScale = 1;
  let clearGazePose = () => {};
  let gazeYaw = 0;
  let gazePitch = 0;
  const footState = { left: null, right: null };
  let footVertices = { left: [], right: [] };
  let leashRig = null;
  let gait = null;
  const gaitState = { cycle: 0, lastWalk: null, speed: 1, walkW: 0, stairsW: 0, clock: 0, lastRootY: null, lastDt: 1 / 60, climb: 0 };

  const resetFootTracking = () => {
    footState.left = footState.right = null;
  };
  const footBone = (side) => bones[`foot.${side === 'left' ? 'l' : 'r'}`]
    ?? bones[`foot${side === 'left' ? 'l' : 'r'}`]
    ?? null;

  // The GLB's shoes are part of its skinned mesh. Cache only vertices whose
  // dominant influence is the matching Foot.L / Foot.R joint, then evaluate
  // their animated world positions when a planted-foot transition occurs.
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

  const footCenter = (side) => {
    const vertices = footVertices[side];
    if (!vertices.length) return null;
    const point = new THREE.Vector3();
    const local = new THREE.Vector3();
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

  const findBone = (patterns) => {
    const entries = Object.entries(bones);
    for (const pattern of patterns) {
      const match = entries.find(([name]) => pattern.test(name));
      if (match) return match[1];
    }
    return null;
  };

  const applyFallbackPose = ({ crouched, seated }) => {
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
      target[axis] += delta;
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

  const setAction = (name) => {
    const next = actions[name];
    if (!next || next === activeAction) return;
    next.reset().play();
    if (activeAction) next.crossFadeFrom(activeAction, 0.25, true);
    activeAction = next;
  };

  const load = () => {
    if (loadPromise) return loadPromise;
    loadPromise = import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => new Promise((resolve, reject) => {
      new GLTFLoader().load(new URL('./assets/avatar.glb', import.meta.url).href, (gltf) => {
        try {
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
          attachAvatarOutfit({ THREE, normalized, bones });
          leashRig = createAvatarLeashes({ THREE, scene, bones, avatarRoot:root });
          cacheFootVertices(model);
          gait = createAvatarGait({ THREE, model, bones, root });
          if(gait.ready)playPose=createPlayPose(THREE,root,gait.parts);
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
          resolve(api);
        } catch (error) { reject(error); }
      }, undefined, reject);
    })).catch((error) => { loadPromise = null; reportError(error); throw error; });
    return loadPromise;
  };

  function update({ x, z, yaw, walking, walkDistance, crouched, seated, visible, dt, dogs = [], leashDogs = dogs, cx = 0, cy = 0, seatOffset = 0, leashes: leashesInput, holdLeash, play, greet = false, time = 0 } = {}) {
    const leashes = Boolean(leashesInput);
    lastPose = { ...lastPose, x, z, yaw, walking, walkDistance, crouched, seated, visible, dt, dogs, leashDogs, cx, cy, seatOffset, leashes: leashesInput, holdLeash };
    // Callers that draw their own world leashes never pass `leashes`; those hands hold a leash too.
    const leashHeld = holdLeash ?? (leashesInput === undefined ? true : leashes);
    const rootYBefore = root.position.y;
    if (Number.isFinite(x)) root.position.x = x;
    if (Number.isFinite(z)) root.position.z = z;
    const seatY = Number.isFinite(seatOffset) ? seatOffset : 0;
    root.position.y = seated ? seatY : 0;
    if (Number.isFinite(yaw)) root.rotation.y = -yaw;
    if (typeof visible === 'boolean') root.visible = visible && loaded;
    if (!loaded || !root.visible) { resetFootTracking(); leashRig?.hide(); return { tracked: false, contact: null }; }

    const poseName = seated && actions.sit ? 'sit' : crouched && actions.crouch ? 'crouch' : walking && (actions.walk || actions.run) ? (actions.walk ? 'walk' : 'run') : 'idle';
    setAction(poseName);
    playPose?.restore();
    clearGazePose();
    clearFallbackPose();
    gait?.restore();
    const dtStep = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
    if (mixer && dtStep > 0) mixer.update(dtStep);
    gaitState.clock += dtStep;
    // Climbing rate comes from the owner height the caller applied after the previous update.
    if (gaitState.lastRootY !== null && gaitState.lastDt > 0) {
      const rate = (rootYBefore - gaitState.lastRootY) / gaitState.lastDt;
      gaitState.climb += ((Math.abs(rate) < 160 ? Math.abs(rate) : 0) - gaitState.climb) * 0.35;
    }
    if (dtStep > 0) { gaitState.lastRootY = rootYBefore; gaitState.lastDt = dtStep; }
    const walkingNow = poseName === 'walk' && activeAction === actions.walk;
    const stairsTarget = walkingNow ? clampNumber((gaitState.climb - 18) / 14, 0, 1) : 0;
    const smoothing = dtStep > 0 ? 1 - Math.exp(-dtStep * 6) : 0;
    gaitState.stairsW += (stairsTarget - gaitState.stairsW) * smoothing;
    // One full walk cycle spans two steps. Drive the clip from travelled
    // distance so speed changes and seeking keep the feet in phase. Stairs use a
    // longer cycle, so the cadence there is slower and each step lifts the knee.
    let cyclePhase = null;
    if (mixer && activeAction === actions.walk) {
      const duration = activeAction.getClip().duration;
      if (Number.isFinite(walkDistance) && duration > 0) {
        // 152 cm per cycle matches how far the Man_Walk planted foot sweeps back at 170 cm
        // height, so the stance foot stays put on the ground at any playback speed.
        const cycleLength = 152 + 46 * gaitState.stairsW;
        if (gaitState.lastWalk === null || Math.abs(walkDistance - gaitState.lastWalk) > 400) {
          gaitState.cycle = ((walkDistance / cycleLength) % 1 + 1) % 1;
          gaitState.speed = 1;
        } else {
          const travelled = Math.abs(walkDistance - gaitState.lastWalk);
          gaitState.cycle = (gaitState.cycle + travelled / cycleLength) % 1;
          if (dtStep > 0) gaitState.speed += (Math.min(travelled / dtStep / 135, 1.6) - gaitState.speed) * 0.2;
        }
        activeAction.time = gaitState.cycle * duration; mixer.update(0);
        cyclePhase = gaitState.cycle;
      } else if (duration > 0) cyclePhase = ((activeAction.time / duration) % 1 + 1) % 1;
    }
    if (Number.isFinite(walkDistance)) gaitState.lastWalk = walkDistance;
    const walkTarget = walkingNow ? 1 : 0;
    gaitState.walkW += (walkTarget - gaitState.walkW) * smoothing;
    if (gait && !crouched && !seated && (poseName === 'walk' || poseName === 'idle')) {
      const speedScale = gaitState.speed > 2.4 ? 0.55 : Math.max(0.6, Math.min(gaitState.speed, 1.35));
      gait.apply({ phase: cyclePhase ?? gaitState.cycle, walk: gaitState.walkW, idle: 1 - gaitState.walkW, stairs: gaitState.stairsW,
        hold: leashHeld ? 1 : 0, speed: speedScale, clock: gaitState.clock });
    }
    const seatedAnimation = Boolean(seated && actions.sit);
    if ((crouched || seated) && !seatedAnimation) {
      applyFallbackPose({ seated: Boolean(seated), crouched: Boolean(crouched && !seated) });
    }
    const neck = findBone([/^neck$/i, /neck/i]);
    const head = findBone([/^head$/i, /head/i]);
    const focusBone = head ?? neck;
    let targetYaw = 0;
    let targetPitch = 0;
    const dogList = Array.isArray(dogs) ? dogs : [];
    const avatarPlanX = (Number.isFinite(x) ? x : root.position.x) + (Number.isFinite(cx) ? cx : 0);
    const avatarPlanY = (Number.isFinite(z) ? z : root.position.z) + (Number.isFinite(cy) ? cy : 0);
    let closestDog = null;
    let closestDistance = Infinity;
    for (const dog of dogList) {
      if (!Number.isFinite(dog?.x) || !Number.isFinite(dog?.y)) continue;
      const dx = dog.x - avatarPlanX;
      const dy = dog.y - avatarPlanY;
      const distance = Math.hypot(dx, dy);
      if (distance < closestDistance) { closestDistance = distance; closestDog = { dx, dy }; }
    }
    if (closestDog && closestDistance < 200 && focusBone) {
      // root yaw is -yaw; transform plan/world XZ into the avatar's local frame.
      const heading = Number.isFinite(yaw) ? yaw : -root.rotation.y;
      const localX = Math.cos(heading) * closestDog.dx + Math.sin(heading) * closestDog.dy;
      const localForward = Math.sin(heading) * closestDog.dx - Math.cos(heading) * closestDog.dy;
      const proximity = Math.max(0, Math.min(1, (200 - closestDistance) / 80));
      targetYaw = Math.max(-0.75, Math.min(0.75, -Math.atan2(localX, localForward))) * proximity;
      const downAngle = Math.atan2(125, Math.max(1, closestDistance));
      targetPitch = Math.min(0.62, downAngle) * proximity;
    }
    if(greet)targetPitch+=Math.max(0,Math.sin(time*7))*.22;
    // Waiting (e.g. at a crossing): now and then glance up the road and back.
    if (!walking && !crouched && !seated) {
      const c = gaitState.clock;
      targetYaw += 0.42 * Math.sin(c * 0.37) * Math.max(0, Math.sin(c * 0.13 + 1.1)) * (1 - gaitState.walkW);
    }
    const gazeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60;
    const gazeAlpha = 1 - Math.exp(-gazeDt * 7);
    gazeYaw += (targetYaw - gazeYaw) * gazeAlpha;
    gazePitch += (targetPitch - gazePitch) * gazeAlpha;
    if (focusBone) {
      const changes = [];
      const addGaze = (bone, yawPart, pitchPart) => {
        if (!bone) return;
        changes.push([bone.rotation, 'y', bone.rotation.y], [bone.rotation, 'x', bone.rotation.x]);
        bone.rotation.y += gazeYaw * yawPart;
        bone.rotation.x += gazePitch * pitchPart;
      };
      if (neck && head && neck !== head) {
        addGaze(neck, 0.4, 0.4);
        addGaze(head, 0.6, 0.6);
      } else addGaze(focusBone, 1, 1);
      clearGazePose = () => {
        changes.forEach(([rotation, axis, value]) => { rotation[axis] = value; });
        clearGazePose = () => {};
      };
    }
    playPose?.apply(play);
    // Ground the animated feet after each moving or lowered pose.
    if (normalized) {
      root.updateMatrixWorld(true);
      const feet = [footBone('left'), footBone('right')].filter(Boolean);
      if (feet.length === 2) {
        const lowestFoot = Math.min(...feet.map((bone) => bone.getWorldPosition(new THREE.Vector3()).y));
        // Keep the ankle joint 4.72 cm above the floor so the added sneaker
        // shells, whose soles sit below the ankle, make ground contact.
        normalized.position.y += seatY + 4.72 - lowestFoot;
      }
    }
    leashRig?.update({ enabled:leashes, dogs, leashDogs, cx, cy, rooms:M.rooms || [], walls:M.walls || [] });
    // Contact comes from the real Man_Walk foot joints after mixer and
    // grounding updates. The lower of the two feet is the planted foot; a
    // transition into that grounded state emits one contact per side.
    const canTrackWalk = poseName === 'walk' && activeAction === actions.walk && footBone('left') && footBone('right');
    if (!canTrackWalk) { resetFootTracking(); return { tracked: false, contact: null }; }
    root.updateMatrixWorld(true);
    const positions = {
      left: footBone('left').getWorldPosition(new THREE.Vector3()),
      right: footBone('right').getWorldPosition(new THREE.Vector3())
    };
    const lowest = Math.min(positions.left.y, positions.right.y);
    const contacts = [];
    for (const side of ['left', 'right']) {
      const state = footState[side];
      const height = positions[side].y - lowest;
      const planted = height <= 0.35;
      if (planted && state && !state.planted) {
        const center = footCenter(side);
        if (center) contacts.push({ side, height, center });
      }
      footState[side] = { planted };
    }
    const touchdown = contacts.sort((a, b) => a.height - b.height)[0];
    const contact = touchdown ? { side: touchdown.side, x: touchdown.center.x, z: touchdown.center.z } : null;
    return { tracked: true, contact };
  }

  function hide() {
    lastPose = { ...lastPose, visible: false };
    root.visible = false;
    leashRig?.hide();
    resetFootTracking();
  }

  const api = { root, load, update, hide, get playHand(){return root.visible?playPose?.palm:null;} };
  return api;
}
