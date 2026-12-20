// The camera tracks the walker. A scrolling gravel path sets the pace for
// both the planted shoes and the dogs' alternating diagonal pairs.
const enabled = new URLSearchParams(globalThis.location?.search).get('lifeTrail') !== 'off';
export function walkTrail(T, page) {
  if (!enabled) return;
  const mesh = new T.InstancedMesh(
    new T.CircleGeometry(1, 12),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    80,
  );
  mesh.name = 'life-trail';
  mesh.frustumCulled = false;
  page.add(mesh);
  const mat = new T.Matrix4(),
    color = new T.Color();
  const ink = 0x102331,
    cream = 0xfff5dc,
    honey = 0xcd7842,
    skin = 0xffbb83;
  let n,
    painted = false;
  function oval(x, y, w, h, c, a = 0) {
    const u = Math.cos(a),
      v = Math.sin(a);
    mat.set(-w * u, h * v, 0, -x, w * v, h * u, 0, y, 0, 0, -1, -0.13 - n * 0.004, 0, 0, 0, 1);
    mesh.setMatrixAt(n, mat);
    if (!painted) mesh.setColorAt(n, color.setHex(c));
    n++;
  }
  function stroke(x, y, X, Y, r, c) {
    oval((x + X) / 2, (y + Y) / 2, Math.hypot(X - x, Y - y) / 2 + r * 0.65, r, c, Math.atan2(Y - y, X - x));
  }
  // Phase 0..0.5 is stance. Ease the toe through the return arc.
  function paw(p) {
    const f = p % 1;
    return f < 0.5 ? 1 - 4 * f : -Math.cos((f - 0.5) * Math.PI * 2);
  }
  function dog(x, p, coat, band, ear) {
    const y = 0.25 + 0.22 * Math.cos(4 * Math.PI * p);
    const wag = Math.sin(2 * Math.PI * p);
    stroke(x - 2, y, x - 3.8, y + 1.6 + wag * 0.6, 0.54, coat);
    oval(x - 3.75, y + 1.55 + wag * 0.6, 0.54, 0.55, cream);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const f = (p + (a * b > 0 ? 0.5 : 0)) % 1;
        const foot = x + a * 1.55 + paw(f) * 0.91;
        const h = -2.12 + 0.63 * Math.max(0, -Math.sin(2 * Math.PI * f));
        const c = b < 0 ? 0xcbaf94 : coat;
        stroke(x + a * 1.55, y, foot, h, 0.44, c);
        oval(foot + 0.14, h, 0.55, 0.32, c);
      }
    oval(x, y, 2.71, 1.33, coat);
    oval(x + 0.52, y + 0.16, 0.43, 1.58, band, -0.22);
    oval(x + 0.84, y + 1.67, 0.32, 0.32, band);
    oval(x + 2.56, y + 1.27, 1.64, 1.56, coat);
    oval(x + 3.78, y + 0.88, 1.07, 0.75, cream);
    oval(x + 4.64, y + 1.23, 0.35, 0.32, ink);
    oval(x + 3.28, y + 1.72, 0.26, 0.29, ink);
    oval(x + 1.72, y + 1.18, 0.76, 1.26, ear, -0.34 + wag * 0.21);
    oval(x + 3.84, y + 0.09, 0.27, 0.38, 0xf57a70);
  }
  let last;
  return (t) => {
    const tick = Math.floor(t * 30);
    if (tick === last) return;
    last = tick;
    t = tick / 30;
    n = 0;
    const speed = 6.4,
      p = (t * speed) / 8;
    for (let i = 0; i < 13; i++) {
      const x = ((i * 4 + 52 - ((t * speed) % 52)) % 52) - 26;
      oval(x, -3.23 + (i % 3) * 0.17, 0.36 + (i % 4) * 0.14, 0.14, 0x82ad99);
    }
    const x = Math.sin(t * 0.65) * 1.6,
      hip = 3.1 - 0.27 * Math.cos(p * 4 * Math.PI);
    const left = x - 12 + Math.sin(t * 1.4),
      right = x + 11 + Math.sin(t * 1.3);
    const hand = x + 2.35,
      grip = hip + 2.1;
    const trot = (t * speed) / 3.64;
    for (const behind of [true, false]) {
      const end = (behind ? left : right) + 0.84;
      const y = 1.92 + 0.22 * Math.cos(4 * Math.PI * (behind ? trot : trot + 0.23));
      // Clear the trailing dog's muzzle and the leading dog's raised tail.
      const mid = end + (behind ? 4.6 : -4.7);
      const high = behind ? 4.52 : 3.94;
      stroke(hand, grip, mid, high, 0.13, 0xffde87);
      stroke(mid, high, end, y, 0.13, 0xffde87);
    }
    dog(left, trot, cream, 0x20a9d4, 0xe5c495);
    dog(right, trot + 0.23, 0xffd591, 0xf16c84, honey);
    for (const side of [0, 0.5]) {
      const f = (p + side) % 1,
        foot = x + 2 * paw(f);
      const lift = Math.max(0, -Math.sin(2 * Math.PI * f));
      const knee = (x + foot) / 2 + 0.33 + lift * 1.1;
      const c = side ? 0xa3c8d7 : 0x6186ae;
      stroke(x, hip, knee, 0.65 + lift, 0.83, c);
      stroke(knee, 0.65 + lift, foot, -1.94 + lift, 0.64, c);
      oval(foot + 0.32, -2.13 + lift, 1.04, 0.39, cream);
    }
    oval(x - 1.39, hip + 2.6, 1.14, 2.21, 0xf56439, -0.12);
    oval(x, hip + 2.13, 1.54, 3.08, 0x1ab7ae, -0.1);
    oval(x + 0.55, hip + 6.12, 1.48, 1.69, skin);
    oval(x + 1.9, hip + 6, 0.44, 0.33, skin);
    oval(x + 1.44, hip + 6.43, 0.17, 0.21, ink);
    oval(x + 0.13, hip + 7.25, 1.63, 0.88, ink);
    oval(x - 0.52, hip + 6.49, 0.68, 1.07, ink);
    const elbow = x - 0.67 + 0.48 * Math.sin(p * Math.PI * 2);
    stroke(x, hip + 3.89, elbow, hip + 1.54, 0.72, 0x107682);
    stroke(elbow, hip + 1.54, hand, grip, 0.48, skin);
    oval(hand, grip, 0.57, 0.58, skin);
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    painted = true;
  };
}
