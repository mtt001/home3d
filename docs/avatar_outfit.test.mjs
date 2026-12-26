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
  assert.equal(part('smooth-shirt-torso').color, 0xc2b59d);
  assert.equal(part('round-trouser-pelvis').color, 0x63666b);
});

test('the rig exposes setGear and hides the pack while seated', async () => {
  const { readFile } = await import('node:fs/promises');
  const rig = await readFile(new URL('./avatar_rig.js', import.meta.url), 'utf8');
  assert.match(rig, /function setGear\(\{ cap, pack, shoes \} = \{\}\)/);
  assert.match(rig, /gearMeshes\.pack\.visible = gearWanted\.pack && !seated/);
  assert.match(rig, /const api = \{ root, load, update, hide, setGear,/);
});

// Round 2: adult-proportioned face, neat hair that reads with and without the cap, and fingered hands.
const worldPoints = (THREE, baked, info) => {
  const position = baked.geometry.attributes.position, out = [];
  for (let i = info.vertexStart; i < info.vertexStart + info.vertexCount; i++) out.push(baked.localToWorld(new THREE.Vector3().fromBufferAttribute(position, i)));
  return out;
};
const boxOf = (THREE, points) => new THREE.Box3().setFromPoints(points);

test('face features are small and adult next to the head, not toy-like', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressRealAvatar();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked'), parts = baked.userData.parts;
  const named = name => parts.filter(entry => entry.name === `outfit-${name}`);
  for (const [name, count] of [['oval-face', 1], ['eye-white', 2], ['almond-eye', 2], ['eyelid', 2], ['brow', 2], ['nose', 1], ['nostril', 2], ['lip', 1], ['smile', 1], ['ear', 2], ['ear-inner', 2], ['sideburn', 2]]) {
    assert.equal(named(name).length, count, `${name} x${count}`);
  }
  const width = name => { const b = boxOf(THREE, worldPoints(THREE, baked, named(name)[0])); return b.max.x - b.min.x; };
  const face = width('oval-face');
  assert.ok(width('almond-eye') / face < 0.11, 'iris is a small fraction of the face width');
  assert.ok(width('eye-white') / face < 0.19, 'eye opening is narrow');
  assert.ok(width('nose') / face < 0.19, 'nose is not a ball');
  assert.ok(width('lip') / face < 0.22, 'mouth is modest');
  // Eyes sit about halfway down the head, nose below them, mouth below the nose, chin at the bottom.
  const mid = name => { const b = boxOf(THREE, worldPoints(THREE, baked, named(name)[0])); return (b.max.y + b.min.y) / 2; };
  assert.ok(mid('almond-eye') > mid('nose') && mid('nose') > mid('lip') && mid('lip') > boxOf(THREE, worldPoints(THREE, baked, named('oval-face')[0])).min.y);
  assert.equal(named('oval-face')[0].color, 0xd9aa8b);
  // Lips are a muted skin-toned rose, barely darker than the face (no lipstick red).
  const channels = (hex) => [hex >> 16 & 255, hex >> 8 & 255, hex & 255];
  for (const name of ['lip', 'smile']) {
    const lip = channels(named(name)[0].color), skin = channels(0xd9aa8b);
    lip.forEach((value, i) => assert.ok(value <= skin[i] && skin[i] - value <= 0x28, `${name} channel ${i}: ${value} vs skin ${skin[i]}`));
    assert.ok(lip[0] - lip[1] < 0x45, `${name} is not red or pink`);
  }
});

test('hair reads neatly with the cap on or off and shows below the cap at the sides and back', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, normalized, bones } = await dressRealAvatar();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const hairInfo = baked.userData.parts.find(entry => entry.name === 'outfit-swept-side-part');
  const hair = boxOf(THREE, worldPoints(THREE, baked, hairInfo));
  const cap = new THREE.Box3().setFromObject(normalized.userData.gear.cap);
  assert.ok(hair.min.y < cap.min.y - 0.05, 'hair reaches lower than the cap rim (sideburns, nape)');
  assert.ok(hair.max.y < cap.max.y, 'the cap crown sits over the hair');
  assert.ok(baked.userData.parts.filter(entry => entry.name.startsWith('outfit-swept-lock-')).length >= 6, 'bare head has visible locks');
  // Taking the cap off leaves a complete head: the hair mesh does not depend on the cap.
  normalized.userData.gear.cap.visible = false;
  assert.ok(hairInfo.vertexCount > 400);
});

