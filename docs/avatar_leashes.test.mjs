import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createAvatarLeashes, isSafeLeashPath, matchLeashHands, updateTubeGeometry } from './avatar_leashes.js';

const roomA = { name:'客廳', points:[[0,0],[200,0],[200,200],[0,200]] };
const roomB = { name:'臥室', points:[[200,0],[400,0],[400,200],[200,200]] };

test('keeps leash paths inside one room and clear of walls', () => {
  assert.equal(isSafeLeashPath({x:30,y:80},{x:150,y:80},[roomA],[]), true);
  assert.equal(isSafeLeashPath({x:30,y:80},{x:150,y:80},[roomA],[{x0:90,y0:40,x1:90,y1:120}]), false);
  assert.equal(isSafeLeashPath({x:30,y:80},{x:150,y:80},[roomA],[{x0:175,y0:80,x1:190,y1:80}]), true);
  assert.equal(isSafeLeashPath({x:190,y:80},{x:210,y:80},[roomA,roomB],[]), false);
});

test('assigns each dog to the nearer hand and keeps deterministic ties', () => {
  const hands = [{x:-2,y:0,z:0},{x:2,y:0,z:0}];
  assert.deepEqual(matchLeashHands(hands,[{x:1,y:0,z:0},{x:-1,y:0,z:0}]),[1,0]);
  assert.deepEqual(matchLeashHands(hands,[{x:0,y:0,z:0},{x:0,y:0,z:0}]),[0,1]);
});

test('updates the same tube buffers in place across frames', () => {
  const positions = new Float32Array(9*6*3), normals = new Float32Array(positions.length);
  const position = { needsUpdate:false }, normal = { needsUpdate:false };
  const geometry = {
    userData:{ringCount:9,sides:6,positionBuffer:positions,normalBuffer:normals},
    getAttribute(name) { return name === 'position' ? position : normal; }
  };
  const centers = y => Array.from({length:9},(_,i)=>({x:i,y,z:0}));
  updateTubeGeometry(geometry,centers(0));
  assert.ok(Math.abs(Math.hypot(positions[0],positions[1],positions[2])-0.74)<1e-5);
  const before = positions[1]; position.needsUpdate = normal.needsUpdate = false;
  updateTubeGeometry(geometry,centers(4));
  assert.equal(geometry.userData.positionBuffer,positions);
  assert.notEqual(positions[1],before);
  assert.equal(position.needsUpdate,true); assert.equal(normal.needsUpdate,true);
});

test('real THREE leash rig reuses mesh buffers and hides immediately', { skip:!process.env.THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE).href);
  const scene = new THREE.Scene(), avatarRoot = new THREE.Group(); scene.add(avatarRoot);
  avatarRoot.position.set(50,0,50);
  const left = new THREE.Bone(), right = new THREE.Bone();
  left.position.set(-10,100,0); right.position.set(10,100,0); avatarRoot.add(left,right);
  const rig = createAvatarLeashes({ THREE, scene, avatarRoot, bones:{palml:left,palmr:right} });
  const rooms = [{points:[[0,0],[100,0],[100,100],[0,100]]}];
  const dogs = [
    {id:'狗-1',x:68,y:50,d:20,h:42,heading:0},
    {id:'狗-2',x:30,y:50,d:20,h:42,heading:0}
  ];
  const leashDogs = [
    {...dogs[0],harnessTip:new THREE.Vector3(73,88,54)},
    {...dogs[1],harnessTip:new THREE.Vector3(27,88,46)}
  ];
  rig.update({enabled:true,dogs,leashDogs,rooms});
  assert.ok(rig.meshes.every(mesh => mesh.visible));
  const mesh = rig.meshes[0], geometry = mesh.geometry, position = geometry.getAttribute('position');
  const firstPositions = geometry.userData.positionBuffer;
  const tipCenter = Array.from({length:6},(_,side) => [firstPositions[(60+side)*3],firstPositions[(60+side)*3+1],firstPositions[(60+side)*3+2]])
    .reduce((sum,point) => sum.map((value,i)=>value+point[i]/6),[0,0,0]);
  assert.ok(Math.abs(tipCenter[0]-73)<0.01 && Math.abs(tipCenter[1]-88)<0.01 && Math.abs(tipCenter[2]-54)<0.01);
  dogs[0].y = 52;
  leashDogs[0].harnessTip.y = 90;
  rig.update({enabled:true,dogs,leashDogs,rooms});
  assert.equal(mesh.geometry,geometry);
  assert.equal(mesh.geometry.getAttribute('position'),position);
  rig.hide();
  assert.ok(rig.meshes.every(leash => !leash.visible));
  rig.dispose();
});

