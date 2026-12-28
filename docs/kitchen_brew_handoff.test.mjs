import {BREW_STOW as STOW} from './life_brew_schedule.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {createNav} from './fpv_nav.js';
import {station} from './owner_life.js';
import {coffeeCorner} from './kitchen_coffee.js';
import {createBrew} from './kitchen_brew.js';
import {brewMug} from './life_sip.js';
import {kitchenSink,setKitchenActivity,setBrewMugTaken,setBrewServed} from './kitchen_static.js';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=modulePath&&await import(pathToFileURL(modulePath).href);
const mesh=(parent,geo,color,x,y,z)=>{
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({color}));m.position.set(x,y,z);parent.add(m);return m;
};
const cup=(p,c,x,y,z,r,h,b=r)=>mesh(p,new T.CylinderGeometry(r,b,h,20),c,x,y,z);
function fixture(){
 setKitchenActivity(null);setBrewMugTaken(false);setBrewServed(0);
 const scene=new T.Group(),corner=coffeeCorner(T),sink=kitchenSink(T,72,60,82);
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture);
 const pose=station('brew',model.furniture,nav,nav.spawn());
 assert.ok(pose?.anchor&&pose.kettleAnchor,'real brew station and sink');
 const {anchor,kettleAnchor:sinkAnchor,height,end,yaw}=pose;
 corner.position.y=height;corner.rotation.y=anchor.angle||0;scene.add(corner,sink);
 sink.position.set(sinkAnchor.x-anchor.x,0,sinkAnchor.y-anchor.y);
 sink.rotation.y=sinkAnchor.angle||0;
 const root=new T.Group(),base=new T.Group();scene.add(root,base);
 for(const n of ['PalmL','PalmR']){const p=new T.Group();p.name=n;root.add(p);}
 base.position.set(end.x-anchor.x,0,end.y-anchor.y);
 base.rotation.y=-yaw;
 pose.weight=1;
 const anim=createBrew(T,{base,root,mesh,cup},{coffeeCorner});
 const arms={sides:{L:{palm:root.children[0]},R:{palm:root.children[1]}}};
 const sample=(t,weight=1,stow=null)=>{
  pose.weight=weight;pose.stow=stow??(weight<1&&t<44?STOW:null);anim.prepare(t,[[],[]],arms,weight,pose);anim();scene.updateMatrixWorld(true);
 };
 const find=(o,n)=>{const v=o.getObjectByName(n);assert.ok(v,'missing '+n);return v;};
 return {scene,corner,sink,base,sample,find};
}
const visible=o=>{for(let p=o;p;p=p.parent)if(!p.visible)return false;return true;};
// Compare the actual transformed bounds of the same modeled part, including
// handles and lids. This catches a matching pivot with a displaced mesh.
function bounds(o){o.updateWorldMatrix(true,true);return new T.Box3().setFromObject(o,true);}
function describe(b){return [b.min,b.max].map(v=>v.toArray().map(x=>+x.toFixed(2)));}
function mismatch(a,b){
 const A=bounds(a),B=bounds(b);
 return {cm:Math.max(A.min.distanceTo(B.min),A.max.distanceTo(B.max)),a:describe(A),b:describe(B)};
}
// Check both directions over transformed mesh vertices. Hidden served overlays
// are excluded because they do not form part of the resting vessel.
function vertices(o){
 o.updateWorldMatrix(true,true);
 const points=[],v=new T.Vector3();
 o.traverseVisible(m=>{
  if(!m.isMesh)return;
  for(let p=m;p&&p!==o;p=p.parent)if(['parked-wet-filter','parked-beaker-coffee'].includes(p.name))return;
  const pos=m.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);points.push(v.clone());}
 });
 return points;
}
function surfaceGap(a,b){
 const A=vertices(a),B=vertices(b),size=1.5;
 assert.ok(A.length&&B.length,'both assets must contain visible geometry');
 const directed=(from,to)=>{
  const cells=new Map(),key=(x,y,z)=>x+','+y+','+z;
  for(const p of to){const k=key(Math.floor(p.x/size),Math.floor(p.y/size),Math.floor(p.z/size));
   if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
  let worst=0;
  for(const p of from){
   const x=Math.floor(p.x/size),y=Math.floor(p.y/size),z=Math.floor(p.z/size);
   let best=Infinity;
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)
    for(const q of cells.get(key(x+i,y+j,z+k))||[])best=Math.min(best,p.distanceToSquared(q));
   worst=Math.max(worst,Math.sqrt(best));
  }
  return worst;
 };
 return Math.max(directed(A,B),directed(B,A));
}
const parts=[
 ['jar','brew-beans'],['lid','brew-lid'],['dose','brew-dose'],
 ['cone','brew-cone'],['beaker','brew-beaker'],['kettle','kitchen-parked-kettle']
];
for(const [part,park] of parts){
 test('rest geometry '+part+' meets its parked asset on entry and cancel',{skip:!T},()=>{
  const f=fixture();
  try{
   const parked=f.find(part==='kettle'?f.sink:f.corner,park);
   const moving=f.find(f.base,part==='kettle'?'life-kettle':'life-brew-'+part);
   const failures=[];
   const times=[[0,1],[0,0],[8,0],[18,0],[30,0],[39,0],[44,0]];
   if(part==='kettle')times.push([44,1]);
   for(const [t,w] of times){
    if(part==='lid'&&t===8)continue;   // it lies on the worktop, out of his hands, until he goes
    f.sample(t,w);
    const target=part==='cone'&&t>=39?parked.clone(true):parked;
    if(target!==parked){f.corner.add(target);target.position.add(new T.Vector3(12,-13.4,-19));}
    const d=mismatch(moving,target);
    const gap=d.cm<=1.5?surfaceGap(moving.children[0],target):null;
    if(target!==parked)f.corner.remove(target);
    if(d.cm>1.5||gap>1.5)failures.push({part,t,weight:w,vertexGapCm:gap,...d});
   }
   assert.equal(failures.length,0,JSON.stringify(failures));
  }finally{setKitchenActivity(null);setBrewServed(0);}
 });
}
test('served set and mug visibility survive the morning handoff',{skip:!T},()=>{
 const f=fixture();
 try{
  const get=n=>f.find(f.corner,n);
  const mug=get('parked-brew-mug'),fill=get('parked-brew-cup-fill');
  const cone=get('brew-cone'),beaker=get('brew-beaker');
  const wet=get('parked-wet-filter'),remaining=get('parked-beaker-coffee');
  setKitchenActivity('brew');f.sample(44);
  const liquidCandidates=f.base.children.filter(m=>m.isMesh&&m.geometry.type==='CylinderGeometry'&&m.material.color.getHex()===0x442414);
  assert.ok(liquidCandidates.length,'animated served coffee');
  const parkedLiquid=fill.children.find(m=>m.isMesh);
  assert.ok(parkedLiquid,'parked coffee surface');
  const nearest=liquidCandidates.map(m=>mismatch(m,parkedLiquid)).sort((a,b)=>a.cm-b.cm)[0];
  assert.ok(nearest.cm<=1.5,JSON.stringify({part:'served fill at 44s',...nearest}));
  assert.equal(visible(mug),true,'empty parked mug remains during brewing');
  setKitchenActivity('coffee');
  assert.equal(visible(cone),true);assert.equal(visible(beaker),true);
  assert.equal(visible(wet),true,'wet filter at landing');
  assert.equal(visible(remaining),true,'remaining coffee in beaker');
  for(const n of ['parked-bowlA','parked-bowlB'])
   assert.equal(visible(get(n)),true,n+' remains on the counter, clear of the coffee station');
  const held=new T.Group();
  brewMug(T,held,mesh);
  assert.ok(held.getObjectByName('life-brew-mug-center'),'real held mug');
  setBrewMugTaken(true);
  assert.equal(visible(mug),false,'held mug replaces parked mug');
  assert.equal(visible(fill),false,'parked fill must not duplicate held coffee');
  setBrewMugTaken(false);
  assert.equal(visible(mug),true);assert.equal(visible(fill),true);
 }finally{setBrewMugTaken(false);setKitchenActivity(null);setBrewServed(0);}
});
test('served filter lands on plate and retains matching fluid through handoff',{skip:!T},()=>{
 const f=fixture();
 try{
  const cone=f.find(f.corner,'brew-cone'),beaker=f.find(f.corner,'brew-beaker');
  const home=bounds(cone),shift=new T.Vector3(12,-13.4,-19).applyAxisAngle(new T.Vector3(0,1,0),f.corner.rotation.y);
  setKitchenActivity('brew');setBrewServed(.5);setKitchenActivity('coffee');
  assert.equal(visible(f.find(f.corner,'parked-wet-filter')),false,'early cancel is not served');
  setKitchenActivity('brew');f.sample(41.5);
  setBrewServed(1);setKitchenActivity('coffee');
  const landed=bounds(cone);
  assert.ok(landed.min.distanceTo(home.min.clone().add(shift))<.1,'filter must land on the dry plate');
  const fluid=f.find(f.corner,'parked-beaker-coffee');
  const wet=f.find(f.corner,'parked-wet-filter');
  for(const t of [41.5,42,43,44]){
   f.sample(t);
   const moving=f.find(f.base,'life-brew-beaker');
   const liquid=moving.children.find(o=>o.isMesh&&o.geometry.type==='CylinderGeometry'&&o.material.color.getHex()===0x442414);
   assert.ok(liquid,'animated beaker fluid');
   const coneMoving=f.find(f.base,'life-brew-cone');
   const grounds=coneMoving.children.find(o=>o.isMesh&&o.material.color.getHex()===0x51301b);
   assert.ok(grounds&&visible(grounds),'wet grounds at '+t);
   assert.ok(mismatch(grounds,wet).cm<1.5,'wet grounds mismatch at '+t);
   assert.ok(visible(liquid),'fluid remains visible at '+t);
   assert.ok(Math.abs(bounds(liquid).getSize(new T.Vector3()).y-2.55)<.01,'remaining level at '+t);
   if(t===44){
    const d=mismatch(liquid,fluid);
    assert.ok(d.cm<1.5,'fluid mismatch at '+t+' '+JSON.stringify(d));
   }
  }
  setKitchenActivity('coffee');assert.equal(visible(fluid),true);
 }finally{setKitchenActivity(null);setBrewServed(0);}
});
test('cancelling after landing preserves the filter and the amount poured',{skip:!T},()=>{
 const f=fixture();
 try{
  for(const stop of [36.7,38.1,41.5]){
   setKitchenActivity('brew');f.sample(stop,0);
   const cone=f.find(f.base,'life-brew-cone'),beaker=f.find(f.base,'life-brew-beaker');
   const grounds=cone.children.find(o=>o.isMesh&&o.material.color.getHex()===0x51301b);
   const liquid=beaker.children.find(o=>o.isMesh&&o.material.color.getHex()===0x442414);
   const wet=f.find(f.corner,'parked-wet-filter'),remaining=f.find(f.corner,'parked-beaker-coffee');
   const mugFill=f.find(f.corner,'parked-brew-cup-fill');
   const amount=liquid.scale.y;
   setKitchenActivity('coffee');
   assert.ok(visible(wet)&&visible(remaining),'landed set survives cancel at '+stop);
   assert.ok(mismatch(grounds,wet).cm<1.5,'filter stays on plate at '+stop);
   assert.ok(Math.abs(remaining.scale.y-amount)<.01,'remaining fluid at '+stop);
   assert.equal(visible(mugFill.children[0]),stop>36.7,'poured coffee at '+stop);
  }
 }finally{setKitchenActivity(null);setBrewServed(0);}
});
test('the second meal dish clears the bean jar and landing plate outside preparation',{skip:!T},()=>{
 const f=fixture(),get=n=>f.find(f.corner,n);
 try{
  for(const id of [null,'brew','coffee',null,'bowls',null]){
   setKitchenActivity(id);
   const dish=get('parked-bowlB');
   if(id==='bowls')assert.equal(dish.position.length(),0);
   for(const name of ['brew-beans','brew-lid','brew-plate']){
    const item=get(name);
    if(visible(dish)&&visible(item))assert.ok(!bounds(item).intersectsBox(bounds(dish)),name);
   }
  }
 }finally{setKitchenActivity(null);}
});

