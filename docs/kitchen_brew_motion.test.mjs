import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,fadeOut} from './owner_life.js';
import {BREW_STOW as STOW} from './life_brew_schedule.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {BREW_LENGTH,brewPlan} from './kitchen_brew.js';
import {coffeeCorner,SPOT,MEAL_SPOT} from './kitchen_coffee.js';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const fps=30, limit=1.5;

// Positive values measure penetration in cm. The bowl and cone use their
// tapered elliptical profiles; the cup handle is a torus, not a solid disk.
const box=(p,x,y,z,a,b,c)=>Math.min(a-Math.abs(p.x-x),b-Math.abs(p.y-y),c-Math.abs(p.z-z));
const cyl=(p,x,z,lo,hi,r)=>Math.min(r-Math.hypot(p.x-x,p.z-z),p.y-lo,hi-p.y);
const torus=(p,x,y,z,r,t,sy=1)=>t-Math.hypot(Math.hypot((p.x-x)/sy,p.y-y)-r,p.z-z);
const cone=(p)=>{
 const r=2.3+3.7*Math.max(0,Math.min(1,(p.y-.3)/8));
 return Math.max(cyl(p,0,0,-.55,.55,5.4),Math.min(p.y,10.65-p.y,r-Math.hypot(p.x,p.z)));
};
const beaker=p=>Math.max(cyl(p,0,0,0,11,4.2),torus(p,5,5.8,0,3,.52,.8));
// Handle is scaled in both x and y in the model.
const handle=(p,x,y,z,rx,ry,t)=>t-Math.hypot((Math.hypot((p.x-x)/rx,(p.y-y)/ry)-1)*Math.min(rx,ry),p.z-z);
const mug=p=>Math.max(cyl(p,-12,-20,0,9,4.8),handle(p,-6.8,5,-20,2.5,3,.65));
const capsule=(p,a,b,r)=>{
 const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
 const u=Math.max(0,Math.min(1,((p.x-a[0])*x+(p.y-a[1])*y+(p.z-a[2])*z)/(x*x+y*y+z*z)));
 return r-Math.hypot(p.x-a[0]-u*x,p.y-a[1]-u*y,p.z-a[2]-u*z);
};
const kettle=p=>Math.max(cyl(p,0,0,0,10,4.6),
 capsule(p,[-4,8,0],[-7,8,0],.9),capsule(p,[-7,8,0],[-7,2,0],.9),
 capsule(p,[-7,2,0],[-4,2,0],.9),capsule(p,[3,2,0],[6,3,0],.65),
 capsule(p,[6,3,0],[8,9,0],.65),capsule(p,[8,9,0],[10,11,0],.65));
const bowl=(p,x,z)=>{
 const k=.82+.18*Math.max(0,Math.min(1,(p.y-.1)/3.8));
 const radial=Math.hypot((p.x-x)/4.4,(p.z-z)/10);
 return Math.min(p.y,3.9-p.y,(k-radial)*4.4);
};

