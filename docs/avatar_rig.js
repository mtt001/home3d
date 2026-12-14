/**
 * Load and pose the human avatar used by the home plan.
 * Coordinates are centimetres, +Y is up, and yaw zero faces local -Z.
 */
export function createAvatar({ THREE, scene, onError } = {}) {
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
    const bend = seated ? 1.15 : -0.68;
    const changes = [];
    const add = (bone, property, axis, delta) => {
      if (!bone) return;
      const target = property === 'position' ? bone.position : bone.rotation;
      changes.push([target, axis, target[axis]]);
      target[axis] += delta;
    };
    // Joint rotations create the lowered pose; scale converts centimetres to
    // the source GLTF's local units for the pelvis offset.
    add(hips, 'position', 'y', -(seated ? 48 : 30) / avatarScale);
    add(spine, 'rotation', 'x', seated ? -0.12 : -0.16);
    upperLegs.slice(0, 2).forEach((bone) => add(bone, 'rotation', 'x', bend));
    lowerLegs.slice(0, 2).forEach((bone) => add(bone, 'rotation', 'x', seated ? -1.45 : 1.35));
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

  function update({ x, z, yaw, walking, crouched, seated, visible, dt } = {}) {
    lastPose = { ...lastPose, x, z, yaw, walking, crouched, seated, visible, dt };
    if (Number.isFinite(x)) root.position.x = x;
    if (Number.isFinite(z)) root.position.z = z;
    if (Number.isFinite(yaw)) root.rotation.y = -yaw;
    if (typeof visible === 'boolean') root.visible = visible && loaded;
    if (!loaded || !root.visible) return;

    const poseName = seated && actions.sit ? 'sit' : crouched && actions.crouch ? 'crouch' : walking && (actions.walk || actions.run) ? (actions.walk ? 'walk' : 'run') : 'idle';
    setAction(poseName);
    clearFallbackPose();
    if (mixer && Number.isFinite(dt) && dt > 0) mixer.update(Math.min(dt, 0.1));
    const seatedAnimation = Boolean(seated && actions.sit);
    if ((crouched || seated) && !seatedAnimation) {
      applyFallbackPose({ seated: Boolean(seated), crouched: Boolean(crouched && !seated) });
    }
    // Ground the animated feet after each moving or lowered pose.
    if (normalized) {
      root.updateMatrixWorld(true);
      const feet = Object.entries(bones).filter(([name]) => /foot/i.test(name)).map(([, bone]) => bone);
      if (feet.length >= 2) {
        const lowestFoot = Math.min(...feet.slice(0, 2).map((bone) => bone.getWorldPosition(new THREE.Vector3()).y));
        normalized.position.y += (2 - lowestFoot) / avatarScale;
      }
    }
  }

  function hide() {
    lastPose = { ...lastPose, visible: false };
    root.visible = false;
  }

  const api = { root, load, update, hide };
  return api;
}
