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
    if(age<1.15||age>4.75)continue;   // then the palm lifts off before the arm leaves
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
test('the palm stays over her coat when her neck has moved since the path was made',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),{root}=makeDogRig(T,{id:'狗-1'});
  root.updateMatrixWorld(true);
  const head=root.getObjectByName('head');
  const stroke=createPetStroke(T);stroke.bake(root,head.localToWorld(new T.Vector3(30,40,30)));
  // A swelling head: the baked path now runs inside the coat.
  head.scale.setScalar(1.15);root.updateMatrixWorld(true);
  const meshes=[];root.traverse(o=>{if(o.isMesh&&o.layers.mask&&!o.isInstancedMesh&&!/fins|whisk|harness|leg|tail/.test(o.name))meshes.push(o);});
  const at=new T.Vector3(),up=new T.Vector3(),ray=new T.Raycaster();
  let least=Infinity;
  for(let age=1.15;age<5.35;age+=1/30){
    stroke.at(age,at,up,1);
    ray.set(at.clone().addScaledVector(up,10),up.clone().negate());
    const hit=ray.intersectObjects(meshes,false)[0];
    if(hit)least=Math.min(least,hit.distance-10);
  }
  assert.ok(least>=0,'palm '+least.toFixed(2)+' cm from the skin');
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

test('both wrists follow the crouch through entry and the neck stroke',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T,bone}=await load();
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const {readFileSync}=await import('node:fs');
  const pos=n=>bone(n).getWorldPosition(new T.Vector3());
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  for(const name of ['maji','sara']){
    const dog=makeDogRig(T,{id:name==='maji'?'狗-1':'狗-2'});
    const data=readFileSync(new URL('./assets/dogs/'+name+'-sculpt-v5.glb',import.meta.url));
    dog.root.userData.mountSculpt(await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''));
    const pose={state:'sit',speed:0,x:0,y:-66,heading:Math.PI/2,mood:'pet'};
    const opt={x:0,z:0,yaw:0,visible:true,dt:1/30,dogs:[pose]};
    for(let i=0;i<70;i++){dog.update(opt.dt,pose);avatar.update(opt);}
    const stroke=createPetStroke(T),target=new T.Vector3(),normal=new T.Vector3();
    stroke.bake(dog.root,pos('upperarmr'));
    for(let i=0;i<=192;i++){
      dog.update(opt.dt,pose);dog.root.updateMatrixWorld(true);
      const age=i/30,bend=ease(age/.9)*ease((PET_TIME-age)/.9);
      stroke.at(age,target,normal);
      avatar.update({...opt,play:{phase:'pet',age,bend,weight:bend,hand:petHandWeight(age),target,normal}});
      for(const side of ['r','l']){
        const fingers=new T.Vector3(0,1,0).applyQuaternion(bone('palm'+side).getWorldQuaternion(new T.Quaternion()));
        const angle=pos('palm'+side).sub(pos('lowerarm'+side)).angleTo(fingers)*180/Math.PI;
        // The free hand lies flat on his thigh, so its wrist bends back like a resting one.
        assert.ok(angle<(side==='l'?80:40),name+' '+side+' '+age+' '+angle);
      }
    }
  }
});

test('broken off while taking the ball he stays in that pose: stroking is another one and his head jumped',()=>{
  const r=createPetRelease();r.keep({phase:'give',age:.6,bend:.9,weight:.7,target:{},normal:null},1.2);
  const g=r.release(1/60);
  assert.equal(g.phase,'give');assert.equal(g.age,.6);assert.ok(g.releasing);
});
test('getting up from an interrupted petting, he stays turned to her',()=>{
  const r=createPetRelease();
  r.keep({bend:1,weight:1,hand:1,target:{},normal:{},face:1.3},2);
  assert.equal(r.release(1/30).face,1.3);
});

for(const id of ['狗-1','狗-2'])test(id+': each stroke pauses at the neck before returning',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),{root}=makeDogRig(T,{id});
  root.updateMatrixWorld(true);
  const stroke=createPetStroke(T),head=root.getObjectByName('head');
  stroke.bake(root,head.localToWorld(new T.Vector3(30,40,30)));
  const at=t=>stroke.at(t,new T.Vector3(),new T.Vector3()).clone();
  const start=at(1.15),neck=at(1.9),pause=at(2.05);
  assert.ok(start.distanceTo(neck)>5,'the first stroke covers the coat in .75 s');
  assert.ok(neck.distanceTo(pause)<1,'pause at the neck before lifting');
  assert.ok(at(3.05).distanceTo(at(3.8))>5,'the second stroke covers the coat in .75 s');
});
