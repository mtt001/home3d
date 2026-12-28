import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {SPOT} from './kitchen_coffee.js';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('brew: hands remain at the held vessels across transfers and pours',{skip},async()=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const {sculptedHands}=await import('../tools/hands_fixture.mjs');
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),p=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,THREE:T}=await load(),root=avatar.root,h=await sculptedHands(T,root);
 const opts={x:p.end.x,z:p.end.y,yaw:p.yaw,visible:true,dt:1/30};
 const ranges=[
  // The right hand takes the lid off; the left, beside the jar, puts it back.
  ['lid',1.25,2.85,0,0,'R',[0,0,0],3,.65],
  ['lid',10.75,11.9,0,0,'L',[0,0,0],3,.65],
  ['jar',4,10.2,0,0,'L',[0,0,0],2.8,5],
  ['dose',13.2,18.9,0,0,'L',[0,0,0],2.2,2.5],
  ['kettle',18.1,32.5,0,0,'R',[-7,5,0],1.25,3],
  ['cone',30,33,0,0,'L',[0,0,0],5.4,.65],
  ['beaker',34,42,0,0,'R',[5,5.8,0],2,3]
 ];
 const stats={},streams={};
 for(let f=0;f<=44*30;f++){
  const t=f/30,life={...p,id:'brew',choreography:true,t,weight:1};
  avatar.update({...opts,life});h.update(life,1/30,f===0);
  if(f%7!==0)continue;
  const P=(name,xyz)=>{
   const o=root.getObjectByName(name);o.updateWorldMatrix(true,false);
   return o.localToWorld(new T.Vector3(...xyz));
  };
  const dest=(x,y,z)=>{
   const a=p.anchor.angle||0;
   return new T.Vector3(p.anchor.x+x*Math.cos(a)+z*Math.sin(a),p.height+y,
    p.anchor.y-x*Math.sin(a)+z*Math.cos(a));
  };
  for(const [key,active,from,to] of [
   ['beans',t>=6.5&&t<=7.7,()=>P('life-brew-jar',[0,5,0]),()=>dest(SPOT.grinder[0],31.5,SPOT.grinder[2]+1)],
   ['grounds',t>=15.2&&t<=16.5,()=>P('life-brew-dose',[0,2.8,0]),()=>P('life-brew-cone',[0,10.65,0])],
   ['water',t>=21.3&&t<=28.3,()=>P('life-kettle',[10,11,0]),()=>P('life-brew-cone',[0,10.65,0])],
   ['cup',t>=37.4&&t<=38.6,()=>P('life-brew-beaker',[0,11,4]),()=>dest(-12,9,-20)]
  ])if(active){
   const a=from(),b=to(),h=Math.hypot(a.x-b.x,a.z-b.z),dy=a.y-b.y;
   const s=streams[key]??={horizontal:0,minHeight:Infinity,samples:0};
   if(h>s.horizontal){s.horizontal=h;s.at=t} s.minHeight=Math.min(s.minHeight,dy);s.samples++;
  }
  for(const [key,a,b,c,d,side,centre,r,half] of ranges){
   if(!(t>=a&&t<=b||c&&t>=c&&t<=d))continue;
   const obj=root.getObjectByName(key==='kettle'?'life-kettle':'life-brew-'+key);
   assert.ok(obj,key);
   obj.updateWorldMatrix(true,false);h.mesh.updateWorldMatrix(true,false);
   const inv=obj.matrixWorld.clone().invert(),v=new T.Vector3(),mesh=h.mesh,n=mesh.geometry.attributes.position.count/2;
   let gap=Infinity,depth=0;
   for(let i=side==='L'?n:0;i<(side==='L'?2*n:n);i++){
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
    const radial=Math.hypot(v.x-centre[0],v.z-centre[2])-r,vertical=Math.abs(v.y-centre[1])-half;
    const sd=key==='beaker'
      ? (Math.hypot(Math.hypot((v.x-5)/.8,(v.y-5.8)/1.25)-3,v.z)-.52)*.8
      : Math.max(radial,vertical);
    gap=Math.min(gap,Math.max(0,sd));depth=Math.max(depth,-sd);
   }
   const s=stats[key]??={gap:0,depth:0,samples:0};
   if(gap>s.gap){s.gap=gap;s.gapAt=t}
   if(depth>s.depth){s.depth=depth;s.depthAt=t}
   s.samples++;
  }
 }
 console.log('brew contact cm',JSON.stringify(stats),'streams cm',JSON.stringify(streams));
 for(const [key,s] of Object.entries(streams)){
  const max={beans:3,grounds:4,water:5.5,cup:3}[key];
  assert.ok(s.horizontal<=max,`${key} stream misses by ${s.horizontal.toFixed(2)} cm`);
  assert.ok(s.minHeight>=0,`${key} starts below its destination`);
 }
 for(const [key,s] of Object.entries(stats)){
  assert.ok(s.gap<=1.5,`${key} gap ${s.gap.toFixed(2)} cm at ${s.gapAt}`);
  assert.ok(s.depth<=1.2,`${key} depth ${s.depth.toFixed(2)} cm at ${s.depthAt}`);
 }
});