test('double leash control starts off and is reachable as a touch button', async () => {
  const events = await readFile(new URL('./fpv_events.js', import.meta.url), 'utf8');
  assert.match(events, /let leashesEnabled = false/);
  assert.match(events, /🐕　開啟雙牽繩/);
  assert.match(events, /leashButton\.addEventListener\('click'/);
  assert.match(events, /onLeashesToggle\?\./);
});

test('avatar hide immediately hides both leash meshes', async () => {
  const rig = await readFile(new URL('./avatar_rig.js', import.meta.url), 'utf8');
  assert.match(rig,/function hide\(\)[\s\S]*?leashRig\?\.hide\(\)/);
});

test('avatar outfit can be imported as an ES module', async () => {
  const outfit = await import(new URL('./avatar_outfit.js', import.meta.url));
  assert.equal(typeof outfit.attachAvatarOutfit,'function');
});

test('FPV passes animated harness tips through leashDogs', async () => {
  const [index, fpv, rig] = await Promise.all([
    readFile(new URL('./index.html', import.meta.url),'utf8'),
    readFile(new URL('./fpv.js', import.meta.url),'utf8'),
    readFile(new URL('./avatar_rig.js', import.meta.url),'utf8')
  ]);
  assert.match(index,/groups\.get\(id\).*getObjectByName\('close-fitting-harness'\)/s);
  assert.match(index,/harness\.localToWorld\(new THREE\.Vector3\(\(Number\(item\?\.d\) \|\| 58\)\*0\.082, \(Number\(item\?\.h\) \|\| 42\)\*0\.85\+0\.55, 0\)\)/);
  assert.match(fpv,/harnessTip:getDogHarnessTip\(pose\.id,item\)/);
  assert.match(fpv,/dogs,leashDogs,cx,cy/);
  assert.match(rig,/leashRig\?\.update\(\{ enabled:leashes, dogs, leashDogs/);
});

test('smooth outfit overlays bind to GLB body joints and preserve animated shoes', async () => {
  const [outfit, bytes] = await Promise.all([
    readFile(new URL('./avatar_outfit.js', import.meta.url),'utf8'),
    readFile(new URL('./assets/avatar.glb', import.meta.url))
  ]);
  const length = bytes.readUInt32LE(12), gltf = JSON.parse(bytes.subarray(20,20+length).toString('utf8'));
  assert.ok(gltf.nodes.some(node => node.name === 'Torso'));
  assert.ok(gltf.materials.some(material => material.name === 'Hair'));
  const sockPrimitive = gltf.meshes.flatMap(mesh => mesh.primitives).find(primitive => primitive.material === gltf.materials.findIndex(material => material.name === 'Socks'));
  assert.ok(sockPrimitive?.attributes?.JOINTS_0 !== undefined && sockPrimitive?.attributes?.WEIGHTS_0 !== undefined);
  assert.match(outfit,/bone\(\/\^torso\$\/i\)/);
  assert.match(outfit,/smooth-shirt-torso/);
  assert.match(outfit,/new THREE\.LatheGeometry\(shirtProfile, 24\)/);
  assert.match(outfit,/shirt\.scale\.z = 0\.72/);
  assert.match(outfit,/round-trouser-pelvis/);
  assert.match(outfit,/pelvis\.scale\.set\(0?\.43, ?0?\.33, ?0?\.30\)/);   // legacy stance keeps the round pelvis
  assert.match(outfit,/radiusAt\(y\) \* 0\.72 \+ 0\.008/);
  assert.match(outfit,/originalShirt\.visible = false/);
  assert.match(outfit,/originalPants\.visible = false/);
  assert.match(outfit,/outfit-continuous-sleeve-\$\{side\}/);
  assert.match(outfit,/new THREE\.SkinnedMesh\(geometry, sleeveShaded\)/);
  assert.match(outfit,/new THREE\.Skeleton\(\[torso, upper, lower, palm, kneeBone\(/);
  assert.match(outfit,/round-sneaker-\$\{side\}/);
  assert.match(outfit,/sneaker-sole-\$\{side\}/);
  assert.match(outfit,/soleColor/);
  assert.match(outfit,/continuous-trouser-\$\{side\}/);
  assert.match(outfit,/new THREE\.Skeleton\(\[upper,lower\]\)/);
  assert.match(outfit,/endRound/);
  assert.match(outfit,/originalHair\.visible = false/);
  assert.doesNotMatch(outfit,/simple-eye/);
});

test('sculpted head replaces the original face and keeps animated features on Head', async () => {
  const [outfit, rig] = await Promise.all([
    readFile(new URL('./avatar_outfit.js', import.meta.url),'utf8'),
    readFile(new URL('./avatar_rig.js', import.meta.url),'utf8')
  ]);
  assert.match(outfit,/originalEyes\.visible = false/);
  assert.match(outfit,/eye-glint/);
  assert.match(outfit,/oval-face/);
  assert.match(outfit,/almond-eye/);
  assert.match(outfit,/swept-side-part/);
  assert.match(outfit,/swept-lock-/);
  assert.match(outfit,/sideburn/);
  assert.match(outfit,/breast-pocket/);
  assert.doesNotMatch(outfit,/white-baseball-cap|white-cap-visor/);
  assert.match(outfit,/const head = bone\(\/\^head\$\/i\)/);
  assert.match(outfit,/outfit-continuous-sleeve-\$\{side\}/);
  assert.match(outfit,/elbowBlend = smooth\(0\.53, 0\.80, t\)/);
  assert.match(outfit,/armBones\.add\(index\)/);
  assert.match(outfit,/legWeight > 0 \? trouserColor : shirtColor/);
  assert.match(outfit,/shoulderBlend = smooth\(0\.02, 0\.39, t\)/);
  assert.match(outfit,/center\.addScaledVector\(tangent, 0\.13 \* cuffT\)/);
  assert.match(rig,/bones\[`foot\.\$\{side === 'left' \? 'l' : 'r'\}`\][\s\S]*?bones\[`foot\$\{side === 'left' \? 'l' : 'r'\}`\]/);
  assert.match(rig,/ANKLE_Y = 4\.72/);
  assert.match(rig,/normalized\.position\.y \+= ANKLE_Y - lowestFoot/);
  assert.match(rig,/canTrackWalk = poseName === 'walk'[\s\S]*?footBone\('left'\)[\s\S]*?footBone\('right'\)/);
});


test('real THREE attaches skinned clothing and a sculpted head', { skip:!process.env.THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE).href);
  const { attachAvatarOutfit } = await import('./avatar_outfit.js');
  const normalized = new THREE.Group(), bones = {};
  const addBone = (name, x, y, z = 0, parent = normalized) => {
    const joint = new THREE.Bone(); joint.name = name;
    normalized.updateMatrixWorld(true);
    joint.position.copy(parent.worldToLocal(new THREE.Vector3(x, y, z)));
    parent.add(joint); bones[name.toLowerCase()] = joint; return joint;
  };
  addBone('Torso',0,3.1); addBone('Head',0,4.2); addBone('Neck',0,4.0);
  for (const side of ['L','R']) {
    const sign = side === 'L' ? 1 : -1;
    addBone(`Shoulder${side}`,sign*0.25,3.75);
    const upper = addBone(`UpperArm${side}`,sign*0.3,3.5,0,bones.torso);
    const lower = addBone(`LowerArm${side}`,sign*0.4,2.95,0,upper);
    addBone(`Palm${side}`,sign*0.5,2.35,0,lower);
    addBone(`UpperLeg${side}`,sign*0.16,2.1);
    addBone(`LowerLeg${side}`,sign*0.17,1.25);
    addBone(`Foot${side}`,sign*0.18,0.05);
  }
  attachAvatarOutfit({ THREE, normalized, bones });
  normalized.updateMatrixWorld(true);
  // The whole outfit is baked into one skinned, vertex-coloured mesh; parts say what is where.
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  assert.ok(baked?.isSkinnedMesh, 'outfit is one skinned mesh');
  assert.equal(normalized.children.length && baked.material.vertexColors, true);
  const part = name => baked.userData.parts.find(entry => entry.name === `outfit-${name}`);
  for (const name of ['smooth-shirt-torso','round-trouser-pelvis','continuous-sleeve-l','swept-side-part','oval-face','breast-pocket','collar','smooth-hand-l','continuous-trouser-l','round-sneaker-l','sneaker-sole-l']) {
    assert.ok(part(name), `missing ${name}`);
  }
  assert.equal(part('smooth-shirt-torso').geometryType,'LatheGeometry');
  assert.equal(part('round-trouser-pelvis').position[1],-0.76);
  assert.equal(part('round-sneaker-l').bone,'FootL');
  assert.equal(part('oval-face').bone,'Head');
  assert.equal(part('smooth-hand-l').bone,'PalmL');
  assert.equal(part('smooth-shirt-torso').color,0xc2b59d);
  assert.equal(part('round-trouser-pelvis').color,0x63666b);
  assert.equal(part('round-sneaker-l').color,0x303336);
  assert.equal(part('oval-face').color,0xd9aa8b);
  assert.ok(part('eye-glint').unlit, 'eye glints stay unlit');
  assert.ok(part('collar').doubleSided && part('swept-lock-0').doubleSided);
  assert.equal(baked.userData.parts.filter(entry => entry.name === 'outfit-almond-eye').length, 2);
  // Only the baked mesh is drawn; the apron is its own cloth, hidden until he wears it.
  const leftovers = []; normalized.traverse(node => { if (node.isMesh && node.name.startsWith('outfit-') && node !== baked && !(node.name === 'outfit-apron' && !node.visible)) leftovers.push(node.name); });
  assert.deepEqual(leftovers, []);
  // Rigid pieces ride their old bones: the face follows the animated head.
  const face = part('oval-face'), at = () => { normalized.updateMatrixWorld(true); baked.skeleton.update(); return baked.getVertexPosition(face.vertexStart, new THREE.Vector3()); };
  const faceBefore = at(); bones.head.position.x += 0.2;
  assert.ok(Math.abs(at().x - faceBefore.x - 0.2) < 1e-4, 'baked face moves with the Head bone');
  bones.head.position.x -= 0.2;
  const weights = baked.geometry.getAttribute('skinWeight'), position = baked.geometry.getAttribute('position');
  for (const side of ['l','r']) {
    const sleeve = baked, info = part('continuous-sleeve-' + side);
    const first = info.vertexStart, last = info.vertexStart + info.vertexCount - 1;
    assert.ok(sleeve.isSkinnedMesh);
    assert.equal(sleeve.parent, bones.torso);
    for (const bone of [bones.torso,bones['upperarm'+side],bones['lowerarm'+side],bones['palm'+side]]) assert.ok(sleeve.skeleton.bones.includes(bone));
    assert.ok(Array.from({length:info.vertexCount}, (_,i) => first+i).some(i => weights.getY(i)>0 && weights.getZ(i)>0));
    const slot = baked.geometry.getAttribute('skinIndex'), palm = bones['palm'+side], lower = bones['lowerarm'+side];
    assert.equal(sleeve.skeleton.bones[slot.getW(last)], palm, 'cuff tip follows the palm');
    assert.equal(weights.getW(last), 1);
    const wrist = bones.torso.worldToLocal(palm.getWorldPosition(new THREE.Vector3()));
    const elbow = bones.torso.worldToLocal(lower.getWorldPosition(new THREE.Vector3()));
    const axis = wrist.clone().sub(elbow).normalize();
    const tip = new THREE.Vector3().fromBufferAttribute(position, last);
    assert.ok(Math.abs(tip.clone().sub(wrist).dot(axis) - 0.13) < 1e-5);
    assert.ok(tip.distanceTo(new THREE.Vector3().fromBufferAttribute(position, last-1)) < 1e-5);
    const sample = () => {
      normalized.updateMatrixWorld(true);
      sleeve.skeleton.update();
      return sleeve.getVertexPosition(first + Math.floor(info.vertexCount * 0.72), new THREE.Vector3());
    };
    const before = sample();
    bones['lowerarm'+side].rotation.z += 0.5;
    assert.ok(sample().distanceTo(before) > 0.01);
    const cuffTip = () => {
      normalized.updateMatrixWorld(true);
      sleeve.skeleton.update();
      return sleeve.getVertexPosition(last, new THREE.Vector3());
    };
    const beforePalm = cuffTip();
    palm.rotation.z += 0.5;
    assert.ok(cuffTip().distanceTo(beforePalm) > 0.01);
  }
});

test('leash sags when slack, goes straight as a dog lags, and has 10 segments', async () => {
  const { leashSag, fillLeashCenters, LEASH_RINGS } = await import('./avatar_leashes.js');
  assert.equal(LEASH_RINGS - 1, 10);
  assert.ok(leashSag(60, 105) > leashSag(90, 105), 'more slack hangs lower');
  assert.equal(leashSag(105, 105), 0, 'taut rope is straight');
  assert.equal(leashSag(140, 105), 0, 'a lagging dog never bends the rope past straight');
  const centers = Array.from({ length: LEASH_RINGS }, () => ({ x:0, y:0, z:0 }));
  const hand = { x:0, y:100, z:0 }, tip = { x:80, y:60, z:10 };
  fillLeashCenters(centers, hand, tip, leashSag(81, 105));
  assert.deepEqual(centers[0], hand);
  assert.ok(Math.abs(centers.at(-1).x - tip.x) < 1e-9 && Math.abs(centers.at(-1).y - tip.y) < 1e-9 && Math.abs(centers.at(-1).z - tip.z) < 1e-9, 'harness end stays attached');
  const mid = centers[5], chordY = (hand.y + tip.y) / 2;
  assert.ok(mid.y < chordY - 5, 'slack leash hangs below the chord');
  fillLeashCenters(centers, hand, tip, 0);
  assert.ok(Math.abs(centers[5].y - chordY) < 1e-9, 'taut leash lies on the chord');
});

test('world leashes stay attached to both hands and tips while slack and taut', { skip:!process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE).href);
  const { createWorldLeashes, WORLD_RINGS } = await import('./avatar_leashes.js');
  const rig = createWorldLeashes({ THREE, scene:new THREE.Scene() });
  const hands = [new THREE.Vector3(-10,100,0), new THREE.Vector3(10,100,0)];
  const ring = (mesh, index) => {
    const p = mesh.geometry.userData.positionBuffer, c = [0,0,0];
    for (let side = 0; side < 6; side++) for (let k = 0; k < 3; k++) c[k] += p[(index*6+side)*3+k] / 6;
    return c;
  };
  for (const [gap, taut] of [[70,false],[200,false],[90,true]]) {
    const tips = [new THREE.Vector3(-30,50,gap), new THREE.Vector3(35,52,gap-5)];
    for (let frame = 0; frame < 20; frame++) rig.update({ hands, tips, taut:[taut,taut], amounts:[1,1] });
    rig.meshes.forEach((mesh, i) => {
      const hand = ring(mesh, 0), tip = ring(mesh, WORLD_RINGS - 1), expectedHand = hands[i], expectedTip = tips[i];
      assert.ok(Math.hypot(hand[0]-expectedHand.x, hand[1]-expectedHand.y, hand[2]-expectedHand.z) < 0.01, 'hand end attached');
      assert.ok(Math.hypot(tip[0]-expectedTip.x, tip[1]-expectedTip.y, tip[2]-expectedTip.z) < 0.01, 'harness end attached');
    });
  }
});

test('three characters stay inside the draw-call budget (was about 82 calls, now at most 25)', { skip:!process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE).href);
  const { attachAvatarOutfit } = await import('./avatar_outfit.js');
  const { makeDogRig } = await import('./dog_rig.js');
  const { createWorldLeashes } = await import('./avatar_leashes.js');
  const normalized = new THREE.Group(), bones = {};
  const addBone = (name, x, y, z = 0, parent = normalized) => {
    const joint = new THREE.Bone(); joint.name = name;
    normalized.updateMatrixWorld(true);
    joint.position.copy(parent.worldToLocal(new THREE.Vector3(x, y, z)));
    parent.add(joint); bones[name.toLowerCase()] = joint; return joint;
  };
  addBone('Torso',0,3.1); addBone('Head',0,4.2); addBone('Neck',0,4.0);
  for (const side of ['L','R']) {
    const sign = side === 'L' ? 1 : -1;
    const upper = addBone(`UpperArm${side}`,sign*0.3,3.5,0,bones.torso);
    addBone(`Palm${side}`,sign*0.5,2.35,0,addBone(`LowerArm${side}`,sign*0.4,2.95,0,upper));
    addBone(`UpperLeg${side}`,sign*0.16,2.1); addBone(`LowerLeg${side}`,sign*0.17,1.25); addBone(`Foot${side}`,sign*0.18,0.05);
  }
  attachAvatarOutfit({ THREE, normalized, bones });
  const count = (root) => { let meshes = 0; root.traverse(node => { if (node.isMesh && node.visible) meshes++; }); return meshes; };
  const outfit = count(normalized);
  const dogs = ['狗-1','狗-2'].map(id => count(makeDogRig(THREE, { id }).root));
  const leashes = createWorldLeashes({ THREE, scene:new THREE.Scene() }).meshes.length;
  // The avatar's own GLB adds 6 skinned meshes (3 of them hidden-material when the outfit covers them).
  const glb = 6, total = glb + outfit + dogs[0] + dogs[1] + leashes;
  // The cap and the day pack are two extra single-draw meshes so they can be taken off (setGear) or hidden when seated.
  let gearMeshes = 0; normalized.traverse(node => { if (node.isMesh && node.visible && /^hike-/.test(node.name)) gearMeshes++; });
  assert.equal(gearMeshes, 2, 'cap and day pack are one mesh each');
  assert.equal(outfit - gearMeshes, 1, 'whole outfit (sleeves, trousers, shirt, shoes, hands, face, hair) is one skinned mesh');
  assert.ok(dogs.every(n => n <= 7), `each dog is at most 7 calls (4 legs, head, body, tail): ${dogs}`);
  assert.equal(leashes, 2);
  assert.ok(total <= 25, `characters cost ${total} draw calls, budget is 25`);
});

