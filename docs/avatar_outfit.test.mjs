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

// Round 1 (owner's photos): the real GLB dressed as the owner, the triangle budget, and the cap and day pack.
async function dressRealAvatar() {
  const moduleUrl = pathToFileURL(process.env.THREE_MODULE);
  const THREE = await import(moduleUrl.href);
  const { GLTFLoader } = await import(new URL('../examples/jsm/loaders/GLTFLoader.js', moduleUrl).href);
  const { readFile } = await import('node:fs/promises');
  const bytes = await readFile(new URL('./assets/avatar.glb', import.meta.url));
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '', resolve, reject));
  const normalized = new THREE.Group(), bones = {};
  normalized.add(gltf.scene);
  gltf.scene.traverse(node => { if (node.isBone) bones[node.name.toLowerCase()] = node; });
  attachAvatarOutfit({ THREE, normalized, bones });
  normalized.updateMatrixWorld(true);
  return { THREE, normalized, bones };
}
const visibleTriangles = (root) => {
  let total = 0;
  root.traverse(node => {
    if (!node.isMesh || !node.visible) return;
    const { geometry } = node, surfaces = Array.isArray(node.material) ? node.material : null;
    if (surfaces && geometry.groups.length) {
      for (const group of geometry.groups) if (surfaces[group.materialIndex].visible !== false) total += group.count / 3;
    } else if (node.material.visible !== false) total += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
  });
  return total;
};

test('the dressed owner stays under the 25k-triangle avatar budget', { skip: !process.env.THREE_MODULE }, async () => {
  const { normalized } = await dressRealAvatar();
  const triangles = visibleTriangles(normalized);
  assert.ok(triangles < 25000, `avatar draws ${triangles} triangles, budget is 25000`);
  assert.ok(triangles > 8000, 'the outfit is still fully modelled');
});

test('photo outfit: grey cap on the head, black day pack on the back, belt and straps, head fitted to the body', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, normalized, bones } = await dressRealAvatar();
  const { cap, pack } = normalized.userData.gear;
  assert.ok(cap?.isMesh && pack?.isMesh, 'cap and pack are exposed for setGear');
  assert.equal(cap.name, 'hike-cap'); assert.equal(pack.name, 'hike-pack');
  assert.equal(pack.parent, bones.torso);
  assert.equal(cap.parent.parent, bones.head, 'the cap sits in the head fitting group on the Head joint');
  // Cap is on top of the head and forward-facing: its bill reaches further +Z (front) than the crown.
  const box = new THREE.Box3().setFromObject(cap);
  assert.ok(box.max.z > 0.5 * 0.78 && box.max.y > 0.6 * 0.78, 'bill and crown are where a cap sits');
  // Pack is behind the torso (-Z is the back in torso space), narrower than the shoulders, and one vertex-coloured draw.
  pack.geometry.computeBoundingBox();
  const pb = pack.geometry.boundingBox;
  assert.ok(pb.min.z < -0.6 && pb.max.z > 0.3, 'shell sits behind the shirt, straps and buckle wrap the front');
  assert.ok(pb.max.x - pb.min.x < 1.1, 'pack, straps and belt are no wider than the shirt');
  assert.equal(pack.material.vertexColors, true);
  // Everything else is still baked into one mesh, and the head fits as a whole (face, hair, cap together).
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  assert.ok(baked.userData.parts.some(part => part.name === 'outfit-neck' && part.bone === 'Head'));
  const fit = bones.head.children.find(child => child.name === 'head-fit');
  assert.ok(fit && Math.abs(fit.scale.x - 0.78) < 1e-9, 'head scaled to an adult proportion');
  // The cap is a lighter grey than the trousers; shirt and trousers keep the photo's beige and charcoal.
  const part = name => baked.userData.parts.find(entry => entry.name === `outfit-${name}`);
  assert.equal(part('smooth-shirt-torso').color, 0xcdc5b4);
  assert.equal(part('round-trouser-pelvis').color, 0x5f6468);
});

test('the rig exposes setGear and hides the pack while seated', async () => {
  const { readFile } = await import('node:fs/promises');
  const rig = await readFile(new URL('./avatar_rig.js', import.meta.url), 'utf8');
  assert.match(rig, /function setGear\(\{ cap, pack \} = \{\}\)/);
  assert.match(rig, /gearMeshes\.pack\.visible = gearWanted\.pack && !seated/);
  assert.match(rig, /const api = \{ root, load, update, hide, setGear,/);
});
