import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';
import {readFileSync} from 'node:fs';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);

test('listening keeps the forearm above the thigh during the forward lean', {skip},async t=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture),a=station('music',model.furniture,nav,nav.spawn());
  const {avatar,THREE:T,bone}=await load(),v=()=>new T.Vector3();
  const at=n=>bone(n).getWorldPosition(v()),line=new T.Line3(),p=v();
  let samples=0,lowest=Infinity,furthest=-Infinity;
  for(let i=0;i<=1800;i++){
    avatar.update({x:a.seat.x,z:a.seat.y,yaw:a.yaw,visible:true,dt:1/60,seated:true,seatOffset:a.seat.seatOffset,
      life:{...a,id:'music',t:i/60,weight:Math.min(1,i/90),choreography:true}});
    if(i<1200||i%12)continue;
    for(const s of ['r']){
      line.set(at('upperleg'+s),at('lowerleg'+s));
      const elbow=at('lowerarm'+s),wrist=at('palm'+s);
      const mid=elbow.clone().lerp(wrist,.75);
      line.closestPointToPoint(mid,true,p);
      lowest=Math.min(lowest,mid.y-p.y);
      const hip=at('upperleg'+s),knee=at('lowerleg'+s),axis=knee.clone().sub(hip);
      furthest=Math.max(furthest,wrist.clone().sub(hip).dot(axis)/axis.lengthSq());
      samples++;
    }
  }
  t.diagnostic('lowest forearm centre above thigh axis '+lowest.toFixed(2)+' cm, furthest wrist '+furthest.toFixed(2)+' thigh lengths');
  assert.ok(samples>50);
  assert.ok(lowest>3,'forearm enters the thigh');
  assert.ok(furthest<1.05,'wrist goes past the knee');
});