test('leash ends on the harness buckle of the real dog rig', { skip:!process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE).href);
  const { makeDogRig } = await import('./dog_rig.js');
  const { worldDogTip } = await import('./avatar_leashes.js');
  for (const id of ['狗-1','狗-2']) {
    const rig = makeDogRig(THREE, { id });
    rig.root.position.set(120, 0, -40); rig.root.rotation.y = 0.7; rig.update(1/60, { state:'walk', speed:120, phase:1 });
    rig.root.updateMatrixWorld(true);
    const tip = worldDogTip(THREE, rig.root);
    const body = rig.root.getObjectByName('body'), merged = body.children.find(c => c.userData.mergedRanges?.['webbing-buckle']);
    const [a, b] = merged.userData.mergedRanges['webbing-buckle'], p = merged.geometry.attributes.position, v = new THREE.Vector3();
    let top = -Infinity, centre = new THREE.Vector3();
    for (let i = a; i < b; i++) { v.fromBufferAttribute(p, i).applyMatrix4(merged.matrixWorld); if (v.y > top) { top = v.y; centre.copy(v); } }
    assert.ok(tip.distanceTo(centre) < 0.6, `${id}: rope end sits on the buckle (${tip.distanceTo(centre).toFixed(2)} cm)`);
  }
});

