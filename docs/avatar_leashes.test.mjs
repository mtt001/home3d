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
  const tipCenter = Array.from({length:6},(_,side) => [firstPositions[(48+side)*3],firstPositions[(48+side)*3+1],firstPositions[(48+side)*3+2]])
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
  assert.match(outfit,/pelvis\.scale\.set\(0\.51, 0\.33, 0\.36\)/);
  assert.match(outfit,/radiusAt\(y\) \* 0\.72 \+ 0\.008/);
  assert.match(outfit,/originalShirt\.visible = false/);
  assert.match(outfit,/originalPants\.visible = false/);
  assert.match(outfit,/CapsuleGeometry\(radius/);
  assert.match(outfit,/round-shoulder-\$\{side\}/);
  assert.match(outfit,/round-elbow-\$\{side\}/);
  assert.match(outfit,/rounded-cuff-\$\{side\}/);
  assert.match(outfit,/upper-trouser-\$\{side\}/);
  assert.match(outfit,/round-knee-\$\{side\}/);
  assert.match(outfit,/lower-trouser-\$\{side\}/);
  assert.match(outfit,/round-sneaker-\$\{side\}/);
  assert.match(outfit,/sneaker-sole-\$\{side\}/);
  assert.match(outfit,/soleColor/);
  assert.match(outfit,/material\('Hair'\)\?\.color\.set\(0x151210\)/);
  assert.doesNotMatch(outfit,/simple-eye/);
});

test('cute head fully replaces the original face and keeps animated features on Head', async () => {
  const [outfit, rig] = await Promise.all([
    readFile(new URL('./avatar_outfit.js', import.meta.url),'utf8'),
    readFile(new URL('./avatar_rig.js', import.meta.url),'utf8')
  ]);
  assert.match(outfit,/originalEyes\.visible = false/);
  assert.match(outfit,/cute-face/);
  assert.match(outfit,/dark-hair-cap/);
  assert.match(outfit,/cute-eye/);
  assert.match(outfit,/eye-glint/);
  assert.match(outfit,/rosy-cheek/);
  assert.match(outfit,/curved-smile/);
  assert.match(outfit,/SphereGeometry\(0\.43, 40, 32\)/);
  assert.match(outfit,/const head = bone\(\/\^head\$\/i\)/);
  assert.match(outfit,/upper-sleeve-\$\{side\}/);
  assert.match(outfit,/forearm-sleeve-\$\{side\}/);
  assert.match(outfit,/armBones\.add\(index\)/);
  assert.match(outfit,/legWeight > 0 \? trouserColor : shirtColor/);
  assert.match(outfit,/new THREE\.CapsuleGeometry\(radius/);
  assert.match(outfit,/startOverlap = radius \* 0\.55, endOverlap = radius \* 0\.55/);
  assert.match(outfit,/add\(upper, new THREE\.SphereGeometry\(0\.235, 20, 16\), sleeveMaterial, `round-shoulder-/);
  assert.match(outfit,/white-baseball-cap/);
  assert.match(outfit,/white-cap-visor/);
  assert.match(outfit,/face\.position\.set\(0, 0\.10, 0\.045\)/);
  assert.match(outfit,/color: 0xf2777b/);
  assert.match(rig,/bones\[`foot\.\$\{side === 'left' \? 'l' : 'r'\}`\][\s\S]*?bones\[`foot\$\{side === 'left' \? 'l' : 'r'\}`\]/);
  assert.match(rig,/seatY \+ 4\.72 - lowestFoot/);
  assert.match(rig,/canTrackWalk = poseName === 'walk'[\s\S]*?footBone\('left'\)[\s\S]*?footBone\('right'\)/);
});

test('real THREE attaches smooth shirt, animated capsules, hat and sneakers to their bones', { skip:!process.env.THREE_MODULE }, async () => {
  const THREE = await import(pathToFileURL(process.env.THREE_MODULE).href);
  const { attachAvatarOutfit } = await import('./avatar_outfit.js');
  const normalized = new THREE.Group(), bones = {};
  const addBone = (name, x, y, z = 0) => {
    const joint = new THREE.Bone(); joint.name = name; joint.position.set(x, y, z);
    normalized.add(joint); bones[name.toLowerCase()] = joint; return joint;
  };
  addBone('Torso',0,3.1); addBone('Head',0,4.2); addBone('Neck',0,4.0);
  for (const side of ['L','R']) {
    const sign = side === 'L' ? 1 : -1;
    addBone(`Shoulder${side}`,sign*0.25,3.75);
    addBone(`UpperArm${side}`,sign*0.3,3.5);
    addBone(`LowerArm${side}`,sign*0.4,2.95);
    addBone(`Palm${side}`,sign*0.5,2.35);
    addBone(`UpperLeg${side}`,sign*0.16,2.1);
    addBone(`LowerLeg${side}`,sign*0.17,1.25);
    addBone(`Foot${side}`,sign*0.18,0.05);
  }
  attachAvatarOutfit({ THREE, normalized, bones });
  normalized.updateMatrixWorld(true);
  for (const name of ['smooth-shirt-torso','round-trouser-pelvis','upper-sleeve-l','white-baseball-cap','white-cap-visor','round-sneaker-l','sneaker-sole-l']) {
    const mesh = normalized.getObjectByName(`outfit-${name}`);
    assert.ok(mesh, `missing ${name}`);
  }
  assert.equal(normalized.getObjectByName('outfit-smooth-shirt-torso').geometry.type,'LatheGeometry');
  assert.equal(normalized.getObjectByName('outfit-round-trouser-pelvis').position.y,-0.74);
  assert.equal(normalized.getObjectByName('outfit-upper-sleeve-l').geometry.type,'CapsuleGeometry');
  assert.equal(normalized.getObjectByName('outfit-round-sneaker-l').parent,bones.footl);
  assert.equal(normalized.getObjectByName('outfit-cute-face').parent,bones.head);
  assert.equal(normalized.getObjectByName('outfit-forearm-sleeve-l').parent,bones.lowerarml);
});
