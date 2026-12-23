import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
import {createPetStroke,createPetRelease,petHandWeight,PET_TIME,PET_LOOK} from './pet_stroke.js';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('the hand is off her before he stands up',()=>{
  assert.equal(petHandWeight(0),0);
  assert.equal(petHandWeight(2),1);
  assert.equal(petHandWeight(PET_TIME-.6),0,'he stands during the last 0.9 s');
});
for(const id of ['狗-1','狗-2'])test(id+': strokes stay on her coat, move without jumps and come from below',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),{root}=makeDogRig(T,{id});
  root.updateMatrixWorld(true);
  const head=root.getObjectByName('head'),shoulder=head.localToWorld(new T.Vector3(30,40,30));
  const stroke=createPetStroke(T);stroke.bake(root,shoulder);
  const at=new T.Vector3(),up=new T.Vector3(),last=new T.Vector3(),ray=new T.Raycaster();
  const meshes=[];root.traverse(o=>{if(o.isMesh&&!/leg|tail/.test(o.name))meshes.push(o);});
  const seen=[];
  for(let age=.6;age<5.7;age+=1/30){
    stroke.at(age,at,up,1);
    assert.ok(Math.abs(up.length()-1)<1e-4);
    if(age>.6)assert.ok(at.distanceTo(last)<2.6,`jump ${at.distanceTo(last)} at ${age}`);
    last.copy(at);
    if(age<1.15||age>5.35)continue;
    ray.set(at.clone().addScaledVector(up,12),up.clone().negate());
    const hit=ray.intersectObjects(meshes,false)[0];
    assert.ok(hit,'over her at '+age);
    const gap=hit.distance-12;
    assert.ok(gap>-1.6&&gap<3,`gap ${gap.toFixed(1)} at ${age.toFixed(2)}`);
    seen.push(at.clone());
  }
  const span=new T.Box3().setFromPoints(seen).getSize(new T.Vector3());
  assert.ok(Math.max(span.x,span.y,span.z)>8,'more than a pat on one spot');
  // Approach: beside and below the first touch, never down onto her eyes from above.
  const first=stroke.at(1.15,new T.Vector3(),up),start=stroke.at(.6,new T.Vector3(),up);
  assert.ok(start.y<first.y+2.5);
});
test('an interrupted petting is let go of over half a second, not dropped in one frame',()=>{
  const r=createPetRelease();
  assert.equal(r.release(1/30),null);
  r.keep({bend:1,weight:1,hand:1,target:{},normal:{}},2);
  let bend=1,hand=1,frames=0,g;
  while((g=r.release(1/30))){
    assert.ok(bend-g.bend<.11&&g.bend<=bend,'no jump in the crouch');
    assert.ok(g.hand<=hand&&g.hand<=g.bend,'the hand leaves first');
    ({bend,hand}=g);frames++;
  }
  assert.ok(frames>=13&&bend<.02,frames+' '+bend);
});
test('he looks before his feet turn',()=>assert.ok(PET_LOOK>=.3&&PET_LOOK<.8));
test('a cancel holds him as he is, marked so that walking and sitting wait',()=>{
  const r=createPetRelease();r.keep({bend:.8,weight:.8,hand:.6,target:{},normal:{}},2);
  const g=r.release(0);
  assert.ok(g.releasing);assert.ok(Math.abs(g.bend-.896)<.01,'no step: '+g.bend);
});
