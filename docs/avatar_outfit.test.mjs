import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { attachAvatarOutfit } from './avatar_outfit.js';

test('continuous sleeves blend joints and follow the animated arm', { skip: !process.env.THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE).href);
  const normalized = new THREE.Group(), bones = {};
  const make = (name, parent, x, y, z) => {
    const b = new THREE.Bone();
    b.name = name; b.position.set(x, y, z); parent.add(b); bones[name.toLowerCase()] = b;
    return b;
  };
  const torso = make('Torso', normalized, 0, 0, 0);
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    const upper = make('UpperArm.' + side, torso, sign * 0.48, 0.55, 0);
    const lower = make('LowerArm.' + side, upper, sign * 0.12, -0.7, 0);
    make('Palm.' + side, lower, 0, -0.75, 0);
  }
  normalized.updateMatrixWorld(true);
  attachAvatarOutfit({ THREE, normalized, bones });
  const baked = torso.children.find(x => x.name === 'outfit-baked');
  const sleeve = baked, info = baked.userData.parts.find(x => x.name === 'outfit-continuous-sleeve-l');
  assert.equal(baked.userData.parts.filter(x => x.name.startsWith('outfit-continuous-sleeve')).length, 2);
  const weights = baked.geometry.getAttribute('skinWeight');
  let blended = 0;
  for (let i = info.vertexStart; i < info.vertexStart + info.vertexCount; i++) {
    const values = [weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i)];
    assert.ok(Math.abs(values.reduce((a, b) => a + b, 0) - 1) < 1e-6);
    if (values[1] > 0 && values[2] > 0) blended++;
  }
  assert.ok(blended > 0);
  const vertex = info.vertexStart + Math.floor(info.vertexCount * 0.72);
  const sample = () => {
    normalized.updateMatrixWorld(true);
    sleeve.skeleton.update();
    return sleeve.getVertexPosition(vertex, new THREE.Vector3());
  };
  const before = sample();
  bones['lowerarm.l'].rotation.z = 0.9;
  assert.ok(sample().distanceTo(before) > 0.01);
});
