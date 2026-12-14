import { createNav } from './fpv_nav.js';
import { findPath } from './fpv_path.js';

// XR locomotion uses the apartment's centimetre plan and a metre-scaled rig.
export function createXRMovement({ THREE, renderer, scene, rig, M, cx, cy,
  getFurniture = () => [], getDogBrain = () => null, walkDoors, getTVScreen = () => null }) {
  const nav = createNav(M, getFurniture);
  const raycaster = new THREE.Raycaster();
  const marker = new THREE.Mesh(new THREE.RingGeometry(9, 14, 28), new THREE.MeshBasicMaterial({ color: 0x6ce6ff, side: THREE.DoubleSide, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);
  const arcGeometry = new THREE.BufferGeometry();
  const arcPositions = new Float32Array(61 * 3);
  arcGeometry.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const arc = new THREE.Line(arcGeometry, new THREE.LineBasicMaterial({ color: 0x6ce6ff }));
  arc.visible = false;
  scene.add(arc);
  const head = new THREE.Vector3(), headStart = new THREE.Vector3(), temp = new THREE.Vector3();
  const point = { x: 0, y: 0 };
  let session = null, referenceSpace = null, yaw = 0, calibrated = false;
  let lastTurn = false, selectedSeat = null, dogLast = new Set(), teleport = null;

  function headOffset(angle = yaw) {
    const dx = head.x - headStart.x, dz = head.z - headStart.z;
    const c = Math.cos(angle), s = Math.sin(angle);
    return { x: (dx * c - dz * s) * 100, z: (dx * s + dz * c) * 100 };
  }
  function worldHeadOffset(angle = yaw) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return { x: (head.x * c - head.z * s) * 100, z: (head.x * s + head.z * c) * 100 };
  }
  function applyRig() {
    const offset = worldHeadOffset();
    rig.position.set(point.x - cx - offset.x, selectedSeat ? 110 - head.y * 100 : 0, point.y - cy - offset.z);
    rig.rotation.set(0, -yaw, 0);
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
  function rayFrom(space, frame) {
    const pose = frame?.getPose(space, referenceSpace);
    if (!pose) return null;
    const t = pose.transform;
    const o = new THREE.Vector3(t.position.x, t.position.y, t.position.z);
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(new THREE.Quaternion(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w)).normalize();
    return {
      origin: new THREE.Vector3(rig.position.x + (o.x * Math.cos(yaw) - o.z * Math.sin(yaw)) * 100, rig.position.y + o.y * 100, rig.position.z + (o.x * Math.sin(yaw) + o.z * Math.cos(yaw)) * 100),
      direction: new THREE.Vector3(d.x * Math.cos(yaw) - d.z * Math.sin(yaw), d.y, d.x * Math.sin(yaw) + d.z * Math.cos(yaw))
    };
  }
  function ballistic(ray, draw = false) {
    if (!ray) return null;
    const speed = 520, gravity = 980, step = 0.035;
    const velocity = ray.direction.clone().multiplyScalar(speed);
    const start = ray.origin.clone().add(new THREE.Vector3(cx, 0, cy));
    let prev = start, count = 0, landing = null;
    for (let t = step; t <= 2.1 && count < 61; t += step) {
      const cur = start.clone().addScaledVector(velocity, t); cur.y -= gravity * t * t / 2;
      if (draw) { arcPositions[count * 3] = cur.x - cx; arcPositions[count * 3 + 1] = cur.y; arcPositions[count * 3 + 2] = cur.z - cy; count++; }
      if (cur.y <= 0 && prev.y > 0) {
        const k = prev.y / (prev.y - cur.y);
        landing = { x: prev.x + (cur.x - prev.x) * k, y: prev.z + (cur.z - prev.z) * k };
        break;
      }
      prev = cur;
    }
    if (draw) {
      arcGeometry.setDrawRange(0, count);
      arcGeometry.attributes.position.needsUpdate = true;
      arcGeometry.computeBoundingSphere();
      arc.visible = count > 1;
    }
    return landing;
  }
  function showTarget(target) {
    if (!target || !nav.free(target.x, target.y)) { marker.visible = false; teleport = null; return; }
    teleport = target;
    marker.position.set(target.x - cx, 2, target.y - cy);
    marker.visible = true;
  }
  function moveTo(target) {
    if (!target || !nav.free(target.x, target.y)) return false;
    const path = findPath(nav, point, target);
    const sameCell = Math.round(point.x / 8) === Math.round(target.x / 8) && Math.round(point.y / 8) === Math.round(target.y / 8);
    if (!path.length && !sameCell) return false;
    point.x = target.x; point.y = target.y;
    selectedSeat = target.seat || null;
    marker.visible = false; arc.visible = false; teleport = null;
    applyRig();
    return true;
  }
  function handleSelect(input, frame) {
    if (selectedSeat) { selectedSeat = null; applyRig(); return; }
    const ray = rayFrom(input.targetRaySpace, frame);
    if (!ray) return;
    raycaster.set(ray.origin, ray.direction);
    raycaster.far = 500;
    const hit = raycaster.intersectObjects(scene.children, true).find(h => h.object !== marker && h.object !== arc && h.object.visible);
    const obj = hit?.object;
    let id = null;
    for (let parent = obj; parent && !id; parent = parent.parent) id = parent.userData?.id;
    const item = id && (getFurniture() || []).find(f => f.id === id);
    if (item && /sofa|chair|bed|daybed|futon/.test(item.category || '')) {
      const a = Number(item.angle) || 0, c = Math.cos(a), s = Math.sin(a);
      const candidates = [[-1,0],[1,0],[0,-1],[0,1]].map(([dx,dy]) => ({
        x:item.x + (dx * (item.w / 2 + 38) * c - dy * (item.d / 2 + 38) * s),
        y:item.y + (dx * (item.w / 2 + 38) * s + dy * (item.d / 2 + 38) * c), seat:item
      })).filter(p => nav.free(p.x,p.y));
      candidates.sort((a,b) => Math.hypot(a.x-point.x,a.y-point.y)-Math.hypot(b.x-point.x,b.y-point.y));
      if (candidates[0]) moveTo(candidates[0]);
      return;
    }
    const screen = getTVScreen?.();
    let onScreen = false;
    for (let parent = obj; parent; parent = parent.parent) if (parent === screen) { onScreen = true; break; }
    if (screen && onScreen) {
      screen.updateWorldMatrix(true, false);
      const center = screen.getWorldPosition(temp);
      const targetX = center.x + cx, targetY = center.z + cy;
      if (Math.hypot(targetX-point.x,targetY-point.y) <= 300) {
        selectedSeat = { tv: true };
        yaw = Math.atan2(targetX-point.x, point.y-targetY);
      }
      applyRig();
      return;
    }
    const windows = (M.openings || []).filter(o => o.type === 'window').map(o => ({
        x:o.x0 + (o.x1-o.x0)*.27, y:(o.y0+o.y1)/2 + 80
      })).filter(p => nav.free(p.x,p.y) && Math.hypot(p.x-point.x,p.y-point.y) <= 240);
    const planar = Math.hypot(ray.direction.x, ray.direction.z) || 1;
    const window = windows.map(p => {
      const dx = p.x-point.x, dy = p.y-point.y, distance = Math.hypot(dx,dy);
      return { ...p, score:(dx*ray.direction.x + dy*ray.direction.z)/(distance*planar) };
    }).filter(p => p.score > .75).sort((a,b) => b.score-a.score)[0];
    if (window) {
      const from = { x:point.x, y:point.y };
      if (moveTo(window)) yaw = Math.atan2(window.x-from.x, from.y-window.y);
      applyRig();
    }
  }
  function onSelect(event) {
    const input = event.inputSource;
    if (!input) return;
    if (input.targetRayMode === 'transient-pointer' || input.handedness === 'right') {
      const target = ballistic(rayFrom(input.targetRaySpace, event.frame));
      if (target && nav.free(target.x, target.y)) moveTo(target);
    } else if (input.targetRayMode === 'tracked-pointer' && input.handedness === 'left') handleSelect(input, event.frame);
  }
  function resetInputs() { lastTurn = false; marker.visible = false; arc.visible = false; teleport = null; }
  function start(value) {
    if (!value) throw new TypeError('XR session is required');
    end(); session = value; calibrated = false;
    nav.refresh();
    referenceSpace = renderer.xr.getReferenceSpace();
    if (!referenceSpace) throw new Error('XR reference space is unavailable');
    const features = value.enabledFeatures;
    if (features && !(features.has?.('local-floor') || features.includes?.('local-floor'))) throw new Error('XR local-floor is required');
    value.addEventListener('select', onSelect);
    scene.add(marker, arc);
    walkDoors?.reset?.(); resetInputs();
  }
  function update(dt = 0, frame = null) {
    if (!session || !poseFromFrame(frame)) return;
    const delta = Math.max(0, Math.min(.1, Number(dt) || 0));
    const sources = [...session.inputSources];
    let turn = 0, moveX = 0, moveY = 0, moved = false;
    for (const input of sources) {
      const gp = input.gamepad;
      if (!gp) continue;
      const axes = gp.axes || [];
      const tx = axes.length >= 4 ? axes[2] : 0;
      if (Math.abs(tx) > Math.abs(turn)) turn = tx;
      if (input.targetRayMode === 'tracked-pointer' && input.handedness === 'right') {
        const pressed = !!gp.buttons?.[0]?.pressed;
        const ray = rayFrom(input.targetRaySpace, frame);
        const target = ballistic(ray, pressed);
        if (pressed) showTarget(target); else { arc.visible = false; marker.visible = false; teleport = null; }
      }
      moveX += axes[0] || 0; moveY += axes[1] || 0;
    }
    turn = Math.max(-1, Math.min(1, turn));
    if (Math.abs(turn) > .72 && !lastTurn) {
      const old = yaw;
      yaw += Math.sign(turn) * Math.PI / 6;
      if (!nav.free(point.x, point.y)) yaw = old;
      moved = true;
    }
    lastTurn = Math.abs(turn) > .72;
    moveX = Math.max(-1, Math.min(1, moveX)); moveY = Math.max(-1, Math.min(1, moveY));
    if (Math.hypot(moveX, moveY) > .2 && delta > 0) {
      const speed = 150 * delta;
      const dx = (Math.sin(yaw) * -moveY + Math.cos(yaw) * moveX) * speed;
      const dy = (-Math.cos(yaw) * -moveY + Math.sin(yaw) * moveX) * speed;
      const next = nav.move(point, dx, dy);
      if (next) { point.x = next.x; point.y = next.y; moved = true; }
    }
    // Apply headset translation through collision sampling, without adding the same delta twice.
    const offset = headOffset();
    if (Math.hypot(offset.x, offset.z) > .5) {
      const next = nav.move(point, offset.x, offset.z);
      if (next) { point.x = next.x; point.y = next.y; headStart.copy(head); moved = true; }
    }
    if (moved) applyRig();
    const player = { x: point.x, y: point.y };
    walkDoors?.update(player, delta);
    const brain = getDogBrain?.();
    if (brain?.poses) {
      const near = new Set();
      for (const dog of brain.poses) {
        if (Math.hypot(player.x-dog.x, player.y-dog.y) < 210) {
          near.add(dog.id);
          brain.setChaseTarget?.(dog.id, { x:player.x, y:player.y });
        }
      }
      for (const id of dogLast) if (!near.has(id)) brain.clearChaseTarget?.(id);
      dogLast = near;
    }
  }
  function end() {
    if (session) session.removeEventListener('select', onSelect);
    const brain = getDogBrain?.();
    for (const id of dogLast) brain?.clearChaseTarget?.(id);
    session = null; referenceSpace = null; selectedSeat = null; calibrated = false; dogLast.clear();
    resetInputs(); walkDoors?.reset?.();
    marker.parent?.remove(marker); arc.parent?.remove(arc);
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
  }
  return { start, update, end };
}
