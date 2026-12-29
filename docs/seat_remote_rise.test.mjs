import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyKitchenPhoto } from './kitchen_photo.js';
import { createLife, station, storyAt } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)&&'no Three.js';
for (const fps of [60,30,10]) test('remote return keeps the seated shoes planted, '+fps+' fps',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,bone,THREE:T}=await load();
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture), dt=1/fps;
  globalThis.document??={createElement:()=>({style:{}})};
  globalThis.window??={addEventListener(){}};
  const a=station('tv',model.furniture,nav,nav.spawn());
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,stop(){},
    clock:()=>Date.UTC(2026,11,22,1),begin:()=>({...a,path:[]})});
  life.ask('tv');
  const frame=()=>{
    life.tick(dt,false,false);
    const seat=life.sitting?.seat,s=life.stance,end=a.end??a.seat;
    const p=seat??{x:end.x+(s?.dx??0),y:end.y+(s?.dy??0)};
    avatar.update({x:p.x,z:p.y,yaw:a.yaw??a.seat.yaw,visible:true,dt,seated:!!seat,
      seatOffset:seat?.seatOffset,life:life.pose,footing:s?.feet&&{...s.feet,x:s.feet.x,z:s.feet.y}});
    avatar.root.updateMatrixWorld(true);
  };
  for(let i=0;i<8*fps;i++)frame();
  assert.ok(life.sitting);
  const feet=[bone('footl'),bone('footr')],v=new T.Vector3();
  const from=feet.map(f=>f.getWorldPosition(new T.Vector3()));
  life.cancel(true);
  let left=null,slip=0,remote=false;
  for(let i=0;i<6*fps;i++){
    frame();
    remote ||= life.pose?.remoteReturn!=null;
    if(!life.sitting&&left===null)left=i;
    if(left===null||i-left<.63*fps)for(let k=0;k<2;k++){
      const p=feet[k].getWorldPosition(v);
      slip=Math.max(slip,Math.hypot(p.x-from[k].x,p.z-from[k].z));
    }
  }
  assert.ok(remote&&left!==null,'remote returned and seat released');
  assert.ok(slip<2,'shoe moved '+slip.toFixed(2)+' cm');
});
