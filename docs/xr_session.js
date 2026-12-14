export function createXRSession({THREE, renderer, scene, camera, controls, createXRMovement,
  M, cx, cy, getFurniture, getDogBrain, walkDoors, getTVScreen, toast = () => {}, getFarObjects = () => []}) {
  const button = document.getElementById('bvr');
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
  let entering = false;
  let generation = 0;
  let presentation = false;
  let priorXrEnabled = renderer.xr.enabled;
  const xr = globalThis.navigator?.xr;
  // Start capability detection before the user clicks; never await it on the gesture path.
  let support = xr ? Promise.resolve().then(() => xr.isSessionSupported('immersive-vr')).catch(() => false) : Promise.resolve(false);
  let supported = null;
  support.then(value => { supported = value; });

  async function setPresentation(active) {
    if (presentation === active) return;
    presentation = active;
    const objects = [...new Set(getFarObjects() || [])].filter(Boolean);
    if (active) {
      saved = {shadows:renderer.shadowMap.enabled, controlsEnabled:controls.enabled,
        xrEnabled:priorXrEnabled, objects:objects.map(object => [object, object.visible])};
      renderer.shadowMap.enabled = false;
      controls.enabled = false;
      for (const [object] of saved.objects) object.visible = false;
      await movement.start(session);
    } else if (saved) {
      movement.end();
      renderer.shadowMap.enabled = saved.shadows;
      renderer.xr.enabled = saved.xrEnabled;
      controls.enabled = saved.controlsEnabled;
      for (const [object, visible] of saved.objects) object.visible = visible;
      saved = null;
    }
    button?.setAttribute('aria-pressed', String(active));
  }

  function endSession(endedSession) {
    if (session !== endedSession) return;
    session = null;
    generation++;
    setPresentation(false);
    if (!saved) renderer.xr.enabled = priorXrEnabled;
  }

  async function enter() {
    if (entering || session) return;
    if (!xr || supported === false) { toast('此裝置不支援 VR'); return; }
    entering = true;
    const entry = ++generation;
    const previousXR = renderer.xr.enabled;
    priorXrEnabled = previousXR;
    let next;
    try {
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local-floor');
      renderer.xr.setFramebufferScaleFactor(0.7);
      // This is the first await after the click handler, preserving transient user activation.
      next = await xr.requestSession('immersive-vr', {
        requiredFeatures:['local-floor'], optionalFeatures:['hand-tracking']
      });
      if (entry !== generation) { await next.end().catch(() => {}); return; }
      session = next;
      next.addEventListener('end', () => endSession(next), {once:true});
      await renderer.xr.setSession(next);
      if (entry !== generation || session !== next || next.ended) {
        endSession(next);
        return;
      }
      await setPresentation(true);
    } catch (error) {
      if (next) {
        if (session === next) endSession(next);
        await next.end().catch(() => {});
      }
      else if (entry === generation) renderer.xr.enabled = previousXR;
      // Permission denial is a normal user choice, not a console error.
      if (error?.name === 'NotSupportedError') toast('此裝置不支援 VR');
      else toast(error?.name === 'NotAllowedError' ? '已取消 VR 權限' : '無法啟動 VR，請確認裝置與瀏覽器支援');
    } finally {
      entering = false;
    }
  }

  return {
    enter,
    update(dt, frame) { if (presentation && session && frame) movement.update(dt, frame); },
    getCamera() { return xrCamera; },
    isPresenting() { return presentation && Boolean(session); }
  };
}
