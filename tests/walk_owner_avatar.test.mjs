import test from 'node:test';
import assert from 'node:assert/strict';
import {createWalkAvatar} from '../docs/walk3d/owner_avatar.js';

class Vector3 {
  constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}
  copy(v){Object.assign(this,v);return this;}
  setScalar(s){this.x=this.y=this.z=s;return this;}
}
class Group {
  constructor(){this.position=new Vector3();this.scale=new Vector3();this.children=[];this.rotation={};}
  add(n){if(n.parent)n.parent.children=n.parent.children.filter(c=>c!==n);this.children.push(n);n.parent=this;}
  traverse(fn){fn(this);this.children.forEach(c=>c.traverse(fn));}
  updateMatrixWorld(){}
  localToWorld(v){return v;}
}
test('owner loads lazily, poses in centimetre space, and exposes animated palms',async()=>{
  const scene=new Group(),fallback=new Group(),rigRoot=new Group();
  fallback.userData={pose(){}};
  const palms=['PalmL','PalmR'].map(name=>Object.assign(new Group(),{name,isBone:true}));
  const feet=['FootL','FootR'].map(name=>Object.assign(new Group(),{name,isBone:true}));
  [...palms,...feet].forEach(p=>rigRoot.add(p));
  let loads=0,pose;
  const owner=createWalkAvatar({THREE:{Group,Vector3},scene,fallback,createRig:()=>({
    root:rigRoot,load:async()=>{loads++;},update:p=>{pose=p;}
  })});
  const frame={position:new Vector3(4,2,8),direction:new Vector3(1,0,0),walking:true,visible:false,dt:.02};
  owner.update(frame);assert.equal(loads,0);assert.equal(owner.feet,null);
  owner.update({...frame,visible:true});await Promise.resolve();
  const hands=owner.update({...frame,visible:true});
  assert.equal(loads,1);assert.equal(owner.root.scale.x,.01);
  assert.deepEqual(owner.root.position,frame.position);
  assert.equal(pose.walking,true);assert.equal(pose.yaw,Math.PI/2);
  assert.equal(hands.length,2);
  assert.deepEqual(owner.feet,feet);
  assert.equal(owner.update(frame),null);
});
test('failed loading retains the procedural fallback',async()=>{
  const fallback=new Group();fallback.userData={pose(){}};
  const owner=createWalkAvatar({THREE:{Group,Vector3},scene:new Group(),fallback,
    createRig:()=>({root:new Group(),load:async()=>{throw Error('offline');}})});
  const frame={position:new Vector3(),direction:new Vector3(0,0,-1),visible:true};
  owner.update(frame);await Promise.resolve();await Promise.resolve();
  assert.equal(owner.failed,true);
  assert.equal(owner.feet,null);
  assert.equal(owner.update(frame).length,2);
});
