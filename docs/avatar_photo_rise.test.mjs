import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {createPetRelease} from './pet_stroke.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('an interrupted photo rises gradually from the drawn crouch',{skip:!three},async t=>{
 const {avatar,bone,THREE:T}=await load(),release=createPetRelease();
 const opts={x:0,z:0,yaw:0,visible:true,dt:1/60};
 const photo={photo:true,phase:'',bend:1,weight:1};
 for(let i=0;i<60;i++)avatar.update({...opts,play:photo});
 const hip=()=>{avatar.root.updateMatrixWorld(true);return bone('hips').getWorldPosition(new T.Vector3());};
 let prev=hip(),start=prev.y,peak=0;
 release.keep(photo,0);
 for(let i=0;i<40;i++){
  const g=release.release(1/60);
  avatar.update({...opts,play:g});
  const p=hip();peak=Math.max(peak,p.distanceTo(prev));prev=p;
 }
 t.diagnostic('rise '+(prev.y-start).toFixed(2)+' cm, max step '+peak.toFixed(2)+' cm');
 assert.ok(prev.y-start>10,'must rise from a crouch');
 assert.ok(peak<8,'pelvis must not snap');
});
test('a photo stopped with his hands on the dogs rises without a jump',{skip:!three},async t=>{
 const {avatar,bone,THREE:T}=await load(),release=createPetRelease();
 const opts={x:0,z:0,yaw:0,visible:true,dt:1/60};
 // As the game builds it: one knee down, both palms on the dogs' backs, a small lean.
 const reach=(side,x)=>({side,target:new T.Vector3(x,32,-34),weight:1,style:'rest'});
 const photo={photo:true,phase:'',bend:1,weight:0,lean:.14,reaches:[reach('L',-30),reach('R',30)]};
 for(let i=0;i<90;i++)avatar.update({...opts,play:photo});
 const points=()=>{avatar.root.updateMatrixWorld(true);return ['hips','palml','palmr','footl','footr'].map(n=>bone(n).getWorldPosition(new T.Vector3()));};
 let prev=points();const start=prev[0].y;let peak=0;
 release.keep(photo,0);
 for(let i=0;i<60;i++){
  avatar.update({...opts,play:release.release(1/60)});
  const now=points();now.forEach((p,j)=>peak=Math.max(peak,p.distanceTo(prev[j])));prev=now;
 }
 t.diagnostic('rise '+(prev[0].y-start).toFixed(2)+' cm, max step '+peak.toFixed(2)+' cm');
 assert.ok(prev[0].y-start>10,'must rise from a crouch');
 assert.ok(peak<8,'hips and hands must not snap');
});

test('only a photo keeps its reaches when it lets go; petting is as it was',()=>{
 const release=createPetRelease();
 release.keep({bend:1,weight:1,phase:'pet',lean:.2,reaches:[{side:'L',target:{clone:()=>({})},weight:1}]},1);
 const g=release.release(1/60);
 assert.equal(g.reaches,undefined);assert.equal(g.lean,undefined);
});