test('hands have four fingers and a thumb that hang from the hand joints, and keep the leash grip point', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressRealAvatar();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  baked.skeleton.update();
  for (const side of ['l', 'r']) {
    const palmBone = bones['palm' + side], palmInfo = baked.userData.parts.find(entry => entry.name === `outfit-smooth-hand-${side}`);
    const fingers = baked.userData.parts.find(entry => entry.name === `outfit-hand-fingers-${side}`);
    const thumb = baked.userData.parts.find(entry => entry.name === `outfit-thumb-${side}`);
    assert.ok(palmInfo && fingers && thumb, `palm, fingers and thumb exist on ${side}`);
    assert.match(fingers.bone, new RegExp(`^MiddleHand${side}$`, 'i'), 'fingers hang from MiddleHand so a grip can curl them');
    assert.match(thumb.bone, new RegExp(`^Thumb1${side}$`, 'i'));
    assert.ok(fingers.vertexCount >= 4 * 8 * 7, 'four knuckle stubs close the palm edge');
    // R5: every finger is three rigid segments on its own bones, so a grip can curl each finger separately.
    const segments = baked.userData.parts.filter(entry => entry.name.startsWith(`outfit-finger-${side}-`));
    assert.equal(segments.length, 12, 'four fingers x three segments');
    for (const entry of segments) assert.match(entry.bone, new RegExp(`^fseg-${side}-[0-3]-[abc]$`), `${entry.name} rides its own finger bone`);
    // In the palm frame the leash grip point (0, .18, 0) lies inside the hand, and the fingertips reach past it.
    palmBone.updateWorldMatrix(true, true);
    const toPalm = new THREE.Matrix4().copy(palmBone.matrixWorld).invert();
    const all = [palmInfo, fingers, ...segments].flatMap(info => worldPoints(THREE, baked, info)).map(p => p.applyMatrix4(toPalm));
    const box = boxOf(THREE, all);
    assert.ok(box.min.x < 0 && box.max.x > 0 && box.min.z < 0.0 && box.max.z > 0.0 && box.min.y < 0.18 && box.max.y > 0.35, `grip point inside ${side} hand box ${box.min.toArray()} ${box.max.toArray()}`);
    assert.ok(box.max.y < 0.6, 'hand is not stretched');
  }
});

// The rig dresses him with home=true; measure that outfit, not the legacy one.
async function dressHomeOwner() {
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
  attachAvatarOutfit({ THREE, normalized, bones, home: true, cmPerUnit: 37 });
  normalized.updateMatrixWorld(true);
  return { THREE, normalized, bones };
}

// Triangles of one baked part, in torso space.
const partTriangles = (THREE, baked, name) => {
  const info = baked.userData.parts.find(part => part.name === `outfit-${name}`);
  const position = baked.geometry.attributes.position, index = baked.geometry.index, out = [];
  const inside = v => v >= info.vertexStart && v < info.vertexStart + info.vertexCount;
  for (let i = 0; i < index.count; i += 3) {
    const tri = [0, 1, 2].map(k => index.getX(i + k));
    if (tri.every(inside)) out.push(tri.map(v => new THREE.Vector3().fromBufferAttribute(position, v)));
  }
  return out;
};

test('the pack straps lie on the shirt instead of sinking through the shoulders', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, normalized, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const shirt = partTriangles(THREE, baked, 'smooth-shirt-torso');
  assert.ok(shirt.length > 500);
  const { pack } = normalized.userData.gear, position = pack.geometry.attributes.position;
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), v = new THREE.Vector3();
  let checked = 0, sunk = 0;
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i);
    if (v.y < .6 || v.z < -.3) continue;   // over the shoulders and upper chest
    ray.origin.set(0, .5, .035); ray.direction.copy(v).sub(ray.origin);
    const reach = ray.direction.length(); ray.direction.divideScalar(reach);
    for (const [a, b, c] of shirt) if (ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(ray.origin) > reach) { sunk++; break; }
    checked++;
  }
  assert.ok(checked > 40, `checked ${checked}`);
  assert.equal(sunk, 0, `${sunk} of ${checked} strap vertices are under the cloth`);
});