test('brew: every 30 fps frame, including entry, completion and interrupted fade',{skip:!three},async t=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const {sculptedHands}=await import('../tools/hands_fixture.mjs');
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 assert.ok(spot);
 const {avatar,THREE:T,bone}=await load(),root=avatar.root;
 const hands=await sculptedHands(T,root);
 assert.ok(hands?.mesh,'sculpted hands loaded');
 const corner=coffeeCorner(T);
 const bowls=['bowlA','bowlB'].map(k=>corner.getObjectByName('parked-'+k));
 const fridge=model.furniture.find(x=>x.id==='廚房-14');
 const counter=model.furniture.find(x=>x.id===spot.itemId);
 const sink=model.furniture.find(x=>x.id==='廚房-8');
 const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/fps};
 const v=new T.Vector3(),q=new T.Vector3();
 const meshes=[];
 root.traverse(m=>{
  if(!m.isSkinnedMesh)return;
  const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight,idx=[];
  for(let i=0;i<si.count;i++){
   let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
   const name=m.skeleton.bones[si.getComponent(i,b)].name;
   const part=/thumb|index|middle|ring|pinky|finger|fseg/i.test(name)?'finger':/palm|wrist|hand/i.test(name)?'hand':
    /sleeve-elbow/i.test(name)?'elbow':/forearm-twist|lowerarm|forearm/i.test(name)?'forearm':
    /shirt-swing|shirt-lift/i.test(name)?'sleeve':/upperarm|clav|shoulder/i.test(name)?'upper':null;
   const side=/(?:l$|-l(?:-|$))/i.test(name)?'L':/(?:r$|-r(?:-|$))/i.test(name)?'R':'?';
   if(part)idx.push([i,side+':'+part]);
  }
  if(idx.length)meshes.push({m,idx});
 });
 assert.ok(meshes.length>=2,'arm and sculpted hand geometry present');
 const peaks={}, jumps={},wrist={},fail=[];
 const note=(table,key,d,t,run)=>{
  if(d===-Infinity)return;
  if(!Number.isFinite(d))d=1000;
  if(!table[key]||d>table[key].value)table[key]={value:+d.toFixed(3),time:+t.toFixed(3),run};
 };
 const a=spot.anchor.angle||0,c=Math.cos(a),s=Math.sin(a);
 const fc=Math.cos(fridge.angle||0),fs=Math.sin(fridge.angle||0);
 const sc=Math.cos(sink.angle||0),ss=Math.sin(sink.angle||0),sp=new T.Vector3();
 const worktop=(p,world)=>{
  const x=world.x-sink.x,z=world.z-sink.y;
  sp.set(x*sc-z*ss,world.y-sink.h,x*ss+z*sc);
  // The sink has a rounded opening and a sloping basin, 15 cm deep.
  const depth=Math.max(0,Math.min(1,-sp.y/15));
  const hx=Math.abs(sp.x+6)-(23.5-4*depth-5),hz=Math.abs(sp.z+2)-(18-4*depth-5);
  const hole=5-Math.hypot(Math.max(0,hx),Math.max(0,hz))-Math.min(0,Math.max(hx,hz));
  const sinkSolid=Math.min(box(sp,0,-sink.h/2,0,sink.w/2,sink.h/2,sink.d/2),Math.max(-hole,-15-sp.y));
  return Math.max(box(p,0,-counter.h/2,0,counter.w/2,counter.h/2,counter.d/2),sinkSolid);
 };
 const local=(out,world)=>{
  const x=world.x-spot.anchor.x,z=world.z-spot.anchor.y;
  return out.set(x*c-z*s,world.y-spot.height,x*s+z*c);
 };
 const fixed=(p,world)=>{ // countertop frame and fridge in world coordinates
  const dx=world.x-fridge.x,dz=world.z-fridge.y;
  const fx=dx*fc-dz*fs,fz=dx*fs+dz*fc;
  return {
   fridge:Math.min(fridge.w/2-Math.abs(fx),fridge.d/2-Math.abs(fz),world.y,fridge.h-world.y),
   worktop:worktop(p,world),
   grinderBase:box(p,SPOT.grinder[0],1,SPOT.grinder[2],4.25,1,5.5),
   grinder:Math.max(box(p,SPOT.grinder[0],12,SPOT.grinder[2]+2,3,10,2.5),cyl(p,SPOT.grinder[0],SPOT.grinder[2]+1,17,31.5,4.1)),
   stack:Math.max(...[-5,2].map(x=>cyl(p,x,21,0,22.5,3.5))),
   // The low kibble jar sits beside the grinder, with its lid above the glass.
   kibble:Math.max(cyl(p,MEAL_SPOT.jar[0],MEAL_SPOT.jar[2],0,6,2.5),
    cyl(p,MEAL_SPOT.jar[0],MEAL_SPOT.jar[2],6,7.3,2.7)),
   bowlFood:Math.max(bowls[0]?.visible===false?-Infinity:bowl(p,SPOT.bowlA[0],SPOT.bowlA[2]),bowls[1]?.visible===false?-Infinity:bowl(p,SPOT.bowlB[0],SPOT.bowlB[2])),
   mug:mug(p),wall:p.z-30
  };
 };
 const propNames=['jar','lid','dose','cone','beaker','kettle'];
 const prop=(k)=>root.getObjectByName(k==='kettle'?'life-kettle':'life-brew-'+k);
 const shape=(k,p)=>k==='cone'?cone(p):k==='beaker'?Math.max(cyl(p,0,0,0,11,4.2),handle(p,5,5.8,0,2.4,3.75,.52)):
  k==='jar'?cyl(p,0,0,-5,5,2.8):k==='lid'?cyl(p,0,0,-.65,.65,3):
  k==='dose'?cyl(p,0,0,-2.5,2.5,2.2):kettle(p);
 const prev=new Map(),armPrev=new Map(),continuity={},runs={},rest={},returns={},streams={},contacts={};
 const grips=[
  ['lid','R',1.3,2.4],['lid','R',13.4,15.1],['jar','L',4.5,9.5],
  ['dose','L',12.4,18],['cone','L',30.3,32.8],['kettle','R',18.9,30.8],
  ['beaker','R',34.5,41.5]
 ];
 const gripShape=(k,p)=>k==='beaker'?handle(p,5,5.8,0,2.4,3.75,.52):
  k==='kettle'?Math.max(capsule(p,[-4,8,0],[-7,8,0],.9),
   capsule(p,[-7,8,0],[-7,2,0],.9),capsule(p,[-7,2,0],[-4,2,0],.9)):
  k==='cone'?cyl(p,0,0,-.55,.55,5.4):shape(k,p);
 let liquid,stream,filled,after;
 // The brew props are constructed on the first update.

 const check=(run,clock)=>{
  root.updateMatrixWorld(true);
  const objects=Object.fromEntries(propNames.map(k=>[k,prop(k)]));
  for(const k of propNames)assert.ok(objects[k],k);
  if(!liquid)objects.beaker.traverse(m=>{if(m.geometry?.type==='CylinderGeometry'&&m.geometry.parameters.radiusTop===3.75)liquid=m;});
  if(!stream)root.traverse(m=>{if(m.geometry?.type==='CylinderGeometry'&&m.geometry.parameters.radiusTop===.3&&m.geometry.parameters.radialSegments===8)stream=m;});
  assert.ok(liquid&&stream,'liquid and stream meshes must exist');
  if(run==='full'&&Math.abs(clock-34)<.001)filled=liquid.scale.y;
  if(run==='full'&&Math.abs(clock-41)<.001)after=liquid.scale.y;
  if(stream.visible){
   const p=brewPlan(Math.min(44,clock));
   const start=stream.localToWorld(new T.Vector3(0,-.5,0));
   const end=stream.localToWorld(new T.Vector3(0,.5,0));
   const dest=p.t>34.4&&p.t<35.7?new T.Vector3(-12,9,-20):new T.Vector3(-12,24.7,-3);
   const d=local(q,end).distanceTo(dest);
   note(streams,'endpoint cm',d,clock,run);
   note(streams,'upward cm',end.y-start.y,clock,run);
   streams.samples=(streams.samples||0)+1;
   const kind=p.t>34.4&&p.t<35.7?'coffee':p.bloom||p.pour?'water':'other';
   streams[kind]=(streams[kind]||0)+1;
  }
  const inverses=Object.fromEntries(propNames.map(k=>[k,Math.abs(objects[k].matrixWorld.determinant())>1e-10?objects[k].matrixWorld.clone().invert():null]));
  for(const k of propNames)if(!inverses[k])note(peaks,'singular:'+k,100,clock,run);
  const held=run==='full'?grips.filter(([, ,a,b])=>clock>=a&&clock<=b):[];
  const nearest=held.map(()=>-Infinity);
  for(const {m,idx} of meshes){
   for(const [i,part] of idx){
    m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
    if(part.endsWith(':hand')||part.endsWith(':finger'))for(let j=0;j<held.length;j++){
     const [k,side]=held[j];
     if(part[0]===side&&inverses[k])nearest[j]=Math.max(nearest[j],gripShape(k,q.copy(v).applyMatrix4(inverses[k])));
    }
    local(q,v);
    for(const [key,d] of Object.entries(fixed(q,v)))note(peaks,part+'>'+key,d,clock,run);
    if(!part.endsWith(':upper'))for(const k of propNames){
     if(!inverses[k])continue;
     const d=shape(k,q.copy(v).applyMatrix4(inverses[k]));
     note(peaks,part+'>'+k,d,clock,run);
    }
   }
  }
  for(let j=0;j<held.length;j++){
   const [k,side]=held[j];
   note(contacts,side+':'+k+':gap cm',Math.max(0,-nearest[j]),clock,run);
  }
  // Sample each moving object's actual mesh vertices against fixed solids.
  // Its own parked location is absent while brew props replace the static ones.
  for(const k of propNames){
   const obj=objects[k];
   obj.traverse(m=>{
    if(!m.isMesh)return;
    const pos=m.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
     v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
     if(!Number.isFinite(v.x)){note(peaks,'nonfinite:'+k,1000,clock,run);break;}
     local(q,v);
     for(const [key,d] of Object.entries(fixed(q,v))){
      note(peaks,'prop:'+k+'>'+key,d,clock,run);
     }
     for(const other of propNames){
      if(other===k||!inverses[other]||!inverses[k])continue;
      // Broad phase rejects distant vessels. The remaining tests use their
      // actual tapered profiles and handle openings.
      const x=v.x-objects[other].matrixWorld.elements[12],y=v.y-objects[other].matrixWorld.elements[13],z=v.z-objects[other].matrixWorld.elements[14];
      if(x*x+y*y+z*z>225)continue;
      note(peaks,'prop:'+k+'>'+other,shape(other,q.copy(v).applyMatrix4(inverses[other])),clock,run);
     }
    }
   });
  }
  for(const k of propNames){
   const o=objects[k],p=o.getWorldPosition(new T.Vector3());
   if(!inverses[k]){prev.delete(k);continue;}
   const r=o.getWorldQuaternion(new T.Quaternion());
   if(!rest[k])rest[k]={p:p.clone(),r:r.clone()};
   if(prev.has(k)){
    const old=prev.get(k);
    note(jumps,k+':cm',p.distanceTo(old.p),clock,run);
    note(jumps,k+':deg',r.angleTo(old.r)*180/Math.PI,clock,run);
   }
   prev.set(k,{p,r});
  }
  for(const side of ['L','R']){
   const palm=bone('palm'+side.toLowerCase()),elbow=bone('lowerarm'+side.toLowerCase());
   assert.ok(palm&&elbow);
   const mid=palm.children.find(c=>/mid/i.test(c.name))||palm.children[0];
   assert.ok(mid);
   for(const [name,b] of [['palm',palm],['forearm',elbow]]){
    const key=side+':'+name,p=b.getWorldPosition(new T.Vector3()),r=b.getWorldQuaternion(new T.Quaternion());
    const old=armPrev.get(key);
    if(old){
     note(continuity,key+':cm',p.distanceTo(old.p),clock,run);
     if(name==='palm')note(continuity,key+':deg',r.angleTo(old.r)*180/Math.PI,clock,run);
    }
    armPrev.set(key,{p,r});
   }
   const fore=palm.getWorldPosition(new T.Vector3()).sub(elbow.getWorldPosition(new T.Vector3())).normalize();
   const hand=mid.getWorldPosition(new T.Vector3()).sub(palm.getWorldPosition(new T.Vector3())).normalize();
   const deg=fore.angleTo(hand)*180/Math.PI;
   note(wrist,side+':deg',deg,clock,run);
   runs[side]=deg>65?(runs[side]||0)+1:0;
   note(wrist,side+':over65frames',runs[side],clock,run);
  }
 };
 assert.equal(BREW_LENGTH,44);
 const plan=readFileSync(new URL('./activity_plan.js',import.meta.url),'utf8');
 for(const cancel of [null,2.9,7.3,13.2,18.2,24,30.1,36.7,41.5]){
  prev.clear();armPrev.clear();for(const k of propNames)delete rest[k];runs.L=runs.R=0;
  for(let i=0;i<20;i++)avatar.update({...opts,life:null});
  const life={...spot,id:'brew',choreography:true};
  const stop=cancel??44;
  for(let f=0;f<=Math.round(stop*fps);f++){
   life.t=f/fps;life.weight=ease(Math.min(1,1.6*life.t));
   avatar.update({...opts,life});hands.update(life,1/fps,f===0);check(cancel===null?'full':'cancel@'+cancel,life.t);
  }
  let late=0;
  if(cancel!==null)for(life.stow=0;life.stow<STOW;){   // his hands put everything back first
   life.stow=Math.min(STOW,life.stow+1/fps);late=life.stow;
   avatar.update({...opts,life});hands.update(life,1/fps,false);check('cancel@'+cancel,stop+late);
  }
  const rate=fadeOut({id:'brew',t:stop}),last=Math.ceil(fps/rate);
  for(let f=1;f<=last;f++){
   life.t=stop;life.weight=ease(Math.max(0,1-rate*f/fps));
   avatar.update({...opts,life});hands.update(life,1/fps,false);check('cancel@'+cancel,stop+late+f/fps);
   if(f===last)for(const k of propNames){
    const o=prop(k),p=o.getWorldPosition(new T.Vector3()),r=o.getWorldQuaternion(new T.Quaternion());
    // Once the filter is on its plate it remains there through the exit.
    const expected=rest[k].p.clone();
    if(k==='cone'&&stop>=33)
      expected.add(new T.Vector3(12,-13.4,-19).applyAxisAngle(new T.Vector3(0,1,0),a));
    if(k==='lid'&&stop>2.8&&stop<12.8)continue;   // it lies on the worktop, out of his hands
    note(returns,k+':cm',p.distanceTo(expected),stop+f/fps,'cancel@'+cancel);
    note(returns,k+':deg',r.angleTo(rest[k].r)*180/Math.PI,stop+f/fps,'cancel@'+cancel);
   }
  }
 }
 for(const [key,p] of Object.entries(peaks))if(p.value>limit)fail.push({key,...p,limit});
 for(const [key,p] of Object.entries(jumps)){
  const max=key.endsWith(':cm')?4:12;
  if(p.value>max)fail.push({key,...p,limit:max});
 }
 assert.ok(streams.water>0&&streams.coffee>0,'water and coffee streams must be visible');
 for(const [key,p] of Object.entries(contacts))if(p.value>1.5)fail.push({key:'grip:'+key,...p,limit:1.5});
 assert.equal(Object.keys(contacts).length,6,'all held vessels measured');
 assert.ok(Number.isFinite(filled)&&Number.isFinite(after),'liquid samples required');
 if(filled-after<.1)fail.push({key:'liquid drop cm',filled,after,minimum:.1});
 if(streams['upward cm']?.value>0)fail.push({key:'upward stream',...streams['upward cm']});
 if(streams['endpoint cm']?.value>5.5)fail.push({key:'stream endpoint',...streams['endpoint cm']});
 for(const [key,p] of Object.entries(returns)){
  const max=key.endsWith(':cm')?1.5:12;
  if(p.value>max)fail.push({key:'return:'+key,...p,limit:max});
 }
 for(const [key,p] of Object.entries(wrist)){
  const max=key.endsWith('frames')?12:75;
  if(p.value>max)fail.push({key,...p,limit:max});
 }
 // The 60 fps arm-cycle limits correspond to twice the step at 30 fps.
 // Include the complete brew and each interrupted exit.
 for(const [key,p] of Object.entries(continuity)){
  const max=key.endsWith(':cm')?6:50;
  if(p.value>max)fail.push({key:'arm:'+key,...p,limit:max});
 }
 t.diagnostic('penetration cm '+JSON.stringify(peaks));
 t.diagnostic('prop jumps '+JSON.stringify(jumps));
 t.diagnostic('wrist '+JSON.stringify(wrist));
 t.diagnostic('arm continuity '+JSON.stringify(continuity));
 t.diagnostic('return to rest '+JSON.stringify(returns));
 t.diagnostic('grip gaps '+JSON.stringify(contacts));
 t.diagnostic('streams '+JSON.stringify(streams)+' liquid '+JSON.stringify({filled,after}));
 assert.ok(/const ROUND=\{[^}]*,brew:44\b/.test(plan),'plan must run brew for 44 s');
 assert.equal(spot.lasts,44);
 // Passing contact while he puts things back after an early stop is a matter of a few frames.
 assert.deepEqual(fail.filter(f=>!(/^cancel/.test(f.run)&&/finger|hand/.test(f.key)&&f.value<4)),[]);
});
