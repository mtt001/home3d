import { pulse, smooth, stir } from './life_story.js';

const options = new URLSearchParams(globalThis.location?.search);
const wideSteam = options.get('lifeWideSteam') !== 'off';
const enabled = options.get('lifeSteam') !== 'off';
const levels = 31, strands = 3;

// A shared soft edge keeps the wisps visible from the overhead camera too.
function mist(T) {
  const size = 32, rgba = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) * 2 / size;
    rgba[4 * (y * size + x) + 3] = 255 * smooth(1 - r) ** 2;
  }
  const map = new T.DataTexture(rgba, size, size);
  map.magFilter = map.minFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function wokSteam(T, pan) {
  if (!enabled || !T.Points || !T.DataTexture) return null;
  const geometry = new T.BufferGeometry();
  const attribute = n => new T.BufferAttribute(new Float32Array(strands * levels * n), n)
    .setUsage(T.DynamicDrawUsage);
  const position = attribute(3), color = attribute(4);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', color);
  const material = new T.PointsMaterial({
    map: mist(T), size: 19, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
  });
  const cloud = new T.Points(geometry, material);
  cloud.name = 'life-wok-steam';
  cloud.frustumCulled = false;
  pan.parent.add(cloud);

  // Wider views leave gaps between neighbouring soft points. Increase
  // their overlap based on the vertical span at the plume, not the clock.
  if (wideSteam) {
    const center = new T.Vector3();
    cloud.onBeforeRender = (_, scene, camera) => {
      material.size = 19;
      if (!camera.isPerspectiveCamera) return;
      center.fromBufferAttribute(position, Math.floor(position.count / 2))
        .applyMatrix4(cloud.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const halfHeight = -center.z / camera.projectionMatrix.elements[5];
      material.size += 5.5 * smooth((halfHeight - 52) / 40);
    };
  }

  return (time, weight = 1) => {
    const current = stir(time);
    // Reconstruct the pan at emission, so older vapour keeps rising when
    // the wrist drops. No particle history to lose on a seek or replay.
    for (let row = 0; row < levels; row++) {
      const age = row / (levels - 1), born = time - 1.24 * age;
      const { lift, tip, toss } = stir(born);
      const phase = (born + 0.45) % 2.5;
      const catchHeat = pulse(phase, 0.83, 1.6, 0.26) * pulse(born % 14, 6, 13.95, 0.65);
      // While the food is airborne, stop feeding the dense lower plume.
      const fade = smooth(age * 7) * smooth((1 - age) * 1.6) * smooth(born / 0.6)
        * (1 - 0.7 * Math.max(lift, toss));
      for (let j = 0; j < strands; j++) {
        const i = row * strands + j, wave = born * 2.9 + j * 2.1 + 11 * age;
        const x = 18 + 7 * (j - 1) + (1 + age * 5) * Math.sin(wave);
        const z = -18 + 4 * Math.cos(j * 2.1) + 4 * age * Math.sin(wave * 0.85);
        const y = 7 * (lift - current.lift) - z * Math.sin(tip) + x * 0.035 * Math.sin(born * 2);
        position.setXYZ(i, pan.position.x + x, pan.position.y + y + 1 + 32 * age,
          pan.position.z + z * Math.cos(tip) - 3 * (lift - current.lift));
        color.setXYZW(i, 1, 0.95, 0.85, fade * (0.105 + 0.105 * catchHeat) * (0.78 + 0.22 * Math.cos(wave)));
      }
    }
    material.opacity = weight;
    position.needsUpdate = color.needsUpdate = true;
  };
}
