import { createNav } from './fpv_nav.js';
import { createInput } from './fpv_input.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export function createFPV({THREE, M, cx, cy, camera, controls, canvas, host, getFurniture, onActiveChange = () => {}}) {
  const nav = createNav(M, getFurniture);
  let active = false, point = null, yaw = 0, pitch = 0, saved = null;
  const input = createInput({
    canvas, host,
    onExit:() => setActive(false),
    onLook:(deltaYaw, deltaPitch) => {
      yaw += deltaYaw;
      pitch = clamp(pitch + deltaPitch, -Math.PI * 0.42, Math.PI * 0.42);
    },
    onTap:() => {},
    onManual:() => {}
  });

  function aim() {
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, -yaw, 0, 'YXZ');
  }

  function setActive(next) {
    next = !!next;
    if (next === active) return active;
    if (next) {
      nav.refresh();
      point = nav.spawn();
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
      saved = {
        position:camera.position.clone(), quaternion:camera.quaternion.clone(), up:camera.up.clone(),
        target:controls.target.clone(), enabled:controls.enabled, autoRotate:controls.autoRotate,
        fov:camera.fov, near:camera.near, zoom:camera.zoom, rotationOrder:camera.rotation.order
      };
      yaw = point.yaw || 0; pitch = 0;
      controls.autoRotate = false;
      controls.enabled = false;
      camera.fov = 73;
      camera.near = 2;
      camera.updateProjectionMatrix();
      input.setActive(true);
      active = true;
      aim();
      camera.position.set(point.x - cx, 160, point.y - cy);
      onActiveChange(true);
      return true;
    }
    input.setActive(false);
    active = false;
    if (saved) {
      camera.position.copy(saved.position);
      camera.up.copy(saved.up);
      camera.fov = saved.fov; camera.near = saved.near; camera.zoom = saved.zoom;
      camera.rotation.order = saved.rotationOrder;
      controls.target.copy(saved.target);
      controls.autoRotate = saved.autoRotate;
      controls.enabled = saved.enabled;
      camera.updateProjectionMatrix();
      controls.update();
      camera.quaternion.copy(saved.quaternion);
    }
    saved = null;
    point = null;
    onActiveChange(false);
    return false;
  }

  function update(dt) {
    if (!active) return;
    const {forward, right} = input.read();
    const length = Math.hypot(forward, right);
    if (length > 0) {
      const f = forward / Math.max(1, length), r = right / Math.max(1, length);
      const distance = 150 * Math.min(0.05, Math.max(0, dt));
      const dx = (Math.sin(yaw) * f + Math.cos(yaw) * r) * distance;
      const dy = (-Math.cos(yaw) * f + Math.sin(yaw) * r) * distance;
      const moved = nav.move(point, dx, dy);
      if (moved && nav.free(moved.x, moved.y)) point = moved;
    }
    aim();
    camera.position.set(point.x - cx, 160, point.y - cy);
  }

  return {get active() { return active; }, setActive, update, refresh:() => nav.refresh()};
}