test('mitten hands, soled shoes with toe spring, shoulder caps and one-sided pockets', { skip:!process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE).href);
  const { attachAvatarOutfit } = await import('./avatar_outfit.js');
  const normalized = new THREE.Group(), bones = {};
  const addBone = (name, x, y, z = 0, parent = normalized) => {
    const joint = new THREE.Bone(); joint.name = name;
    normalized.updateMatrixWorld(true);
    joint.position.copy(parent.worldToLocal(new THREE.Vector3(x, y, z)));
    parent.add(joint); bones[name.toLowerCase()] = joint; return joint;
  };
  addBone('Torso',0,3.1); addBone('Head',0,4.2); addBone('Neck',0,4.0);
  for (const side of ['L','R']) {
    const sign = side === 'L' ? 1 : -1;
    const upper = addBone(`UpperArm${side}`,sign*0.3,3.5,0,bones.torso);
    addBone(`Palm${side}`,sign*0.5,2.35,0,addBone(`LowerArm${side}`,sign*0.4,2.95,0,upper));
    addBone(`UpperLeg${side}`,sign*0.16,2.1); addBone(`LowerLeg${side}`,sign*0.17,1.25); addBone(`Foot${side}`,sign*0.18,0.05);
  }
  attachAvatarOutfit({ THREE, normalized, bones });
  const baked = bones.torso.children.find(child => child.name === 'outfit-baked');
  const parts = baked.userData.parts, part = name => parts.find(entry => entry.name === `outfit-${name}`);
  // Read a part back in its bone's frame (the bake stores torso-space positions).
  const local = (name) => {
    const info = part(name), boneNode = bones[info.bone.toLowerCase()], p = baked.geometry.attributes.position, out = [];
    normalized.updateMatrixWorld(true);
    const toBone = new THREE.Matrix4().copy(boneNode.matrixWorld).invert().multiply(bones.torso.matrixWorld);
    for (let i = info.vertexStart; i < info.vertexStart + info.vertexCount; i++) out.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(toBone));
    return out;
  };
  for (const side of ['l','r']) {
    assert.ok(part(`shoulder-cap-${side}`), 'shoulder cap covers the sleeve root');
    assert.ok(part(`thumb-${side}`) && part(`smooth-hand-${side}`).geometryType === 'BufferGeometry', 'lofted mitten with a thumb');
    const upper = local(`round-sneaker-${side}`), sole = local(`sneaker-sole-${side}`);
    const low = pts => Math.min(...pts.map(v => v.z)), high = pts => Math.max(...pts.map(v => v.z));
    assert.ok(low(sole) < low(upper) - 0.02, 'the outsole is the lowest part of the shoe');
    assert.ok(Math.abs(low(sole) + 0.116) < 0.01, 'sole bottom keeps the old ground contact (ankle grounding unchanged)');
    const toeBottom = Math.min(...sole.filter(v => v.y > 0.57).map(v => v.z));
    assert.ok(toeBottom > low(sole) + 0.01, 'the toe springs up off the ground');
    const heelTop = Math.max(...upper.filter(v => v.y < 0.1).map(v => v.z)), toeTop = Math.max(...upper.filter(v => v.y > 0.5).map(v => v.z));
    assert.ok(heelTop > toeTop + 0.05 && high(upper) < 0.16, 'upper is high at the heel collar and low over the toe');
  }
  for (const name of ['breast-pocket','breast-pocket-left','pocket-flap']) assert.equal(part(name).doubleSided, false, `${name} is one-sided (no shadow acne)`);
  assert.ok(part('collar').doubleSided);
});

