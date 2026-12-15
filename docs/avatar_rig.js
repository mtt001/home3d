import { attachAvatarOutfit } from './avatar_outfit.js';
import { createAvatarLeashes } from './avatar_leashes.js';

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

  function update({ x, z, yaw, walking, walkDistance, crouched, seated, visible, dt, dogs = [], leashDogs = dogs, cx = 0, cy = 0, seatOffset = 0, leashes = false, greet = false, time = 0 } = {}) {
    lastPose = { ...lastPose, x, z, yaw, walking, walkDistance, crouched, seated, visible, dt, dogs, leashDogs, cx, cy, seatOffset, leashes };
    if (Number.isFinite(x)) root.position.x = x;
    if (Number.isFinite(z)) root.position.z = z;
    const seatY = Number.isFinite(seatOffset) ? seatOffset : 0;
    root.position.y = seated ? seatY : 0;
    if (Number.isFinite(yaw)) root.rotation.y = -yaw;
    if (typeof visible === 'boolean') root.visible = visible && loaded;
    if (!loaded || !root.visible) { resetFootTracking(); leashRig?.hide(); return { tracked: false, contact: null }; }

    const poseName = seated && actions.sit ? 'sit' : crouched && actions.crouch ? 'crouch' : walking && (actions.walk || actions.run) ? (actions.walk ? 'walk' : 'run') : 'idle';
    setAction(poseName);
    clearGazePose();
    clearFallbackPose();
    if (mixer && Number.isFinite(dt) && dt > 0) mixer.update(Math.min(dt, 0.1));
    // One full walk cycle spans two steps. Drive the clip from travelled
    // distance so speed changes and seeking keep the feet in phase.
    if (mixer && activeAction===actions.walk && Number.isFinite(walkDistance)) {
      const duration=activeAction.getClip().duration;
      if(duration>0){activeAction.time=(walkDistance/130%1)*duration;mixer.update(0);}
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

  const api = { root, load, update, hide };
  return api;
}
