import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

test('the cup elbow hangs below and forward of the shoulder during the rinse', {
 skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async t => {
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 const nav=createNav(m,()=>m.furniture),a=station('brush',m.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 const previous={};
 const ranges=Array.from({length:3},()=>[Infinity,-Infinity]);
 let wristStep=0;
 for(let i=0;i<=840;i++){
  const time=i/60;
  avatar.update({x:a.end.x,z:a.end.y,yaw:a.yaw,visible:true,dt:1/60,
   life:{...a,id:'brush',choreography:true,t:time,weight:Math.min(1,time*1.6)}});
  for(const side of ['l','r']){
   const wrist=bone('palm'+side).getWorldPosition(new T.Vector3());
   if(previous[side])wristStep=Math.max(wristStep,wrist.distanceTo(previous[side]));
   previous[side]=wrist;
  }
  if(time<10.9||time>12.1)continue;
  const torso=bone('torso'),inverse=torso.matrixWorld.clone().invert();
  const scale=torso.getWorldScale(new T.Vector3());
  const local=name=>bone(name).getWorldPosition(new T.Vector3()).applyMatrix4(inverse).multiply(scale);
  const elbow=local('lowerarml'),shoulder=local('upperarml');
  // The torso frame faces forward along +Z. The ribs extend about 18 cm sideways.
  const measurements=[elbow.z,Math.abs(elbow.x)-18,shoulder.y-elbow.y];
  measurements.forEach((v,j)=>{
   ranges[j][0]=Math.min(ranges[j][0],v);
   ranges[j][1]=Math.max(ranges[j][1],v);
  });
 }
 t.diagnostic('front, outside ribs, below shoulder cm '+JSON.stringify(ranges)+' wrist step '+wristStep.toFixed(2));
 assert.ok(ranges[0][0]>=10&&ranges[0][1]<=24,'elbow stays 10–24 cm in front of ribs');
 // It may hang straight down in front of the ribs, not further in or out than this.
 assert.ok(ranges[1][0]>=-3&&ranges[1][1]<=15,'elbow hangs near the line of the ribs');
 assert.ok(ranges[2][0]>=15,'elbow stays at least 15 cm below shoulder');
 assert.ok(wristStep<=8,'neither wrist moves over 8 cm in a frame');
});