test('a rope from the hand to a dog behind runs round his leg, not through it',async()=>{
  const {clearLimbs,fillLeashCenters,LEASH_RINGS}=await import('./avatar_leashes.js');
  const leg={a:{x:0,y:90,z:0},b:{x:0,y:45,z:0},r:8};
  const nodes=fillLeashCenters(Array.from({length:LEASH_RINGS},()=>({})),{x:12,y:82,z:14},{x:-24,y:40,z:-40},0);
  const depth=()=>{let worst=0;for(let i=0;i<nodes.length-1;i++)for(let k=0;k<=8;k++){
    const p=['x','y','z'].map(c=>nodes[i][c]+(nodes[i+1][c]-nodes[i][c])*k/8);
    if(p[1]>=45&&p[1]<=90)worst=Math.max(worst,leg.r-Math.hypot(p[0],p[2]));}return worst;};
  assert.ok(depth()>5,'the straight rope goes through');
  const ends=JSON.stringify([nodes[0],nodes.at(-1)]);
  clearLimbs(nodes,[leg]);
  assert.ok(depth()<3,`still ${depth()} cm deep`);
  assert.equal(JSON.stringify([nodes[0],nodes.at(-1)]),ends);
});

test('a rope to a dog on his other side goes round him in one bend, without flying out sideways',async()=>{
  const {clearLimbs,fillLeashCenters,LEASH_RINGS}=await import('./avatar_leashes.js');
  const hips={a:{x:0,y:90,z:0},b:{x:0,y:120,z:0},r:13};
  const nodes=fillLeashCenters(Array.from({length:LEASH_RINGS},()=>({})),{x:-23,y:100,z:4},{x:73,y:90,z:-6},0);
  clearLimbs(nodes,[hips]);
  for(const p of nodes)assert.ok(p.x>=-23&&p.x<=73&&Math.abs(p.z)<30,`node at ${p.x},${p.z}`);
  for(const p of nodes.slice(1,-1))if(p.y>=90&&p.y<=120)assert.ok(Math.hypot(p.x,p.z)>=13);
});

