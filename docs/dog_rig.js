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
  const isSala = item.id === '狗-2' || /沙拉|莎拉|sala|sarah/i.test(item.name || '');
  const w = Number(item.w) || (isSala ? 23 : 24);
  const length = Number(item.d) || (isSala ? 55 : 58);
  const h = Number(item.h) || 42;
  const coat = isSala ? 0xc8955a : 0xb88a62;
  const cream = 0xfaf8f2;
  const harnessColor = isSala ? 0xc6f000 : 0x003b63;

  const root = new THREE.Group();
  root.name = `dog-rig-${item.id || item.name || 'dog'}`;
  root.userData.isDog = true;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);
  const head = new THREE.Group(); head.name = 'head'; body.add(head);
  const tail = new THREE.Group(); tail.name = 'tail'; body.add(tail);

  const material = (color, roughness = 0.92) => new THREE.MeshStandardMaterial({ color, roughness });
  const fur = material(cream), patch = material(coat), harnessMat = material(harnessColor, 0.8);
  const clipMat = material(isSala ? 0xf08aa5 : 0x24364a, 0.55);
  const eyeMat = material(0x211d1b, 0.35), shineMat = material(0xffffff, 0.28), noseMat = material(0x211d1b, 0.38);
  const sphere = (parent, name, colorMat, x, y, z, sx, sy, sz) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), colorMat);
    mesh.name = name; mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh);
    return mesh;
  };
  const capsuleLeg = (name, x, z) => {
    const pivot = new THREE.Group(); pivot.name = name; pivot.position.set(x, h * 0.34, z); body.add(pivot);
    sphere(pivot, `${name}-leg`, fur, 0, -h * 0.105, 0, w * 0.105, h * 0.16, w * 0.105);
    sphere(pivot, `${name}-paw`, fur, w * 0.035, -h * 0.22, w * 0.015, w * 0.12, h * 0.06, w * 0.115);
    return pivot;
  };

  // Compact, rounded rough-coat silhouette. The head points along local +X.
  sphere(body, 'torso', fur, -length * 0.035, h * 0.53, 0, length * 0.34, h * 0.235, w * 0.39);
  sphere(body, 'shoulders', fur, length * 0.17, h * 0.58, 0, length * 0.19, h * 0.21, w * 0.34);
  if (isSala) {
    sphere(body, 'warm-tail-root', patch, -length * 0.31, h * 0.64, 0, length * 0.07, h * 0.11, w * 0.19);
  }

  head.position.set(length * 0.25, h * 0.70, 0);
  sphere(head, 'head-shape', fur, length * 0.055, h * 0.105, 0, length * 0.18, h * 0.18, w * 0.30);
  // Sala's symmetric cheek patches leave a clean white stripe over the nose.
  if (isSala) for (const side of [-1, 1]) {
    sphere(head, `symmetric-tan-cheek-${side}`, patch, length * 0.13, h * 0.10, side * w * 0.27, length * 0.075, h * 0.085, w * 0.075);
  }
  sphere(head, 'muzzle', fur, length * 0.205, h * 0.045, 0, length * 0.12, h * 0.075, w * 0.17);
  sphere(head, 'nose', noseMat, length * 0.315, h * 0.055, 0, w * 0.055, h * 0.055, w * 0.09);
  // Short coarse muzzle tufts read as a soft beard without multiplying geometry.
  for (const side of [-1, 1]) {
    sphere(head, `beard-tuft-${side}`, fur, length * 0.18, h * 0.005, side * w * 0.105, length * 0.065, h * 0.038, w * 0.07);
    const ear = sphere(head, `folded-ear-${side}`, patch,
      length * 0.005, h * 0.205, side * w * 0.27, length * 0.072, h * 0.12, w * 0.095);
    ear.rotation.x = side * 0.20; ear.rotation.z = -0.28;
    sphere(head, `eye-${side}`, eyeMat, length * 0.15, h * 0.14, side * w * 0.24, w * 0.045, w * 0.045, w * 0.045);
    sphere(head, `eye-glint-${side}`, shineMat, length * 0.145, h * 0.145, side * w * 0.25, w * 0.018, w * 0.018, w * 0.018);
    sphere(head, `coarse-whisker-tuft-${side}`, fur, length * 0.18, h * 0.025, side * w * 0.13, length * 0.045, h * 0.026, w * 0.035);
  }

  const legs = [
    capsuleLeg('front-near-leg', length * 0.20, -w * 0.22),
    capsuleLeg('front-far-leg', length * 0.20, w * 0.22),
    capsuleLeg('rear-near-leg', -length * 0.27, -w * 0.22),
    capsuleLeg('rear-far-leg', -length * 0.27, w * 0.22),
  ];
  // Raised white tail, with gentle side-to-side wag around its root.
  tail.position.set(-length * 0.34, h * 0.63, 0);
  sphere(tail, 'tail-stem', fur, -length * 0.025, h * 0.13, 0, w * 0.075, h * 0.18, w * 0.075);
  sphere(tail, 'tail-tip', fur, -length * 0.025, h * 0.28, 0, w * 0.085, h * 0.10, w * 0.085);

  // A flattened elliptical torus wraps the shoulder cross-section and stays visible on top and sides.
  const harnessRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.18, 8, 32), harnessMat);
  harnessRing.name = 'harness-wraparound';
  harnessRing.position.set(length * 0.15, h * 0.58, 0);
  harnessRing.rotation.y = Math.PI / 2;
  // Oversize the loop beyond the shoulder coat and keep its strap at least ~3 cm wide.
  harnessRing.scale.set(w * 0.52, h * 0.30, w * 0.48);
  harnessRing.castShadow = true; harnessRing.receiveShadow = true; body.add(harnessRing);
  // Small dorsal strap connects the ring visually and sits above the coat surface.
  sphere(body, 'harness-back', harnessMat, length * 0.15, h * 0.89, 0, length * 0.045, h * 0.035, w * 0.12);
  if (isSala) sphere(body, 'harness-clip', clipMat, length * 0.15, h * 0.55, -w * 0.39, w * 0.055, w * 0.055, w * 0.055);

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
    const gait = phase;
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
    head.position.y = state === 'eat' ? h * 0.58 : h * 0.70;
    tail.rotation.z = (moving ? Math.sin(gait) * 0.18 : Math.sin(phase * 2.1) * 0.22);
    tail.rotation.x = Math.sin(phase * 2.7) * (state === 'rest' ? 0.06 : 0.20);
  };
  root.userData.update = update;
  return { root, update };
}
