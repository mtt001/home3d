import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogBrain} from './dog_brain.js';
const modulePath=process.env.HOME3D_THREE_MODULE;
const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('sleep relocation discards old contact anchor for each dog', {skip:!modulePath},async()=>{
 const T=await import(pathToFileURL(modulePath).href),{makeDogRig}=await import('./dog_rig.js');
 const m=model(),b=makeDogBrain(m,m.furniture);b.setLivingRoom({hour:23});
 for(let i=0;i<12000&&!b.poses.every(p=>p.sofa==='sleep');i++)b.update(.05);
 assert.ok(b.poses.every(p=>p.sofa==='sleep'));
 for(const [i,d] of m.furniture.filter(f=>f.category==='dog').entries()){
  for(const scenario of ['drag','hidden','resume']){
   const r=makeDogRig(T,d),p={...b.poses[i]};
   r.root.position.y=p.elevation||0;
   for(let f=0;f<120;f++)r.update(1/60,p);
   const before=r.root.getObjectByName('body').getWorldPosition(new T.Vector3());
   const next={...p,x:scenario==='hidden'?p.x:p.x+480};
   if(scenario!=='resume')Object.assign(next,{sofa:null,surface:null,elevation:0,loaf:false,feet:null,jump:null});
   if(scenario==='resume')next.x=p.x+80;
   r.root.position.y=next.elevation||0;r.update(1/60,next);
   r.root.updateMatrixWorld(true);
   const after=r.root.getObjectByName('body').getWorldPosition(new T.Vector3());
   assert.ok(Math.abs(after.x-before.x-(next.x-p.x))<30,JSON.stringify({dog:i,scenario,dx:after.x-before.x}));
   if(scenario==='hidden')assert.ok(Math.abs(after.y-before.y+(p.elevation||0))<30,'hidden support '+i);
   console.log(JSON.stringify({dog:i,scenario,bodyDx:after.x-before.x}));
  }
 }
});
