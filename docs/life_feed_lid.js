// Gravity flap on the high side of the mouth, opposite the stream.
// Derive it from the jar angle so scrubbing and time lapse need no spring state.
import { smooth } from './life_story.js';
export const lidEnabled = new URLSearchParams(globalThis.location?.search).get('lifeFeedLid') !== 'off';

export function feedLid(T, jar, mesh, lathe, width) {
  const hinge = new T.Group();
  hinge.name = 'life-feed-hinge';
  hinge.position.set(0, 10.12, 4.43);
  jar.add(hinge);
  const pin = mesh(hinge, new T.CylinderGeometry(0.56, 0.56, 4.3, 16), 0xffc66b, 0, 0, 0);
  pin.rotation.z = Math.PI / 2;
  const cap = lathe(
    hinge,
    [[0, 0], [4.3, 0], [4.56, 0.22], [4.56, 0.72], [4.05, 1.12], [0, 1.12]],
    0x176574, 0, 0, -hinge.position.z,
  );
  cap.name = 'life-feed-lid';
  cap.scale.x = width;
  // One batch for the embossed paw on top of the lid.
  const paw = new T.InstancedMesh(new T.SphereGeometry(1, 12, 8), pin.material, 4);
  cap.add(paw);
  const m = new T.Matrix4();
  paw.setMatrixAt(0, m.makeScale(1.72, 0.24, 1.36).setPosition(0, 1.12, 1));
  for (let i = -1; i <= 1; i++)
    paw.setMatrixAt(i + 2, m.makeScale(0.68, 0.2, 0.88).setPosition(i * 1.8, 1.12, -1.9 + 0.62 * i * i));

  return (tilt) => {
    hinge.rotation.x = 1.98 * smooth((tilt - 0.14) / 1.75);
  };
}
