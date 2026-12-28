import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {readingHold} from './life_reading_hold.js';
import {station} from './owner_life.js';
import {houseStation} from './life_house.js';
import {createNav} from './fpv_nav.js';

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
async function rig(hz,frame={}){
  const {avatar,bone,THREE:T}=await load();
  avatar.hide();
  const opts={visible:true,dt:1/hz,x:0,z:0,yaw:0,...frame};
  for(let i=0;i<hz*3;i++)avatar.update(opts);
  const names=['palml','palmr','lowerarml','lowerarmr','footl','footr'];
  const joints=names.map(bone),points=names.map(()=>new T.Vector3());
  const chains=['l','r'].flatMap(s=>[
    ['upperarm'+s,'lowerarm'+s,'palm'+s],
    ['upperleg'+s,'lowerleg'+s,'foot'+s]
  ]).map(c=>c.map(bone));
  const tmp=new T.Vector3(),tmp2=new T.Vector3(),lengths=[];
  const sample=()=>{
    avatar.root.updateWorldMatrix(true,true);
    let n=0;
    for(const chain of chains)for(let i=0;i<2;i++){
      const len=chain[i].getWorldPosition(tmp).distanceTo(chain[i+1].getWorldPosition(tmp2));
      if(lengths[n]==null)lengths[n]=len;
      assert.ok(Math.abs(len-lengths[n])<=.1,'bone length '+n+' '+len+' vs '+lengths[n]);n++;
    }
    return joints.map((b,i)=>b.getWorldPosition(points[i]).clone());
  };
  return {avatar,T,opts,sample};
}
function peak(a,b,indices){return Math.max(...indices.map(i=>a[i].distanceTo(b[i])));}
for(const hz of [60,30,20]){
  test('seat entry keeps drawn wrists '+hz,{skip},async()=>{
    const {avatar,opts,sample}=await rig(hz,{yaw:2.5});
    let last=sample(),max=0,feet=0;
    for(let i=0;i<hz*4;i++){
      avatar.update({...opts,seated:true,seatOffset:45,yaw:2.5});
      const p=sample();max=Math.max(max,peak(last,p,[0,1,2,3]));feet=Math.max(feet,peak(last,p,[4,5]));last=p;
    }
    console.log('seat',hz,max.toFixed(3),'feet',feet.toFixed(3));
    assert.ok(max<=360/hz,'arm '+max);
    assert.ok(feet<=480/hz,'foot '+feet);
  });
  test('dining seat keeps drawn limbs '+hz,{skip},async()=>{
    const {avatar,opts,sample}=await rig(hz);
    let last=sample(),arms=0,feet=0;
    for(let i=0;i<hz*4;i++){
      avatar.update({...opts,seated:i<hz*2,seatOffset:45,life:{id:'eat',weight:0,t:0}});
      const p=sample();arms=Math.max(arms,peak(last,p,[0,1,2,3]));
      feet=Math.max(feet,peak(last,p,[4,5]));last=p;
    }
    console.log('dining',hz,arms.toFixed(3),feet.toFixed(3));
    assert.ok(arms<=360/hz,'arm '+arms);
    assert.ok(feet<=480/hz,'foot '+feet);
  });
  test('turn after standing retains planted ankle positions '+hz,{skip},async()=>{
    const {avatar,opts,sample}=await rig(hz,{seated:true,seatOffset:45});
    let last=sample(),max=0,hands=0;
    for(let i=0;i<hz*4;i++){
      avatar.update({...opts,seated:false,seatOffset:45,stepFacing:i>=hz/2,
        yaw:Math.max(0,Math.min(Math.PI,(i-hz/2)*Math.PI/hz))});
      const p=sample();max=Math.max(max,peak(last,p,[4,5]));hands=Math.max(hands,peak(last,p,[0,1,2,3]));last=p;
    }
    console.log('turn',hz,max.toFixed(3));
    assert.ok(max<=480/hz,'foot '+max);
    assert.ok(hands<=360/hz,'turning arms '+hands);
  });
  test('reading with lap dog retains drawn arms '+hz,{skip},async()=>{
    const st=station('read',model.furniture,nav,nav.spawn());
    const {avatar,opts,sample}=await rig(hz,{seated:true,seatOffset:45});
    let last=sample(),max=0;
    for(let i=0;i<hz*2;i++){
      avatar.update({...opts,seated:true,seatOffset:45,life:{...st,id:'read',choreography:true,weight:1,t:i/hz,readerLap:1}});
      const p=sample();max=Math.max(max,peak(last,p,[0,1,2,3]));last=p;
    }
    console.log('read',hz,max.toFixed(3));
    assert.ok(max<=360/hz,'arm '+max);
  });
  test('take-in keeps elbows and wrists through each chore '+hz,{skip},async()=>{
    const st=houseStation('takein',model.furniture,nav,{x:700,y:300});
    const {avatar,opts,sample}=await rig(hz);
    const life={...st,id:'takein',choreography:true,weight:1};
    avatar.update({...opts,life});await new Promise(r=>setTimeout(r,80));
    let max=0;
    for(let leg=0;leg<st.stops.length;leg++){
      const stop=st.stops[leg],end=st.stops[leg+1]?.at??st.lasts;
      const frame={...opts,x:stop.end.x,z:stop.end.y,yaw:stop.yaw,life};
      life.leg=leg;life.t=stop.at;
      avatar.update(frame);let last=sample();
      for(let f=1;f<(end-stop.at)*hz;f++){
        life.t=stop.at+f/hz;
        avatar.update(frame);const p=sample();
        max=Math.max(max,peak(last,p,[0,1,2,3]));last=p;
      }
    }
    console.log('laundry',hz,max.toFixed(3));
    assert.ok(max<=360/hz,'arm '+max);
  });
}