test('a rope cleared past his thigh leaves his hand in one line, without a kink back towards him',async()=>{
  const {clearLimbs,fillLeashCenters,LEASH_RINGS}=await import('./avatar_leashes.js');
  const thigh={a:{x:-9,y:95,z:0},b:{x:-9,y:50,z:6},r:8};
  const from={x:-12,y:88,z:4},to={x:-9,y:32,z:110};
  const free=fillLeashCenters(Array.from({length:LEASH_RINGS},()=>({})),from,to,0),nodes=free.map(p=>({...p}));
  clearLimbs(nodes,[thigh]);
  const aside=nodes.map((p,i)=>Math.hypot(p.x-free[i].x,p.z-free[i].z));
  assert.ok(Math.max(...aside)>1,'the rope had to move');
  for(let i=1;i<nodes.length-1;i++)assert.ok(aside[i]>=(aside[i-1]+aside[i+1])/2-.3,`kink at node ${i}: ${aside.map(v=>v.toFixed(1))}`);
});

test('both dogs on one side: the ropes say so and start in that hand; one each side: a hand each', { skip:!process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE).href);
  const { createWorldLeashes } = await import('./avatar_leashes.js');
  const scene = new THREE.Scene(), ropes = createWorldLeashes({ THREE, scene });
  // He walks towards -z (yaw 0): his right is +x.
  const hands = [new THREE.Vector3(-24,85,0), new THREE.Vector3(24,85,0)];
  const run = (x0, x1, seconds) => {
    const tips = [new THREE.Vector3(x0,38,70), new THREE.Vector3(x1,38,-60)];
    for (let i = 0; i < seconds * 60; i++) ropes.update({ hands, tips, yaw:0, dt:1/60 });
    return scene.userData.leashSide;
  };
  assert.equal(run(-45, -30, 1.2), -1);
  assert.equal(run(-45, 45, 0.2), -1, 'a moment apart is not enough to change hands');
  assert.equal(run(-45, 45, 0.5), 0);
  assert.equal(run(45, 30, 1.2), 1);
  scene.userData.leashCarry = [0, 1];
  run(45, 30, 0.1);
  for (const mesh of ropes.meshes) {
    const p = mesh.geometry.userData.positionBuffer;
    const x = [0,1,2,3,4,5].reduce((n, k) => n + p[k*3], 0) / 6;
    assert.ok(Math.abs(x - 24) < 0.1, `rope starts in the right hand (${x.toFixed(1)})`);
  }
});

