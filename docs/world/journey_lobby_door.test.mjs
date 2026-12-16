// The 1F lobby's north door and the colliders measured in the RENDERED scene (the browser's scene graph), so the audit cannot disagree
// with the page again. Browser figures are scene cm; the page's scene origin is the plan shifted by (435, 309).
import test from 'node:test';
import assert from 'node:assert/strict';
import {lobbyDoorTarget,lobbyDoorLeaf,leafTooClose,LOBBY_OPEN_R,pergolaPosts,activeColliders,bodyHits} from './journey_colliders.js';
import {setLiftDoors,solidAt,solidsAround} from './journey_view.js';

const CX=435,CZ=309;

test('rendered pergola posts (13, measured in the page scene) match the collider list centre for centre',()=>{
  const rendered=[[466,-728],[615,-988],[258,-847],[407,-1107],[50,-966],[198,-1226],[-176,-1184],[81,-1339],[-300,-1389],[-43,-1544],[-436,-1610],[-393,-1315],[-501,-1595]]
    .map(([x,z])=>[x+CX,z+CZ]);
  const mine=pergolaPosts().map(b=>[(b.lo[0]+b.hi[0])/2,(b.lo[2]+b.hi[2])/2]);
  assert.equal(mine.length,rendered.length);
  for(const r of rendered)assert.ok(mine.some(m=>Math.hypot(m[0]-r[0],m[1]-r[1])<3),'rendered post '+r+' has a collider');
});

test('the open lobby door leaf matches the leaf in the page scene (x 593..597, z -788..-648 -> plan x 1028..1032, z -479..-339)',()=>{
  const b=lobbyDoorLeaf(true);
  assert.ok(Math.abs(b.lo[0]-(593+CX))<5&&Math.abs(b.hi[0]-(597+CX))<5,'x '+b.lo[0]+'..'+b.hi[0]);
  assert.ok(Math.abs(b.lo[2]-(-788+CZ))<5&&Math.abs(b.hi[2]-(-648+CZ))<5,'z '+b.lo[2]+'..'+b.hi[2]);
  assert.equal(b.hi[1],-1020+230-0);
});

test('the lobby door opens before anyone reaches it and stays open while the lens is near (never half-swung across it)',()=>{
  const door=[1100,-1020,-340];
  assert.equal(lobbyDoorTarget([[1100,-1020,-340-LOBBY_OPEN_R-50]],null,false),false);
  assert.equal(lobbyDoorTarget([[1100,-1020,-340-LOBBY_OPEN_R+50]],null,false),true);
  // the party walks on (700..900 cm away): it stays open once open
  assert.equal(lobbyDoorTarget([[1100,-1020,-340-800]],null,true),true);
  // far away it closes, unless the lens is still near the door
  assert.equal(lobbyDoorTarget([[1100,-1020,-340-1300]],null,true),false);
  assert.equal(lobbyDoorTarget([[1100,-1020,-340-1300]],[1070,-860,-340-300],true),true);
  assert.deepEqual(door.length,3);
});

test('the open leaf is a camera solid with a keep-out border, and a body collider; the lens near it hides the slab',()=>{
  setLiftDoors(null,true);
  const leaf=lobbyDoorLeaf(true);
  const cam=[leaf.hi[0]+12,-900,(leaf.lo[2]+leaf.hi[2])/2];
  assert.ok(solidAt(cam,0,solidsAround([1100,-1020,-340])),'a lens 12 cm beside the open leaf is inside the keep-out border');
  assert.ok(bodyHits([leaf.hi[0]+10,-1060,-400],25,45,activeColliders(null,1,true)),'a dog beside the open leaf collides');
  assert.equal(leafTooClose(cam,true),true);
  assert.equal(leafTooClose([leaf.hi[0]+300,-900,-400],true),false);
  setLiftDoors(null,true);
});

test('the open lobby leaf fades out when the lens is within 3 m and is fully drawn beyond',async()=>{
  const {leafOpacity,LEAF_FADE_FAR}=await import('./journey_colliders.js');
  const leaf=lobbyDoorLeaf(true),mid=(leaf.lo[2]+leaf.hi[2])/2;
  assert.equal(leafOpacity([leaf.hi[0]+LEAF_FADE_FAR+20,-900,mid],true),1);
  assert.equal(leafOpacity([leaf.hi[0]+10,-900,mid],true),0);
  const half=leafOpacity([leaf.hi[0]+225,-900,mid],true);
  assert.ok(half>0&&half<1,'smooth between 1.5 m and 3 m: '+half);
  assert.ok(leafOpacity([leaf.hi[0]+260,-900,mid],true)>leafOpacity([leaf.hi[0]+200,-900,mid],true));
});
