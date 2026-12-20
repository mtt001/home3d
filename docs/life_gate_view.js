// The 4C gate is one mesh, including both side panels. Only suppress its
// colour in a feeding close-up looking through the front panel.
const enabled = new URLSearchParams(globalThis.location?.search).get('lifeGateView') !== 'off';
const meals = new WeakMap();

export function trackMeal(root, base) {
  if (enabled && root.parent?.isScene) meals.set(root.parent, base);
}

export function gateView(wire, front, halfWidth, height) {
  if (!enabled) return wire;
  const eye = wire.position.clone(), direction = eye.clone();
  let saved, colorWrite, depthWrite;
  wire.onBeforeRender = (_, scene, camera, geometry, material) => {
    const meal = meals.get(scene);
    if (!meal || !camera.isPerspectiveCamera) return;
    for (let part = meal; part !== scene; part = part.parent) if (!part?.visible) return;
    wire.worldToLocal(camera.getWorldPosition(eye));
    const gap = front - eye.z;
    if (gap < 0 || gap >= 24 || Math.abs(eye.x) >= halfWidth || eye.y > height || eye.y < 0) return;
    // Local +Z points from the camera through the grid towards the bowls.
    direction.set(0, 0, 1).transformDirection(wire.matrixWorld);
    if (direction.dot(camera.getWorldDirection(eye)) <= 0) return;
    if (gap <= 16 && (!material.transparent || material.depthWrite)) {
      // A ray through a grid opening leaves the original opaque material
      // active. Opacity alone cannot suppress its colour or depth writes.
      colorWrite = material.colorWrite;
      depthWrite = material.depthWrite;
      material.colorWrite = material.depthWrite = false;
    } else if (material.transparent && !material.depthWrite) {
      const u = Math.max(0, (gap - 16) / 8);
      saved = material.opacity;
      material.opacity *= u * u * (3 - 2 * u);
    }
  };
  wire.onAfterRender = (_, scene, camera, geometry, material) => {
    if (colorWrite !== undefined) {
      material.colorWrite = colorWrite;
      material.depthWrite = depthWrite;
      colorWrite = undefined;
    }
    if (saved === undefined) return;
    material.opacity = saved;
    saved = undefined;
  };
  return wire;
}
