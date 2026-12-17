import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {solveTwoBone,createAvatarGait,createArmReach} from './avatar_rig.js';

const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const S={x:0,y:140,z:0},U=28,F=26,pole={x:.5,y:-1,z:.3};

test('two-bone solve lands the wrist on reachable goals with both bone lengths kept',()=>{
  for(const goal of [{x:15,y:105,z:-28},{x:5,y:120,z:-40},{x:-10,y:110,z:-20},{x:30,y:150,z:-10},{x:0,y:96,z:-25}]){
    const r=solveTwoBone(S,U,F,goal,pole);
    assert.equal(r.clamped,false);
    assert.ok(d(r.wrist,goal)<1e-6,JSON.stringify(goal));
    assert.ok(Math.abs(d(S,r.elbow)-U)<1e-6&&Math.abs(d(r.elbow,r.wrist)-F)<1e-6);
    // The elbow bends towards the pole side, never across it.
    const mid={x:(S.x+goal.x)/2,y:(S.y+goal.y)/2,z:(S.z+goal.z)/2};
    assert.ok((r.elbow.x-mid.x)*pole.x+(r.elbow.y-mid.y)*pole.y+(r.elbow.z-mid.z)*pole.z>=-1e-6);
  }
});

test('two-bone solve clamps out-of-reach and too-close goals onto the arm shell',()=>{
  const far={x:0,y:40,z:-60},r=solveTwoBone(S,U,F,far,pole);
  assert.equal(r.clamped,true);
  assert.ok(Math.abs(d(S,r.wrist)-(U+F)*.995)<1e-6,'stretched almost straight towards the goal');
  const cos=((r.wrist.x-S.x)*(far.x-S.x)+(r.wrist.y-S.y)*(far.y-S.y)+(r.wrist.z-S.z)*(far.z-S.z))/(d(S,r.wrist)*d(S,far));
  assert.ok(cos>1-1e-9,'points straight at the goal');
  assert.ok(Math.abs(r.short-(d(S,far)-(U+F)*.995))<1e-6);
  const near=solveTwoBone(S,U,F,{x:.5,y:140,z:-.5},pole);
  assert.equal(near.clamped,true);
  assert.ok(d(S,near.wrist)>=Math.abs(U-F)&&Number.isFinite(near.elbow.x));
  const same=solveTwoBone(S,U,F,S,{x:0,y:-1,z:0});
  assert.ok([same.elbow.x,same.elbow.y,same.elbow.z,same.wrist.x].every(Number.isFinite),'degenerate goal stays finite');
});

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
async function rig(){
  const T=await import(pathToFileURL(modulePath));
  const {GLTFLoader}=await import(pathToFileURL(modulePath.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')));
  const file=readFileSync(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
  const model=gltf.scene,root=new T.Group(),bones={};root.add(model);
  const mixer=new T.AnimationMixer(model);
  mixer.clipAction(gltf.animations.find(c=>/idle/i.test(c.name))).play();mixer.update(3.3);
  model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true);
  const scale=170/(bounds.max.y-bounds.min.y);
  model.scale.multiplyScalar(scale);model.rotation.y=Math.PI;model.position.y=-bounds.min.y*scale;
  model.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  root.position.set(300,0,-120);root.rotation.y=.7;root.updateMatrixWorld(true);
  const {parts}=createAvatarGait({THREE:T,model,bones,root});
  return {T,root,parts};
}

test('reachTo on the real avatar: < 3 cm for reachable targets, graceful clamp otherwise, full restore',{skip:!modulePath},async()=>{
  const {T,root,parts}=await rig();
  const arms=createArmReach({THREE:T,root,parts}),at=b=>b.getWorldPosition(new T.Vector3());
  const before=[parts.palmL,parts.palmR,parts.armL,parts.armR].map(at);
  for(const side of ['L','R']){
    const sign=side==='R'?1:-1;
    for(const local of [[sign*25,100,-35],[sign*30,125,-30],[sign*12,100,-38],[sign*35,140,-10]]){
      const target=root.localToWorld(new T.Vector3(...local));
      const r=arms.reachTo(target,side);
      assert.ok(r.reachable,`${side} ${local} unreachable, error ${r.error}`);
      assert.ok(r.error<3&&at(side==='R'?parts.palmR:parts.palmL).distanceTo(target)<3,`${side} ${local} error ${r.error}`);
      arms.restore();
    }
    // Palm-face contact with an oriented hand (palm down, fingers forward).
    const hand=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3(1,0,0).applyQuaternion(root.quaternion),new T.Vector3(0,0,-1).applyQuaternion(root.quaternion),new T.Vector3(0,1,0)));
    const contact=new T.Vector3(0,.2,-.075),target=root.localToWorld(new T.Vector3(sign*22,100,-40));
    arms.reachTo(target,side,{hand,contact});
    const palm=side==='R'?parts.palmR:parts.palmL;
    assert.ok(palm.localToWorld(contact.clone()).distanceTo(target)<3,'the palm face, not the wrist, touches');
    arms.restore();
    // Unreachable: the floor far in front. The arm points at it, stretched, and stays finite.
    const far=root.localToWorld(new T.Vector3(sign*20,0,-150));
    const r=arms.reachTo(far,side);
    assert.equal(r.reachable,false);
    assert.ok(r.error>50&&Number.isFinite(r.error));
    const shoulder=at(side==='R'?parts.armR:parts.armL),wrist=at(palm);
    const dir=wrist.clone().sub(shoulder).normalize(),want=far.clone().sub(shoulder).normalize();
    assert.ok(dir.dot(want)>.99,'clamped reach still points at the target');
    arms.restore();
  }
  [parts.palmL,parts.palmR,parts.armL,parts.armR].forEach((b,i)=>assert.ok(at(b).distanceTo(before[i])<1e-3));
});
