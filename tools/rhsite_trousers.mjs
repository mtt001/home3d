import {load} from './motion_fixture.mjs';
import assert from 'node:assert/strict';
globalThis.window={};globalThis.self=globalThis;globalThis.createImageBitmap=async()=>({width:1,height:1});
globalThis.location={search:''};
const {avatar:a,THREE:T}=await load(),root=a.root;
const leg=root.getObjectByName('real-trousers');
const p=leg.geometry.attributes.position,v=new T.Vector3(),vv=new T.Vector3(),last=new Float32Array(p.array.length);
const update=(seat,t,f)=>{a.update({x:0,z:0,yaw:0,visible:true,seated:seat,time:t,dt:1/f});root.updateMatrixWorld(true)};
// Separate a change in the simulated cloth from the existing stride,
// seat motion and ground locking. The reference travels on the exact
// same bones with the same folds but no contact correction.
const reference=new T.Vector3(),lastRef=last.slice();
let worst=0;
for(const fps of [30,60,10])for(const look of ['day','home','sport','sleep','apron','jacket','christmas']){
 a.hide();a.setOutfit(look);
 for(let i=0;i<fps*2;i++)update(false,i/fps,fps);
 assert.equal(a.outfit,look);
 const peaks=[];
 for(const seat of [true,false]){
  let local=0,world=0,index,tick,visible=0,rig=0;
  const start=p.array.slice();
  for(let i=0;i<=fps*2;i++){
   if(i)update(seat,2+(seat?0:2)+i/fps,fps);
   for(let j=0;j<p.count;j++){
    const k=j*3;
    if(i){
     const d=v.fromArray(start,k).distanceTo(vv.fromBufferAttribute(p,j));
     if(d>local){local=d;index=j;tick=i}
     if(leg.userData.cut[k+1]<81)visible=Math.max(visible,d);
    }
    leg.getVertexPosition(j,v).applyMatrix4(leg.matrixWorld);
    T.Mesh.prototype.getVertexPosition.call(leg,j,reference);
    reference.sub(vv.fromBufferAttribute(p,j)).add(vv.fromArray(leg.userData.cut,k));
    leg.applyBoneTransform(j,reference).applyMatrix4(leg.matrixWorld);
    if(i){
      world=Math.max(world,v.distanceTo(vv.fromArray(last,k)));
      rig=Math.max(rig,reference.distanceTo(vv.fromArray(lastRef,k)));
    }
    reference.toArray(lastRef,k);
    v.toArray(last,k);
   }
   start.set(p.array);
  }
  peaks.push(...[local,visible,world].map(x=>x.toFixed(3)),index,tick,rig.toFixed(3));
  worst=Math.max(worst,local);
 }
 console.log(fps,look,...peaks);
}
assert.ok(worst<=3,'trouser correction '+worst);
