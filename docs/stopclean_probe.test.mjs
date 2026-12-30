import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {createLife,station,storyAt} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {lasts} from './life_daily.js';
import {createClothingGate,autoOutfit} from './outfit_choice.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const items=applyKitchenPhoto(model.furniture),nav=createNav(model,()=>items);
const spot=id=>station(id,items,nav,nav.spawn());
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
function setup(){
 globalThis.window={addEventListener(){}};
 globalThis.document={createElement:()=>({style:{}})};
 const life=createLife({select:storyAt,host:{append(){},dataset:{}},begin:id=>{
  const a=spot(id);return a&&{...a,path:[]};
 },stop(){}});
 return life;
}
function visible(o){for(let n=o;n;n=n.parent)if(!n.visible)return false;return !!o;}
async function run(fps,id,fraction,next){
 const {avatar,THREE:T,bone}=await load(), life=setup(), a=spot(id);
 if(!a)return null;
 const dt=1/fps,opts={x:a.end.x,z:a.end.y,yaw:a.yaw,visible:true,dt};
 const v=new T.Vector3(),old=[null,null,null,null],peaks=[0,0,0,0];
 const joints=['palmr','lowerarmr','head','palm l'].map(n=>bone(n.replace(' ','')));
 const props=['life-juice-beaker','life-juice-blender','life-juice-glass'];
 let transition=0,peakAt=[],frame=-1,propPeak=0,propPrev=new Map(),late=[],propSteps={},first=null;
 const sample=()=>{
  avatar.update({...opts,life:life.pose});
  avatar.root.updateMatrixWorld(true);
  for(let j=0;j<4;j++){
   const p=joints[j]?.getWorldPosition(new T.Vector3());if(!p)continue;
   if(j===0&&frame>=0&&frame<Math.ceil(.6*fps)&&old[j])transition=Math.max(transition,p.distanceTo(old[j]));
   if(old[j]&&p.distanceTo(old[j])>peaks[j]){peaks[j]=p.distanceTo(old[j]);peakAt[j]=frame;}old[j]=p;
  }
  avatar.root.traverse(o=>{
   if(!o.name.startsWith('life-')||!visible(o)||!o.isMesh)return;
   const p=o.getWorldPosition(new T.Vector3()),prev=propPrev.get(o);
   if(prev){const d=p.distanceTo(prev);propPeak=Math.max(propPeak,d);propSteps[o.name||o.type]=Math.max(propSteps[o.name||o.type]||0,d);}
   propPrev.set(o,p);
  });
  return life.pose;
 };
 life.ask(id);
 const duration=a.lasts??lasts(id);
 const target=duration*fraction;
 assert.ok(life.scene===id||id==='feed',id+' was not started');
 life.tick(1,true,false);
 if(target>2)life.tick(target-2,true,false);
 for(let f=0;f<Math.ceil(1/dt);f++){life.tick(dt,true,false);sample();}
 peaks.fill(0);propPeak=0;propSteps={};
 if(next)life.ask(next);else life.cancel();
 let travel=0;
 for(let f=0;f<2*fps;f++){
  frame=f;life.tick(dt,true,!!(!next));
  if(!next&&!life.holding){
   travel+=Math.min(139,950*(f+1)*dt)*dt;
   opts.x=a.end.x+Math.sin(a.yaw)*travel;
   opts.z=a.end.y-Math.cos(a.yaw)*travel;
   opts.walking=true;opts.walkDistance=travel;
  }
  sample();
 }
 avatar.root.traverse(o=>{if(o.isMesh&&o.name.startsWith('life-')&&visible(o))late.push(o.name);});
 return {fps,id,fraction,next:next??'tap',wrist:peaks[0],elbow:peaks[1],head:peaks[2],left:peaks[3],transition,peakAt,prop:propPeak,late:[...new Set(late)],propSteps};
}
test('stop and replacement measurements at 30 and 60 fps',{skip},async()=>{
 const rows=[];
 for(const fps of [30,60])for(const [id,f,next] of [
  ['wash',.5,null],['juice',.25,null],['juice',.5,'tv'],['juice',.75,'tv']
 ])rows.push(await run(fps,id,f,next));
 console.log('STOPCLEAN',JSON.stringify(rows));
 if(process.env.STOPCLEAN_OUTPUT)writeFileSync(process.env.STOPCLEAN_OUTPUT,JSON.stringify(rows,null,2));
 assert.ok(rows.every(Boolean));
 // Washing up keeps the release it had before: holding the hands back put the arms through him.
 for(const r of rows.filter(r=>r.id==='wash'))assert.ok(r.transition*r.fps<220,JSON.stringify(r));
});
test('automatic apron removal can start while walking to the sofa',()=>{
 const gate=createClothingGate();
 assert.equal(gate({manual:false,wanted:'day',worn:'apron',moving:true,
  pose:{id:'juice',weight:1,t:25},now:0}),true);
});
test('juice returns its tools within 1.2 seconds',()=>{
 const life=setup();life.ask('juice');life.tick(2,true,false);life.tick(4,true,false);
 life.cancel();for(let i=0;i<75;i++)life.tick(1/60,true,false);
 assert.ok(life.pose?.stow>=1.2-1e-5&&life.pose.stow<=1.2+1e-5,String(life.pose?.stow));
});
test('starting juice does not deform the shirt before the apron is worn',{skip},async()=>{
 const {avatar}=await load();avatar.update({x:0,z:0,visible:true,dt:1/30});
 const {makeWardrobe}=await import('./outfit_variants.js'),w=makeWardrobe(avatar.root);
 const mesh=avatar.root.getObjectByName('outfit-baked'),p=mesh.geometry.attributes.position;
 w.workAtBlender(false,0);
 const before=p.array.slice();w.workAtBlender(true,0);
 assert.ok(p.array.every((v,i)=>v===before[i]),'shirt stays unchanged');
});
test('shirt tuck and side gathers ease in and out below 0.8 cm at both rates',{skip},async()=>{
 const {avatar,THREE:T}=await load();avatar.update({x:0,z:0,visible:true,dt:1/30});
 const {makeWardrobe}=await import('./outfit_variants.js'),w=makeWardrobe(avatar.root);
 const mesh=avatar.root.getObjectByName('outfit-baked'),p=mesh.geometry.attributes.position;
 const part=mesh.userData.parts.find(p=>p.name==='outfit-smooth-shirt-torso');
 const scale=mesh.getWorldScale(new T.Vector3()).x;
 let worst=0;
 for(const fps of [30,60]){
  let now=0;
  for(const kind of ['apron','day']){
   let before=p.array.slice();
   w.wear(kind,undefined,now);
   for(let f=0;f<=Math.ceil(.5*fps);f++){
    w.workAtBlender(false,now+f*1000/fps);
    let step=0;
    for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++){
     step=Math.max(step,scale*Math.hypot(p.getX(i)-before[3*i],p.getY(i)-before[3*i+1],p.getZ(i)-before[3*i+2]));
    }
    worst=Math.max(worst,step);before.set(p.array);
   }
   now+=1000;
  }
 }
 console.log('shirt maximum cm per frame',worst);
 assert.ok(worst<.8,String(worst));
});
test('a remote resting on the lap starts its return without a wrist jump',{skip},async()=>{
 const {avatar,THREE:T,bone}=await load(),a=spot('tv');
 const palm=bone('palmr'),previous=new T.Vector3(),current=new T.Vector3();
 for(const fps of [30,60])for(const t of [12,15,25]){
  const life={...a,id:'tv',choreography:true,weight:1,t};
  const opts={x:a.end.x,z:a.end.y,yaw:a.yaw,visible:true,seated:true,seatOffset:a.seat?.seatOffset??0,dt:1/fps,life};
  for(let f=0;f<Math.ceil(.5*fps);f++)avatar.update(opts);
  palm.getWorldPosition(previous);
  life.remoteReturn=1/fps;avatar.update(opts);palm.getWorldPosition(current);
  assert.ok(current.distanceTo(previous)<4,`${fps} fps at ${t}: ${current.distanceTo(previous)} cm`);
 }
});
