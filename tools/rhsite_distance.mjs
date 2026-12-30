// Inspect the live portrait ranges, not a replacement camera or a render-time estimate.
import assert from 'node:assert/strict';
import {load} from './motion_fixture.mjs';
globalThis.location={search:process.argv[2]==='real'?'?figure=real':''};
globalThis.window={};globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const {avatar:a,THREE:T}=await load();
const root=a.root,head=root.getObjectByName('owner-v7-r5'),cam=new T.PerspectiveCamera();
assert.equal(!!root.getObjectByName('real-trousers'),process.argv[2]==='real');
for(const gear of [false,true,false]){
  a.hide();a.setOutfit(gear?'jacket':'day');a.setGear({pack:gear,cap:gear,shoes:true});
  for(let i=1;i<=90;i++)a.update({visible:true,x:0,z:0,yaw:0,dt:1/30,time:i/30,freeWalk:true});
  root.updateMatrixWorld(true);
  for(const distance of [1,2,4.8,6.1,8,12]){
    head.getWorldPosition(cam.position);cam.position.z-=distance*100;
    cam.updateMatrixWorld(true);head.onBeforeRender(null,null,cam);
    let total=0,draws=0;
    root.traverseVisible(o=>{
      if(!o.isMesh||!o.material.visible)return;
      const g=o.geometry;
      total+=Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count)/3;
      draws++;
    });
    console.log(gear?'gear':'day',distance,head.geometry.drawRange.count/3,total,draws);
    if(distance>=4.8&&process.argv[2]==='real')assert.ok(total<=(gear?35100:35094));
  }
}