test('a parked lid returns to its jar before the stopped scene disappears',{skip:!T},()=>{
 const f=fixture();
 try{
  f.sample(8,1);
  const lid=f.find(f.base,'life-brew-lid');
  f.sample(0,1);
  const home=lid.getWorldPosition(new T.Vector3());
  f.sample(8,0,STOW);
  assert.ok(lid.getWorldPosition(new T.Vector3()).distanceTo(home)<.1,'lid must reach its parked position before exit');
 }finally{f.scene.clear();}
});

test('the returning lid clears the moving jar rim on an interrupted brew',{skip:!T},()=>{
 const f=fixture();
 let penetration=-Infinity,where;
 try{
  for(const stop of [5,6,7.3,8.5,9.5,10.5]){
   for(let i=0;i<=60;i++){
    f.sample(stop,0,STOW*i/60);
    const lid=f.find(f.base,'life-brew-lid').getWorldPosition(new T.Vector3());
    const jar=f.find(f.base,'life-brew-jar');
    const p=jar.worldToLocal(lid);
    const d=Math.min(5.8-Math.hypot(p.x,p.z),5.65-Math.abs(p.y));
    if(d>penetration){penetration=d;where=[stop,i,p.toArray()];}
   }
  }
  assert.ok(penetration<=.15,'lid crossed the jar by '+penetration.toFixed(2)+' cm at '+JSON.stringify(where));
 }finally{f.scene.clear();}
});
