import test from 'node:test';import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';import {readFileSync} from 'node:fs';
test('each palm and finger fits during the held phase, with pickup and release reported separately',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
const root=process.cwd(),imp=p=>import(pathToFileURL(root+'/'+p).href);
const {load}=await imp('tools/motion_fixture.mjs'),{sculptedHands}=await imp('tools/hands_fixture.mjs');
const {station}=await imp('docs/owner_life.js'),{createNav}=await imp('docs/fpv_nav.js'),{applyKitchenPhoto}=await imp('docs/kitchen_photo.js');
const {THREE:T,avatar}=await load();const hands=await sculptedHands(T,avatar.root);
const model=JSON.parse(readFileSync(root+'/docs/model.json'));applyKitchenPhoto(model.furniture);
const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60},life={...spot,id:'juice',choreography:true,weight:1};
life.t=0;avatar.update({...opts,life});await new Promise(r=>setTimeout(r,10));
const meshes=[];
avatar.root.traverse(m=>{
 // The baked outfit retains unused vertices from the former hands. Measure
 // the mounted, visible sculpted hands only, as the renderer does.
 if(m!==hands.mesh)return;
 const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight,idx=[];
 for(let i=0;i<si.count;i++){
  let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
  const name=m.skeleton.bones[si.getComponent(i,b)].name;
  if(!/palm|wrist|hand|thumb|index|middle|ring|pinky|finger|fseg/i.test(name))continue;
  const side=/(?:l$|-l(?:-|$))/i.test(name)?'L':/(?:r$|-r(?:-|$))/i.test(name)?'R':null;
  const finger=/fseg-[lr]-(\d)/i.exec(name);
  const part=/thumb/i.test(name)?'thumb':finger?'finger'+finger[1]:'palm';
  if(side)idx.push([i,side,part]);
 }
 if(idx.length)meshes.push([m,idx]);
});
const v=new T.Vector3(),q=new T.Vector3(),peaks={},pads={};
function sdf(p,key){
 const cyl=(y0,y1,r)=>Math.max(Math.hypot(p.x,p.z)-r,y0-p.y,p.y-y1);
 if(key==='glass')return cyl(0,10,3.1);
 if(key==='beaker')return cyl(0,16.5,3.6);
 if(key==='blender')return Math.min(cyl(-7.25,7.25,2.35),cyl(-20,-8,1.75),cyl(-24.8,-19.8,3.25));
}
for(let f=0;f<=52*60;f++){
 life.t=f/60;avatar.update({...opts,life});hands.update(life,1/60,false,avatar.root.userData.juiceThumb);avatar.root.userData.juicePost?.(life);avatar.root.updateMatrixWorld(true);

 // He leaves the beaker on the worktop while he rinses the bell at the sink.
 for(const [key,side,start,end] of [['beaker','L',5.2,31.8],['beaker','L',37,47.5],['blender','R',18.8,40.2],['glass','R',44.45,52]]){
  if(life.t<start||life.t>end)continue;
  const obj=avatar.root.getObjectByName('life-juice-'+key),inv=obj.matrixWorld.clone().invert();
  const ramp=key==='glass'?.65:key==='beaker'?1.9:1.1;
  const phase=life.t<start+(key==='beaker'?1.9:1.1)?'pickup':life.t>end-ramp?'release':'held';
  let nearest=Infinity,depth=0;const pad={};
  for(const [m,idx] of meshes)for(const [i,s,part] of idx)if(s===side){
   m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);q.copy(v).applyMatrix4(inv);
   assert.ok(Number.isFinite(q.x)&&Number.isFinite(q.y)&&Number.isFinite(q.z),'invalid skinned vertex');
   const d=sdf(q,key);
   // The dark grip includes the tapered neck above the green ring.
   const grip=key==='blender'&&phase==='held'?Math.min(
    Math.max(Math.hypot(q.x,q.z)-2.35,-7.25-q.y,q.y-7.25),
    Math.max(Math.hypot(q.x,q.z)-(1.52+.23*Math.max(0,Math.min(1,(q.y+14.7)/7))),-14.7-q.y,q.y+7.7)):d;
   nearest=Math.min(nearest,Math.abs(grip));depth=Math.max(depth,-d);
   const a=pad[part]??={gap:Infinity,depth:0};a.gap=Math.min(a.gap,Math.abs(grip));a.depth=Math.max(a.depth,-d);
  }
  for(const [part,a] of Object.entries(pad)){
   const k=key+' '+phase+' '+part,old=pads[k]??={gap:{n:0},depth:{n:0}};
   for(const metric of ['gap','depth'])if(a[metric]>old[metric].n)old[metric]={n:a[metric],t:life.t};
  }
  for(const [metric,n] of [['gap',nearest],['depth',depth]]){
   const k=key+' '+metric;if(!peaks[k]||n>peaks[k].n)peaks[k]={n:+n.toFixed(2),t:life.t};
  }
 }
}
console.log('grip extrema (cm)',JSON.stringify({peaks,pads}));
 // During approach and departure the hand is still in transit. Check
 // penetration throughout those phases, and contact once the grip closes.
 for(const [name,row] of Object.entries(pads))
  assert.ok(row.depth.n<.5,name+' depth '+row.depth.n+' at '+row.depth.t);
 for(const key of ['beaker','blender','glass'])for(const part of ['palm','thumb','finger0','finger1','finger2','finger3']){
  const row=pads[key+' held '+part];assert.ok(row,key+' missing '+part);
  assert.ok(row.gap.n<1,key+' '+part+' gap '+row.gap.n+' at '+row.gap.t);
  assert.ok(row.depth.n<.5,key+' '+part+' depth '+row.depth.n+' at '+row.depth.t);
 }
});
