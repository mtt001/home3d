/**
 * Load and pose the human avatar used by the home plan.
 * Coordinates are centimetres, +Y is up, and yaw zero faces local -Z.
 */
export function createAvatar({ THREE, scene, onError } = {}) {
  const root = new THREE.Group();
  root.name = 'avatar-rig';
  root.visible = false;
  scene.add(root);

  let loadPromise = null;
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let bones = {};
  let loaded = false;
  let lastPose = {};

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
    const hips = findBone([/hips|pelvis|root/i]);
    const spine = findBone([/spine/i]);
    const upperLegs = Object.entries(bones).filter(([name]) => /upleg|thigh|upper.?leg/i.test(name)).map(([, bone]) => bone);
    const lowerLegs = Object.entries(bones).filter(([name]) => /leg|calf|shin/i.test(name) && !/upleg|thigh|upper.?leg/i.test(name)).map(([, bone]) => bone);
    if (!hips && !spine && !upperLegs.length) return;

    if (hips) hips.position.y = 0;
    if (spine) spine.rotation.x = 0;
    for (const bone of [...upperLegs, ...lowerLegs]) bone.rotation.x = 0;
    if (!crouched && !seated) return;

    const bend = seated ? 1.15 : 0.68;
    if (hips) hips.position.y -= seated ? 0.28 : 0.16;
    if (spine) spine.rotation.x = seated ? -0.08 : -0.10;
    upperLegs.forEach((bone) => { bone.rotation.x = bend; });
    lowerLegs.forEach((bone) => { bone.rotation.x = seated ? -1.30 : -0.95; });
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
          const bounds = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          bounds.getSize(size);
          bounds.getCenter(center);
          if (!(size.y > 0)) throw new Error('Avatar model has no measurable height');

          // Put the feet on the origin and scale adult height to 170 cm.
          const normalized = new THREE.Group();
          normalized.position.set(-center.x, -bounds.min.y, -center.z);
          model.position.add(normalized.position);
          model.position.multiplyScalar(170 / size.y);
          // Apply normalization through a parent so model transforms stay intact.
          model.position.set(-center.x * 170 / size.y, -bounds.min.y * 170 / size.y, -center.z * 170 / size.y);
          normalized.scale.setScalar(170 / size.y);
          normalized.add(model);
          root.add(normalized);

          model.traverse((node) => {
            if (node.isBone) bones[node.name.toLowerCase()] = node;
          });
          if (gltf.animations?.length) {
            mixer = new THREE.AnimationMixer(model);
            const named = gltf.animations.map((clip) => [clip.name.toLowerCase(), mixer.clipAction(clip)]);
            actions.idle = named.find(([name]) => /idle|stand|breath|rest/.test(name))?.[1];
            actions.walk = named.find(([name]) => /walk|run|locomotion/.test(name))?.[1];
            actions.sit = named.find(([name]) => /sit|seat/.test(name))?.[1];
            actions.crouch = named.find(([name]) => /crouch|squat/.test(name))?.[1];
            setAction(actions.idle ? 'idle' : Object.keys(actions).find((key) => actions[key]));
          }
          loaded = true;
          update(lastPose);
          resolve(api);
        } catch (error) { reject(error); }
      }, undefined, reject);
    })).catch((error) => { reportError(error); throw error; });
    return loadPromise;
  };

  function update({ x, z, yaw, walking, crouched, seated, visible, dt } = {}) {
    lastPose = { ...lastPose, x, z, yaw, walking, crouched, seated, visible, dt };
    if (Number.isFinite(x)) root.position.x = x;
    if (Number.isFinite(z)) root.position.z = z;
    if (Number.isFinite(yaw)) root.rotation.y = -yaw;
    if (typeof visible === 'boolean') root.visible = visible && loaded;
    if (!loaded || !root.visible) return;

    const poseName = seated && actions.sit ? 'sit' : crouched && actions.crouch ? 'crouch' : walking && actions.walk ? 'walk' : 'idle';
    setAction(poseName);
    if (mixer && Number.isFinite(dt) && dt > 0) mixer.update(Math.min(dt, 0.1));
    if (!actions.sit || !seated) applyFallbackPose({ seated: Boolean(seated && !actions.sit), crouched: Boolean(crouched && !actions.crouch) });
  }

  function hide() {
    root.visible = false;
  }

  const api = { load, update, hide };
  return api;
}
