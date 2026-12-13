/**
 * Lively, editable dog props for the home3d plan.
 *
 * Coordinates: model dimensions and pose.x/pose.y use the plan's existing
 * units (centimetres). pose.heading is radians, with 0 facing +plan-x and
 * positive heading turning toward +plan-y. pose.speed is plan units/second.
 * pose.state is walk, rest, eat, chase, or idle. pose.phase is a continuous
 * animation phase in radians; callers should advance it without wrapping.
 * update() maps plan y to Three.js +z and heading to the matching -y rotation.
 * For layout editing, omit pose or use state:'idle'; the root remains at its
 * current transform. Supplying x/y/heading places and turns the root.
 */
export function makeDogRig(THREE, item = {}) {
  const w = Number(item.w) || 24;
  const length = Number(item.d) || 58;
  const h = Number(item.h) || 42;
  const coat = item.coat === 'tan' ? 0xc8955a : 0x8a5a33;
  const cream = 0xf7f4ee;

  const root = new THREE.Group();
  root.name = `dog-rig-${item.id || item.name || 'dog'}`;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const head = new THREE.Group(); head.name = 'head'; body.add(head);
  const tail = new THREE.Group(); tail.name = 'tail'; body.add(tail);

  const material = (color, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness });
  const fur = material(cream), patch = material(coat), eyeMat = material(0x24201d, 0.45), noseMat = material(0x211d1b, 0.38);
  const sphere = (parent, name, colorMat, x, y, z, sx, sy, sz) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), colorMat);
    mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const capsuleLeg = (parent, name, x, z) => {
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(x, h * 0.34, z); parent.add(pivot);
    sphere(pivot, `${name}-upper`, fur, 0, -h * 0.105, 0, w * 0.095, h * 0.17, w * 0.095);
    sphere(pivot, `${name}-paw`, fur, w * 0.025, -h * 0.22, w * 0.015, w * 0.105, h * 0.055, w * 0.105);
    return pivot;
  };

  // The original cream terrier silhouette, with the tan saddle / brown face accents.
  sphere(body, 'torso', fur, -length * 0.035, h * 0.53, 0, length * 0.34, h * 0.235, w * 0.39);
  if (item.coat === 'tan') sphere(body, 'tan-saddle', patch, -length * 0.055, h * 0.70, 0, length * 0.23, h * 0.10, w * 0.32);
  else sphere(body, 'brown-shoulder-patch', patch, length * 0.20, h * 0.67, w * 0.12, length * 0.12, h * 0.17, w * 0.22);

  // Front of the dog points along local +X; all facial pieces follow that axis.
  head.position.set(length * 0.25, h * 0.70, 0);
  sphere(head, 'head-shape', fur, length * 0.055, h * 0.105, 0, length * 0.18, h * 0.18, w * 0.30);
  sphere(head, 'muzzle', fur, length * 0.205, h * 0.045, 0, length * 0.12, h * 0.075, w * 0.17);
  sphere(head, 'nose', noseMat, length * 0.315, h * 0.055, 0, w * 0.055, h * 0.055, w * 0.09);
  for (const side of [-1, 1]) {
    sphere(head, `ear-${side}`, patch, length * 0.005, h * 0.23, side * w * 0.225, length * 0.075, h * 0.12, w * 0.105);
    sphere(head, `eye-${side}`, eyeMat, length * 0.12, h * 0.14, side * w * 0.235, w * 0.035, w * 0.035, w * 0.035);
  }
  if (item.coat !== 'tan') sphere(head, 'brown-face-mark', patch, length * 0.16, h * 0.18, -w * 0.10, length * 0.095, h * 0.10, w * 0.12);

  const legs = [
    capsuleLeg(body, 'front-near-leg', length * 0.20, -w * 0.22),
    capsuleLeg(body, 'front-far-leg', length * 0.20, w * 0.22),
    capsuleLeg(body, 'rear-near-leg', -length * 0.27, -w * 0.22),
    capsuleLeg(body, 'rear-far-leg', -length * 0.27, w * 0.22),
  ];
  tail.position.set(-length * 0.34, h * 0.63, 0);
  sphere(tail, 'tail-stem', fur, -length * 0.075, h * 0.10, 0, length * 0.12, h * 0.055, w * 0.065);
  sphere(tail, 'tail-tip', patch, -length * 0.16, h * 0.13, 0, w * 0.075, w * 0.075, w * 0.075);

  let elapsedPhase = 0;
  const update = (dtSeconds = 0, pose = {}) => {
    const dt = Number.isFinite(dtSeconds) ? Math.max(0, dtSeconds) : 0;
    const state = ['walk', 'rest', 'eat', 'chase', 'idle'].includes(pose.state) ? pose.state : 'idle';
    const speed = Number.isFinite(pose.speed) ? Math.max(0, pose.speed) : 0;
    elapsedPhase = Number.isFinite(pose.phase)
      ? pose.phase
      : elapsedPhase + dt * (speed > 0 ? speed * (state === 'chase' ? 4.2 : 3.2) : 1.5);
    const phase = elapsedPhase;
    if (Number.isFinite(pose.x)) root.position.x = pose.x;
    if (Number.isFinite(pose.y)) root.position.z = pose.y;
    if (Number.isFinite(pose.heading)) root.rotation.y = -pose.heading;

    const moving = state === 'walk' || state === 'chase';
    const gait = phase; // pose.phase is already in radians; do not scale its angle.
    const stride = Math.min(1.35, Math.max(0.42, speed / (state === 'chase' ? 72 : 56)));
    const amplitude = (state === 'chase' ? 0.50 : 0.36) * stride;
    legs.forEach((leg, index) => {
      const offset = index < 2 ? (index % 2) * Math.PI : Math.PI + (index % 2) * Math.PI;
      const swing = Math.sin(gait + offset);
      leg.rotation.z = moving ? swing * amplitude : 0;
      if (state === 'rest') leg.rotation.z = index < 2 ? -0.85 : 0.72;
    });
    const restingDrop = state === 'rest' ? h * 0.11 : 0;
    body.position.y = restingDrop ? -restingDrop : moving ? Math.abs(Math.sin(gait * 2)) * h * (state === 'chase' ? 0.028 : 0.015) : 0;
    root.position.y = restingDrop;
    body.rotation.z = state === 'chase' ? -0.07 : 0;
    head.rotation.z = state === 'eat' ? 0.42 : state === 'rest' ? 0.10 : moving ? Math.sin(gait) * 0.035 : 0;
    if (state === 'eat') head.position.y = h * 0.58;
    else head.position.y = h * 0.70;
    tail.rotation.z = moving ? Math.sin(gait) * (state === 'chase' ? 0.28 : 0.22) : state === 'rest' ? 0.04 : Math.sin(phase * 2.1) * 0.28;
    tail.rotation.x = Math.sin(phase * 2.7) * (state === 'rest' ? 0.06 : 0.20);
  };
  root.userData.update = update;
  return { root, update };
}
