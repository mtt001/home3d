// Model the bend in its pouring attitude. The final tangent points down
// and the lip itself is the reference frame for the first ring of water.
export const longSpout = new URLSearchParams(globalThis.location?.search).get('lifeSpout') !== 'off';

export function gooseneck(T, right, mesh, offset, angle) {
  const bend = new T.Group();
  bend.rotation.x = angle;
  bend.position.x = -offset;
  right.add(bend);
  const path = new T.CubicBezierCurve3(
    new T.Vector3(0, -9, 1),
    new T.Vector3(0, -11, -7),
    new T.Vector3(0, -6, -12),
    new T.Vector3(0, -16, -12),
  );
  const neck = mesh(bend, new T.TubeGeometry(path, 24, 1.26, 12, false), 0x177e78, 0, 0, 0);
  neck.name = 'life-gooseneck';
  const profile = [
    [1.2, 0],
    [1.48, 0],
    [1.48, -0.65],
    [1.25, -0.8],
    [1.25, -2.6],
    [1.39, -2.75],
    [1.39, -3.1],
    [0.91, -3.1],
    [0.91, -1.2],
  ];
  const tip = mesh(
    bend,
    new T.LatheGeometry(
      profile.reverse().map(([r, h]) => new T.Vector2(r, h)),
      24,
    ),
    0xffc15c,
    0,
    -15.8,
    -12,
  );
  tip.name = 'life-spout-lip';
  const mouth = new T.Object3D();
  mouth.name = 'life-rose';
  mouth.position.y = -3.1;
  tip.add(mouth);
  const bore = mesh(mouth, new T.CircleGeometry(0.92, 24), 0x16323b, 0, 0.5, 0);
  bore.rotation.x = Math.PI / 2;
  return mouth;
}
