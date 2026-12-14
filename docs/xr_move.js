import { createNav } from './fpv_nav.js';
import { findPath } from './fpv_path.js';

// XR locomotion lives in the existing centimetre plan; the rig converts metres
// from the tracked head into the centred, centimetre-sized Three.js world.
export function createXRMovement({ THREE, renderer, scene, rig, camera, M, cx, cy,
  getFurniture = () => [], getDogBrain = () => null, walkDoors, getTVScreen = () => null }) {
  const nav = createNav(M, getFurniture);
  const raycaster = new THREE.Raycaster();
  const marker = new THREE.Mesh(new THREE.RingGeometry(9, 14, 28), new THREE.MeshBasicMaterial({ color: 0x6ce6ff, side: THREE.DoubleSide, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);
  const point = { x: 0, y: 0 };
  const head = new THREE.Vector3();
  const headStart = new THREE.Vector3();
  const temp = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  let session = null, referenceSpace = null, yaw = 0, calibrated = false;
  let lastTurn = 0, triggerWasDown = false, selectWasDown = false, teleport = null;
  let selectedSeat = null, headHeight = 160, dogLast = null;
  const disposable = [];

  function applyRig() {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const ox = head.x - headStart.x, oz = head.z - headStart.z;
    const hx = (ox * c + oz * s) * 100, hz = (-ox * s + oz * c) * 100;
    rig.position.set(point.x - cx - hx, 160 - headHeight, point.y - cy - hz);
    rig.rotation.set(0, yaw, 0);
  }
  function poseFromFrame(frame) {
    const pose = frame?.getViewerPose(referenceSpace);
    if (!pose) return false;
    const p = pose.transform.position;
    head.set(p.x, p.y, p.z);
    if (!calibrated) {
      headStart.copy(head);
      const spawn = nav.spawn();
      point.x = spawn.x; point.y = spawn.y; yaw = spawn.yaw;
      calibrated = true;
      applyRig();
    }
    return true;
  }
  function freeTeleport(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !nav.free(x, y)) return false;
    // findPath rejects disconnected endpoints as well as obstructed segments.
    return findPath(nav, point, { x, y }).length > 0 || Math.hypot(x - point.x, y - point.y) < 10;
  }
  function rayFrom(targetRaySpace, frame) {
    const pose = frame?.getPose(targetRaySpace, referenceSpace);
    if (!pose) return null;
    const t = pose.transform;
    const o = new THREE.Vector3(t.position.x, t.position.y, t.position.z);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w)).normalize();
    // Convert reference-space metre ray into plan-centimetre coordinates.
    const origin = new THREE.Vector3(rig.position.x + (o.x * Math.cos(yaw) + o.z * Math.sin(yaw)) * 100, rig.position.y + o.y * 100, rig.position.z + (-o.x * Math.sin(yaw) + o.z * Math.cos(yaw)) * 100);
    const direction = new THREE.Vector3(d.x * Math.cos(yaw) + d.z * Math.sin(yaw), d.y, -d.x * Math.sin(yaw) + d.z * Math.cos(yaw));
    return { origin, direction };
  }
  function ballistic(ray) {
    if (!ray) return null;
    const speed = 520, gravity = 980, step = 0.035;
    const v = ray.direction.clone().multiplyScalar(speed);
    const start = ray.origin.clone().add(new THREE.Vector3(cx, 0, cy));
    let prev = start;
    for (let t = step; t <= 2.1; t += step) {
      const cur = start.clone().addScaledVector(v, t); cur.y -= gravity * t * t / 2;
      if (cur.y <= 0 && prev.y > 0) {
        const k = prev.y / (prev.y - cur.y), x = prev.x + (cur.x - prev.x) * k, y = prev.z + (cur.z - prev.z) * k;
        return { x, y };
      }
      prev = cur;
    }
    return null;
  }
  function showTarget(target) {
    if (!target || !freeTeleport(target.x, target.y)) { marker.visible = false; teleport = null; return; }
    teleport = target;
    marker.position.set(target.x - cx, 2, target.y - cy);
    marker.visible = true;
  }
  function moveTo(target) {
    if (!target || !freeTeleport(target.x, target.y)) return false;
    point.x = target.x; point.y = target.y;
    selectedSeat = target.seat || null;
    if (selectedSeat) headHeight = Math.max(90, Number(selectedSeat.h) || 42) + 105;
    marker.visible = false; teleport = null; applyRig();
    return true;
  }
  function controllerRay(input, frame) {
    const space = input.targetRaySpace;
    return rayFrom(space, frame);
  }
  function aimInput(input, frame, pressed) {
    const ray = controllerRay(input, frame);
    if (!ray) return;
    const target = ballistic(ray);
    if (target) showTarget(target);
    if (pressed && teleport) moveTo(teleport);
    if (!pressed && teleport) marker.visible = true;
  }
  function aimTransient(event) {
    const ray = rayFrom(event?.inputSource?.targetRaySpace, event?.frame);
    const target = ballistic(ray);
    if (target) showTarget(target);
    if (target) moveTo(target);
  }
  function handleSelect(input, frame) {
    const ray = controllerRay(input, frame);
    if (!ray) return;
    raycaster.set(ray.origin, ray.direction);
    raycaster.far = 500;
    const hit = raycaster.intersectObjects(scene.children, true).find(h => h.object !== marker && h.object.visible);
    const obj = hit?.object;
    const item = obj?.userData?.furniture || obj?.userData?.item;
    if (item && /sofa|chair|bed|daybed|futon/.test(item.category || '')) {
      const destination = { x: item.x, y: item.y, seat: item };
      const candidates = [[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dy]) => ({ x:item.x + dx * (item.w / 2 + 38), y:item.y + dy * (item.d / 2 + 38), seat:item }));
      const goal = candidates.find(p => nav.free(p.x,p.y) && findPath(nav, point, p).length);
      if (goal) moveTo(goal);
      return;
    }
    const screen = getTVScreen?.();
    if (screen && (obj === screen || screen.children?.includes(obj))) {
      screen.updateWorldMatrix(true, false);
      const center = screen.getWorldPosition(temp);
      const normal = screen.getWorldDirection(down);
      moveTo({ x: center.x + cx + normal.x * 230, y: center.z + cy + normal.z * 230 });
      return;
    }
    // Aim at window surfaces to move to the safe interior viewing station.
    const window = (M.openings || []).find(o => o.type === 'window' && nav.free(o.x0 + (o.x1 - o.x0) * .27, (o.y0 + o.y1) / 2 + 80));
    if (window && hit) moveTo({ x: window.x0 + (window.x1 - window.x0) * .27, y: (window.y0 + window.y1) / 2 + 80 });
  }
  function resetInputs() { lastTurn = 0; triggerWasDown = false; selectWasDown = false; marker.visible = false; teleport = null; }
  function onTransient(event) { aimTransient(event); }
  function start(value) {
    if (!value) throw new TypeError('XR session is required');
    end(); session = value; calibrated = false;
    nav.refresh();
    referenceSpace = renderer.xr.getReferenceSpace();
    if (!referenceSpace) throw new Error('XR reference space is unavailable');
    const features = value.enabledFeatures;
    if (features && !(features.has?.('local-floor') || features.includes?.('local-floor'))) throw new Error('XR local-floor is required');
    value.addEventListener('select', onTransient);
    walkDoors?.reset?.(); resetInputs();
  }
  function update(dt = 0, frame = null) {
    if (!session || !poseFromFrame(frame)) return;
    const delta = Math.max(0, Math.min(.1, Number(dt) || 0));
    const sources = [...session.inputSources];
    let moved = false;
    for (const input of sources) {
      const gp = input.gamepad;
      if (!gp) continue;
      const axes = gp.axes || [];
      const turnAxis = axes.length >= 4 ? axes[2] : axes[0];
      if (Math.abs(turnAxis || 0) > .72 && !lastTurn) {
        const old = yaw; yaw += Math.sign(turnAxis) * Math.PI / 6;
        const hx = (head.x - headStart.x) * 100, hz = (head.z - headStart.z) * 100;
        const turned = {
          x: point.x + hx * (Math.cos(old) - Math.cos(yaw)) + hz * (Math.sin(old) - Math.sin(yaw)),
          y: point.y - hx * (Math.sin(old) - Math.sin(yaw)) + hz * (Math.cos(old) - Math.cos(yaw))
        };
        if (freeTeleport(turned.x, turned.y)) { point.x = turned.x; point.y = turned.y; moved = true; }
        else yaw = old;
      }
      lastTurn = Math.abs(turnAxis || 0) > .72;
      const button = gp.buttons?.[0];
      const downNow = !!button?.pressed;
      if (input.targetRayMode === 'tracked-pointer' && input.handedness === 'right') {
        aimInput(input, frame, downNow);
        if (downNow && !triggerWasDown && teleport) moved = moveTo(teleport) || moved;
        triggerWasDown = downNow;
      } else if (input.targetRayMode === 'tracked-pointer') {
        if (downNow && !selectWasDown) handleSelect(input, frame);
        selectWasDown = downNow;
      }
      const forward = -(axes[1] ?? 0), strafe = axes[0] ?? 0;
      if (Math.hypot(forward, strafe) > .2) {
        const speed = 150 * delta, dx = (Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * speed;
        const dy = (-Math.cos(yaw) * forward + Math.sin(yaw) * strafe) * speed;
        const next = nav.move(point, dx, dy);
        if (next && nav.free(next.x, next.y)) { point.x = next.x; point.y = next.y; moved = true; }
      }
    }
    // Keep all movement connectivity checked, including headset translation.
    const driftX = (head.x - headStart.x) * 100, driftY = (head.z - headStart.z) * 100;
    const tracked = { x: point.x + driftX * Math.cos(yaw) + driftY * Math.sin(yaw), y: point.y - driftX * Math.sin(yaw) + driftY * Math.cos(yaw) };
    if (freeTeleport(tracked.x, tracked.y)) { point.x = tracked.x; point.y = tracked.y; headStart.copy(head); moved = true; }
    if (moved) applyRig();
    const player = { x: point.x, y: point.y };
    walkDoors?.update(player, delta);
    const brain = getDogBrain?.();
    if (brain?.poses) {
      for (const dog of brain.poses) if (Math.hypot(player.x - dog.x, player.y - dog.y) < 210) {
        brain.setChaseTarget?.(dog.id, { x: player.x + Math.cos(delta * 2) * 58, y: player.y + Math.sin(delta * 2) * 58 });
      } else if (dogLast?.has(dog.id)) brain.clearChaseTarget?.(dog.id);
      dogLast = new Set(brain.poses.filter(d => Math.hypot(player.x-d.x, player.y-d.y) < 210).map(d => d.id));
    }
    if (selectedSeat) headHeight = Math.max(90, Number(selectedSeat.h) || 42) + 105;
  }
  function end() {
    if (session) session.removeEventListener('select', onTransient);
    session = null; referenceSpace = null; selectedSeat = null; headHeight = 160; calibrated = false;
    resetInputs(); walkDoors?.reset?.();
    for (const resource of disposable) resource.dispose?.(); disposable.length = 0;
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
  }
  return { start, update, end };
}
