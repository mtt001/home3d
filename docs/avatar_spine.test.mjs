import test from 'node:test';
import assert from 'node:assert/strict';
import {spineShares,SPINE_LIMITS} from './avatar_spine.js';
import {standPose,copyPose,lerpPose,makePose,FITNESS,movePose} from './avatar_exercise.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);

test('the cloth shares add to one: pelvis at the hem, chest at the collar',()=>{
  for(let y=-1.1;y<=1;y+=.02){
    const s=spineShares(y);
    assert.ok(s.every(v=>v>=-1e-9&&v<=1+1e-9)&&Math.abs(s[0]+s[1]+s[2]-1)<1e-9,'y '+y);
  }
  assert.deepEqual(spineShares(-.85),[1,0,0]);
  assert.deepEqual(spineShares(.6),[0,0,1]);
});

test('no existing pose asks for a bend; poses carry and blend it',()=>{
  const p=standPose();
  assert.ok(p.spineBend===0&&p.spineSide===0&&p.spineTwist===0);
  for(const m of FITNESS)assert.equal(movePose(makePose(),m,1).spineBend,0,m.id);
  const a=standPose(),b=standPose();b.spineBend=.8;
  assert.equal(lerpPose(makePose(),a,b,.5).spineBend,.4);
  assert.equal(copyPose(makePose(),b).spineBend,.8);
});

test('on the rig: zero is untouched, limits hold, the hem stays while the chest goes over, and it all comes back',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE}=await load();
  const {createSpine}=await import('./avatar_spine.js');
  const torso=bone('torso'),base=torso.getObjectByName('spine-base'),mid=torso.getObjectByName('spine-mid');
  assert.ok(base&&mid);
  let mesh;avatar.root.traverse(n=>{if(n.name==='outfit-baked')mesh=n;});
  const shirt=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  avatar.root.updateMatrixWorld(true);mesh.skeleton.update();
  const all=()=>Array.from({length:shirt.vertexCount},(_,i)=>mesh.getVertexPosition(shirt.vertexStart+i,new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
  const before=all(),q=torso.quaternion.clone(),at=torso.position.clone();
  const rest=mesh.geometry.attributes.position,lowest=Math.min(...before.map((_,i)=>rest.getY(shirt.vertexStart+i)));
  const hem=before.map((_,i)=>i).filter(i=>rest.getY(shirt.vertexStart+i)<lowest+.05);
  const top=before.map((_,i)=>i).filter(i=>rest.getY(shirt.vertexStart+i)>.6);
  const spine=createSpine(THREE,torso);
  spine.set(0,0,0);
  assert.ok(torso.quaternion.equals(q)&&torso.position.equals(at));
  spine.set(9,-9,9);
  assert.deepEqual([spine.bend,spine.side,spine.twist],[SPINE_LIMITS.bend[1],SPINE_LIMITS.side[0],SPINE_LIMITS.twist[1]]);
  spine.set(.8);
  avatar.root.updateMatrixWorld(true);mesh.skeleton.update();
  const bent=all(),moved=list=>Math.max(...list.map(i=>bent[i].distanceTo(before[i])));
  assert.ok(moved(hem)<1e-4,'hem moved '+moved(hem));
  assert.ok(moved(top)>.2,'collar '+moved(top));
  spine.clear();
  assert.ok(torso.quaternion.equals(q)&&torso.position.equals(at));
  assert.ok(base.position.length()===0&&mid.quaternion.w===1);
});
