export function createXRSession({THREE, renderer, scene, camera, controls, createXRMovement,
  M, cx, cy, getFurniture, getDogBrain, walkDoors, getTVScreen}) {
  const button = document.getElementById('bvr');
  const toast = message => {
    const el = document.getElementById('toast');
    if (el) { el.textContent = message; el.style.opacity = 1; clearTimeout(el._h); el._h = setTimeout(() => { el.style.opacity = 0; }, 2500); }
  };
  const rig = new THREE.Group();
  rig.name = 'xrMetreRig';
  rig.scale.setScalar(100);
  scene.add(rig);
  const xrCamera = new THREE.PerspectiveCamera(70, 1, 0.025, 80);
  xrCamera.name = 'xrMetreCamera';
  rig.add(xrCamera);
  const movement = createXRMovement({THREE, renderer, scene, rig, camera:xrCamera, M, cx, cy,
    getFurniture, getDogBrain, walkDoors, getTVScreen});
  let session = null;
  let saved = null;

  function restore() {
    if (!saved) return;
    movement.end();
    renderer.shadowMap.enabled = saved.shadows;
    renderer.xr.enabled = saved.xrEnabled;
    controls.enabled = saved.controlsEnabled;
    saved = null;
    session = null;
    button?.setAttribute('aria-pressed', 'false');
  }

  async function enter() {
    if (session) return;
    const xr = globalThis.navigator?.xr;
    if (!xr || !(await xr.isSessionSupported('immersive-vr').catch(() => false))) {
      toast('此裝置不支援 VR');
      return;
    }
    saved = {shadows:renderer.shadowMap.enabled, controlsEnabled:controls.enabled,
      xrEnabled:renderer.xr.enabled};
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    renderer.xr.setFramebufferScaleFactor(0.7);
    renderer.shadowMap.enabled = false;
    controls.enabled = false;
    try {
      const next = await xr.requestSession('immersive-vr', {
        requiredFeatures:['local-floor'], optionalFeatures:['hand-tracking']
      });
      session = next;
      await renderer.xr.setSession(next);
      movement.start(next);
      button?.setAttribute('aria-pressed', 'true');
      next.addEventListener('end', restore, {once:true});
    } catch (error) {
      if (session) await session.end().catch(() => {});
      restore();
      throw error;
    }
  }

  return {
    enter,
    update(dt, frame) { if (session && frame) movement.update(dt, frame); },
    getCamera() { return xrCamera; },
    isPresenting() { return Boolean(session); }
  };
}