test('the shoulder yoke slopes from the neck without a ledge', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const info = baked.userData.parts.find(part => part.name === 'outfit-smooth-shirt-torso');
  const position = baked.geometry.attributes.position;
  // The widest meridian of the 24-sided shirt, from the deltoid up to the neck hole.
  const rings = info.vertexCount / 25, side = [];
  for (let j = 0; j < rings; j++) side.push(new THREE.Vector3().fromBufferAttribute(position, info.vertexStart + 6 * rings + j));
  const slope = [];
  for (let j = 1; j < side.length - 1; j++) {
    if (side[j - 1].y < .55) continue;
    slope.push(Math.atan2(side[j].y - side[j - 1].y, side[j - 1].x - side[j].x) * 180 / Math.PI);
  }
  assert.ok(slope.length >= 5, `segments ${slope.length}`);
  for (let j = 1; j < slope.length; j++) assert.ok(slope[j] < slope[j - 1] + 6,
    `ledge: ${slope.map(Math.round).join(' ')}`);
});

test('the turned-down collar has a shaded fold and hem instead of a flat bib', { skip: !process.env.THREE_MODULE }, async () => {
  const { bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  // One leaf from point to point (the stand under it is 'outfit-collar').
  const points = baked.userData.parts.filter(part => part.name === 'outfit-collar-leaf');
  assert.equal(points.length, 1);
  const color = baked.geometry.attributes.color;
  for (const info of points) {
    let low = Infinity, high = 0;
    for (let i = info.vertexStart; i < info.vertexStart + info.vertexCount; i++) {
      low = Math.min(low, color.getX(i)); high = Math.max(high, color.getX(i));
    }
    assert.ok(low < high * .75, `edge ${low.toFixed(3)} against face ${high.toFixed(3)}`);
  }
});

// The V7 portrait is lit brighter since 12/22; sampled in renders, jaw and neck now agree within 5 %.
test('the neck matches the face, neither a pale nor a dark tube under the jaw', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const info = baked.userData.parts.find(part => part.name === 'outfit-neck');
  const color = baked.geometry.attributes.color, plain = new THREE.Color(0xd9aa8b);
  let brightest = 0;
  for (let i = info.vertexStart; i < info.vertexStart + info.vertexCount; i++) brightest = Math.max(brightest, color.getX(i) / plain.r);
  assert.ok(brightest > .85 && brightest < 1.03, `lightest neck tone ${brightest.toFixed(2)} of the arm skin`);
});

// As wide as the jaw it read as a pipe (owner 12/26); an XL neck is still well over four fifths of it.
test('the neck is broad enough for the jaw, without clearing the collar', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const fit = bones.head.children.find(child => child.name === 'head-fit');
  const toFit = fit.matrixWorld.clone().invert().multiply(baked.matrixWorld);
  const width = name => {
    const info = baked.userData.parts.find(part => part.name === `outfit-${name}`);
    const points = [];
    for (let i = info.vertexStart; i < info.vertexStart + info.vertexCount; i++)
      points.push(new THREE.Vector3().fromBufferAttribute(baked.geometry.attributes.position, i).applyMatrix4(toFit));
    return points;
  };
  const mid = width('neck').filter(p => p.y > -.3 && p.y < -.1);
  const across = Math.max(...mid.map(p => p.x)) - Math.min(...mid.map(p => p.x));
  const face = width('oval-face').filter(p => p.y > -.35 && p.y < -.2);
  const jaw = Math.max(...face.map(p => p.x)) - Math.min(...face.map(p => p.x));
  assert.ok(across / jaw > .82 && across / jaw < .96, `neck ${across.toFixed(3)} against jaw ${jaw.toFixed(3)}`);
});

