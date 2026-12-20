// Roll-up draining mat over the left side of the sink. All dimensions in cm.
// Rails rest on the two countertop lips. The ceramic rim rests on the bars.
import { smooth } from './life_story.js';

export const dryDishes = new URLSearchParams(globalThis.location?.search).get('lifeDry') !== 'off';
export const releaseAt = 13.6;
const x = -24, forward = 46, height = 92.5;

export function makeDrain(T, group) {
  const rack = new T.Group();
  rack.name = 'life-drain';
  rack.position.set(x, height - 4.5, -forward);
  group.add(rack);
  const bars = [];
  for (const z of [-28, 17]) bars.push([0, -3.5, z, 20, 5, 3.5, 0x216665]);
  for (let i = -4; i <= 4; i++) bars.push([i * 2.25, -.5, -5.5, 1, 1, 48, 0xb8cbcb]);
  const mat = new T.MeshStandardMaterial({ roughness: .4, metalness: .2, transparent: true });
  const slats = new T.InstancedMesh(new T.BoxGeometry(), mat, bars.length);
  const m = new T.Matrix4();
  bars.forEach(([a,b,c,w,h,d,color], i) => {
    slats.setMatrixAt(i, m.makeScale(w,h,d).setPosition(a,b,c));
    slats.setColorAt(i, new T.Color(color));
  });
  rack.add(slats);
  return rack;
}

// Tip over the basin, lift clear of the rim, then turn the bowl upside down.
// The fingers open only once the ceramic is supported. Blend into the next
// plate cycle instead of jumping straight to its current arm targets.
export function drainPose(pose, hands, rinse) {
  const t = pose.t;
  const turn = smooth((t - 12.3) / 1.15);
  const travel = smooth((t - 12.4) / 1.12);
  const withdraw = smooth((t - releaseAt - .12) / .98);
  const mix = (a,b,k) => a.map((v,i) => v + (b[i] - v) * k);
  const grip = 1 - smooth((t - releaseAt) / .24);
  const aim = mix(rinse.aim, [x - 5, forward, height], travel);
  aim[2] += 9 * Math.sin(Math.PI * travel);
  const hand = mix(aim, hands[0], withdraw);
  hand[2] += 8 * Math.sin(Math.PI * withdraw);
  return {
    ...rinse, aim: hand, grip: grip * rinse.reach,
    tilt: rinse.tilt + (Math.PI - rinse.tilt) * turn,
    lean: .54 * (1 - withdraw),
    sponge: mix(rinse.sponge, hands[1], smooth((t - 12.35) / 1.25)),
  };
}