test('a slack lead round his legs is a curve, not a zigzag, and keeps its ends', async t => {
  if (!process.env.HOME3D_THREE_MODULE) return t.skip('needs Three');
  const THREE = await import(pathToFileURL(process.env.HOME3D_THREE_MODULE));
  const { createWorldLeashes, WORLD_RINGS } = await import('./avatar_leashes.js');
  const V = (x,y,z) => new THREE.Vector3(x,y,z), limb = (a,b,r) => ({a:V(...a), b:V(...b), r});
  const limbs = [limb([0,90,0],[0,115,0],13), limb([0,115,0],[0,145,0],14), limb([-9,88,0],[-10,50,12],8),
    limb([9,88,0],[10,48,-10],8), limb([-10,50,12],[-11,8,18],5.5), limb([10,48,-10],[11,8,-22],5.5)];
  let sharpest = 0, jitter = 0;
  for (const tx of [-60,-45,-30,-15,0,20]) for (const tz of [20,45,70,95]) for (const hand of [[24,82,2],[-24,82,2],[21,92,-8]]) {
    const ropes = createWorldLeashes({ THREE, scene:new THREE.Scene() }), mesh = ropes.meshes[0];
    const run = dx => {
      ropes.update({ hands:[V(...hand),V(...hand)], tips:[V(tx+dx,36,tz),V(40,36,60)], body:{x:0,z:0}, limbs, dt:1 });
      const p = mesh.geometry.getAttribute('position');
      assert.equal(p.count, WORLD_RINGS * 6);
      return Array.from({length:WORLD_RINGS}, (_,r) => {
        const c = V(0,0,0);
        for (let s = 0; s < 6; s++) c.add(V(0,0,0).fromBufferAttribute(p, r*6+s));
        return c.divideScalar(6);
      });
    };
    const a = run(0), b = run(.5);
    assert.ok(a[0].distanceTo(V(...hand)) < .01 && a.at(-1).distanceTo(V(tx,36,tz)) < .01, 'ends on hand and buckle');
    for (let i = 1; i < a.length-1; i++)
      sharpest = Math.max(sharpest, a[i].clone().sub(a[i-1]).angleTo(a[i+1].clone().sub(a[i])) * 180 / Math.PI);
    a.forEach((p,i) => { jitter = Math.max(jitter, p.distanceTo(b[i])); });
  }
  assert.ok(sharpest < 12, `sharpest joint ${sharpest.toFixed(1)} degrees`);
  assert.ok(jitter < 1, `moves ${jitter.toFixed(2)} cm when a dog moves 5 mm`);
});