test('the shirt ends in one thin curved hem, not a ribbed band', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const info = baked.userData.parts.find(part => part.name === 'outfit-smooth-shirt-torso');
  const rings = info.vertexCount / 25;
  const meridian = i => Array.from({ length: rings }, (_, j) =>
    new THREE.Vector3().fromBufferAttribute(baked.geometry.attributes.position, info.vertexStart + i * rings + j));
  // Lower body of the shirt: at most one turn outward, the hem edge itself.
  const low = meridian(6).filter(p => p.y < -.6);
  let turns = 0;
  for (let j = 2; j < low.length; j++) if (Math.sign(low[j].x - low[j - 1].x) !== Math.sign(low[j - 1].x - low[j - 2].x)) turns++;
  assert.ok(turns <= 2, `ribs: ${low.map(p => p.x.toFixed(3)).join(' ')}`);
  const bottom = i => Math.min(...meridian(i).filter(p => Math.hypot(p.x, p.z - .035) > .3).map(p => p.y));
  assert.ok(bottom(6) - bottom(0) > .03 && bottom(6) - bottom(12) > .03, 'shirt tail longer front and back than at the hips');
});

test('the collar stand is low at the nape: the neck shows above it without reading as a stalk', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  // The stand-up band is the first part with this name: its highest point is at the nape.
  const band = baked.userData.parts.find(part => part.name === 'outfit-collar');
  let top = -Infinity;
  const point = new THREE.Vector3();
  for (let i = band.vertexStart; i < band.vertexStart + band.vertexCount; i++)
    top = Math.max(top, point.fromBufferAttribute(baked.geometry.attributes.position, i).y);
  assert.ok(top > .995 && top < 1.03, `collar top ${top.toFixed(3)} in torso units`);
});

test('his body is drawn in this frame\'s pose and is never culled by the first one', { skip: !process.env.THREE_MODULE }, async () => {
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
    make('Palm.' + side, make('LowerArm.' + side, upper, sign * 0.12, -0.7, 0), 0, -0.75, 0);
  }
  normalized.updateMatrixWorld(true);
  attachAvatarOutfit({ THREE, normalized, bones });
  const baked = torso.children.find(x => x.name === 'outfit-baked');
  // three.js reads the mesh's own sphere for a skinned mesh, not the geometry's.
  assert.ok(baked.boundingSphere.radius >= baked.geometry.boundingSphere.radius);
  baked.skeleton.update();
  const before = [...baked.skeleton.boneMatrices];
  normalized.position.x = 5; normalized.updateMatrixWorld(true);
  baked.onBeforeRender();
  assert.notDeepEqual([...baked.skeleton.boneMatrices], before);
});

test('the collar leaf stands off the shirt, and the back is deepest at the shoulder blades', { skip: !process.env.THREE_MODULE }, async () => {
  const { THREE, bones } = await dressHomeOwner();
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const part = name => baked.userData.parts.find(item => item.name === name);
  const position = baked.geometry.attributes.position, index = baked.geometry.index;
  const point = i => new THREE.Vector3().fromBufferAttribute(position, i);
  const shirt = part('outfit-smooth-shirt-torso'), triangles = [];
  for (let i = shirt.indexStart; i < shirt.indexStart + shirt.indexCount; i += 3)
    triangles.push(new THREE.Triangle(point(index.getX(i)), point(index.getX(i + 1)), point(index.getX(i + 2))));
  const solid = triangles.filter(t => t.getArea() > 1e-7); // the lathe pinches shut at its top
  // The lower edge is the fifth of six rows of 21 points; about 35 cm to one torso unit.
  const leaf = part('outfit-collar-leaf'), near = new THREE.Vector3();
  for (let column = 0; column < 21; column++) {
    const at = point(leaf.vertexStart + 4 * 21 + column);
    const gap = 35 * Math.min(...solid.map(t => t.closestPointToPoint(at, near).distanceTo(at)));
    assert.ok(gap > .45 && gap < .85, `column ${column}: ${gap.toFixed(2)} cm`);
  }
  const ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, 1)), hit = new THREE.Vector3();
  const depth = y => {
    ray.origin.set(.005, y, -2);
    return -Math.min(...triangles.filter(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit))
      .map(t => ray.intersectTriangle(t.a, t.b, t.c, false, hit).z));
  };
  assert.ok(depth(.5) - depth(.65) > .025, `blades ${depth(.5).toFixed(3)}, under the collar ${depth(.65).toFixed(3)}`);
});
