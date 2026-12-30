import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createPlayPose} from './owner_play.js';
import {createAvatarGait} from './avatar_rig.js';
import {fetchRiseBend} from './dog_play.js';
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
export async function fixture(){
  const T=await import(pathToFileURL(modulePath));
  const {GLTFLoader}=await import(pathToFileURL(modulePath.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')));
  const file=readFileSync(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const model=gltf.scene,root=new T.Group(),bones={};root.add(model);
  const mixer=new T.AnimationMixer(model);
  mixer.clipAction(gltf.animations.find(c=>/idle/i.test(c.name))).play();mixer.update(3.3);
  model.updateMatrixWorld(true);const bounds=new T.Box3().setFromObject(model,true),scale=170/(bounds.max.y-bounds.min.y);
  model.scale.multiplyScalar(scale);model.rotation.y=Math.PI;model.position.y=-bounds.min.y*scale;
  model.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  const gait=createAvatarGait({THREE:T,model,bones,root}),{parts}=gait;
  return {T,root,parts,bones,gait,pose:createPlayPose(T,root,parts,gait)};
}
test('tight fetch finishes rise continuously on the owner rig',{skip:!modulePath},async t=>{
  const {T,root,parts,bones,pose,gait}=await fixture();
  for(const fps of [30,60]){
    let hipMax=0,palmMax=0;
    for(let n=0;n<120;n++){
      const angle=n*2.39996, target=new T.Vector3(12*Math.sin(angle),30+n%12,-45+5*Math.cos(angle));
      let oldHip=null,oldPalm=null;
      const ramp=x=>{const t=Math.min(1,Math.max(0,x));return t*t*(3-2*t);};
      const sample=play=>{
        pose.apply(play);pose.head(play,1/fps);
        const hip=bones.hips?.getWorldPosition(new T.Vector3())||parts.thighR.getWorldPosition(new T.Vector3());
        const palm=parts.palmR.getWorldPosition(new T.Vector3());
        if(oldHip&&(play.phase==='pet'||play.age>=.95)){
          hipMax=Math.max(hipMax,hip.distanceTo(oldHip)*fps);
          palmMax=Math.max(palmMax,palm.distanceTo(oldPalm)*fps);
        }
        oldHip=hip;oldPalm=palm;pose.restore();gait.restore();
      };
      for(let i=0;i<=Math.round(1.75*fps);i++){
        const age=i/fps,bend=Math.min(1,Math.max(0,age/.9)),weight=ramp((age-.25)/.6)*ramp((1.75-age)/.35);
        sample({phase:'give',age:Math.max(0,age-.6),bend:bend*bend*(3-2*bend),weight,target,rest:ramp((age-.25)/.6)});
      }
      for(let i=1;i<=fps;i++){
        const age=i/fps,bend=fetchRiseBend(age);
        sample({phase:'pet',age,bend,weight:0,carrying:true,rise:true,riseTarget:target,target:null,knelt:false,gazeTarget:target});
      }
    }
    t.diagnostic(fps+' Hz hips '+hipMax.toFixed(1)+' palm '+palmMax.toFixed(1)+' cm/s');
    assert.ok(hipMax<=234&&palmMax<=468,'continuous rise');
  }
});
test('toy ready gaze stays within 150 degrees per second',{skip:!modulePath},async t=>{
  const {T,parts,bones,pose,gait}=await fixture();
  let previous=null,max=0;
  for(let i=0;i<120;i++){
    const target=new T.Vector3(i<30?80:-80,145,-55);
    const play={phase:'ready',age:i/60,weight:1,bend:0,target};
    pose.head(play,1/60);
    const q=bones.head.getWorldQuaternion(new T.Quaternion());
    if(previous)max=Math.max(max,q.angleTo(previous)*60*180/Math.PI);
    previous=q;pose.restore();gait.restore();
  }
  t.diagnostic('toy ready '+max.toFixed(1)+' degrees/s');
  assert.ok(max<=150.01);
});
test('squeeze chest faces the dog while gaze can remain on the hand',{skip:!modulePath},async()=>{
  const {T,parts,pose,gait}=await fixture();
  const gazeTarget=new T.Vector3(12,130,-35);
  let left,right;
  for(let i=0;i<90;i++){
    const target=new T.Vector3(i<45?-65:65,45,-40);
    const play={phase:'tease',age:i/30,weight:1,bend:0,squeeze:1,target,gazeTarget};
    pose.apply(play);pose.head(play,1/30);
    const a=parts.armR.getWorldPosition(new T.Vector3()).sub(parts.armL.getWorldPosition(new T.Vector3()));
    const yaw=Math.atan2(a.z,-a.x);
    if(i===44)left=yaw;if(i===89)right=yaw;
    pose.restore();gait.restore();
  }
  assert.ok(Math.abs(Math.atan2(Math.sin(left-right),Math.cos(left-right)))>.3,'chest tracks dog');
});
test('the ball has one floor endpoint and fetch emits a pet cue and two barks',()=>{
  return Promise.all([import('./dog_brain.js'),import('./dog_play.js')]).then(([{makeDogBrain},{createDogPlay}])=>{
    const raw=readFileSync(new URL('./model.json',import.meta.url),'utf8');
    const old=globalThis.dispatchEvent,events=[];
    globalThis.dispatchEvent=e=>{if(e.type==='home3d:dog-cue')events.push(e.detail);return true;};
    try{
      for(const fps of [30,60])for(const id of ['狗-1','狗-2']){
        events.length=0;
        const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed:7}),g=createDogPlay(),o={x:840,y:340,yaw:-Math.PI/2};
        g.automatic=false;assert.ok(g.start(b,o,'fetch',()=>true,id));
        let previous=null,phase='',max=0;
        for(let i=0;i<fps*60&&g.phase!=='pet';i++){
          b.update(1/fps);g.tick(1/fps,b,o,true);
          const ball=g.ball();
          if(ball&&ball.weight<.02&&(g.phase==='give'||g.phase==='pet')){
            if(previous)max=Math.max(max,Math.hypot(ball.x-previous.x,ball.y-previous.y)*fps);
            previous=ball;
          }else previous=null;
          phase=g.phase;
        }
        assert.equal(phase,'pet');assert.ok(max<60,'floor speed '+max);
        for(let i=0;i<fps;i++){b.update(1/fps);g.tick(1/fps,b,o,true);
          const ball=g.ball();if(ball&&previous)max=Math.max(max,Math.hypot(ball.x-previous.x,ball.y-previous.y)*fps);previous=ball;
        }
        assert.ok(max<60,'floor speed '+max);
        assert.equal(events.filter(e=>e.action==='pet').length,1);
        assert.deepEqual(events.filter(e=>e.action==='bark'&&e.times===2).length,1);
      }
    }finally{globalThis.dispatchEvent=old;}
  });
});
test('squeeze head turns at a bounded speed relative to the chest',{skip:!modulePath},async t=>{
  const {T,parts,bones,pose,gait}=await fixture();
  for(const fps of [30,60]){
    let previous=null,max=0;
    for(let i=0;i<Math.round(fps*2.7);i++){
      const hand=new T.Vector3(18,125,-28),dog=new T.Vector3(-55,45,-40);
      const play={phase:'tease',age:i/fps,weight:1,bend:0,squeeze:1,target:dog,gazeTarget:i/fps<1.62?hand:dog};
      pose.apply(play);pose.head(play,1/fps);
      const chest=parts.torso.getWorldQuaternion(new T.Quaternion()).invert();
      const q=bones.head.getWorldQuaternion(new T.Quaternion()).premultiply(chest);
      if(previous)max=Math.max(max,q.angleTo(previous)*fps*180/Math.PI);
      previous=q;pose.restore();gait.restore();
    }
    t.diagnostic(fps+' Hz chest-relative '+max.toFixed(1)+' degrees/s');
    assert.ok(max<=186.1);
  }
});
