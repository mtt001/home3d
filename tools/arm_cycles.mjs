// Offline 4C hand/prop audit. Coordinates and distances are centimetres.
import { readFileSync } from 'node:fs';
import { load } from './motion_fixture.mjs';
import { choices } from '../docs/owner_wander.js';
import { day, storyDay, station ,fadeOut} from '../docs/owner_life.js';
import { DAILY } from '../docs/life_daily.js';
import { finishCoffee } from '../docs/life_saucer.js';
import { createNav } from '../docs/fpv_nav.js';
import { applyKitchenPhoto } from '../docs/kitchen_photo.js';
import {prepareJuice} from '../docs/life_kitchen.js';

const model = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav = createNav(model, () => model.furniture);

// Repeat complete starts with different idle phases. Keep the long pose clock
// continuous: coffee repeats at 10 s, the toothbrush has an 18 s cycle.
export async function armCycles(only, fps=60, starts=3){
  await prepareJuice();
  const {avatar,THREE:T,bone}=await load();
  // The rig's idle clock spans activities. Append the new rows so the
  // established cycles retain their three original starting phases.
  // Trash also leaves a bent pose that five idle frames do not clear: here he jumps straight to the
  // next activity, at home he walks there first.
  const ids=only||[...new Set([...day,...storyDay].map(r=>r[1]).concat(Object.keys(DAILY),
    ...Array.from({length:24},(_,h)=>choices(h).filter(c=>!c.kind).map(c=>c.id)))
    .filter(id=>!['facewash','trash','handwash'].includes(id)).concat('facewash','trash','handwash'))];
  const result={};
  for(const id of ids){
    const spot=station(id,model.furniture,nav,nav.spawn());
    if(!spot)throw Error('Missing station '+id);
    const opts={visible:true,dt:1/fps,x:spot.end.x,z:spot.end.y,yaw:spot.yaw||0,seated:!!spot.seat};
    const life={...spot,id,choreography:true};
    const peaks=result[id]={};
    const arms=['l','r'].map(side=>({side,elbow:bone('lowerarm'+side),hand:bone('palm'+side),
      e:new T.Vector3(),p:new T.Vector3(),q:new T.Quaternion()}));
    const v=new T.Vector3(),q=new T.Quaternion();
    for(let start=0;start<starts;start++){
      for(let i=0;i<5+start*17;i++)avatar.update({...opts,life:null});
      const end=id==='juice'?52:Math.max(36,2*(DAILY[id]?.lasts||0));
      for(let i=0;i<=end*fps;i++){
        const t=i/fps,u=Math.min(1,1.6*t,(end-t)*fadeOut({id,t:end}));
        life.weight=u*u*(3-2*u);life.t=t;
        avatar.update({...opts,life});
        const record=(key,value)=>{
          if(!Number.isFinite(value))throw Error(id+' '+key);
          if(i&&(!peaks[key]||value>peaks[key][0]))peaks[key]=[value,t,start];
        };
        for(const a of arms){
          a.elbow.getWorldPosition(v);record(a.side+'Elbow',v.distanceTo(a.e));a.e.copy(v);
          a.hand.getWorldPosition(v);record(a.side+'Wrist',v.distanceTo(a.p));a.p.copy(v);
          a.hand.getWorldQuaternion(q);record(a.side+'Turn',q.angleTo(a.q)*180/Math.PI);a.q.copy(q);
        }
      }
    }
  }
  return result;
}

// Another activity is asked for just before the first sip: finishCoffee runs the pose clock backwards.
export async function coffeeExits(leave=[1.8,2.2,2.4,2.6,2.8,2.89,7.2,7.8],fps=60){
  const {avatar,THREE:T,bone}=await load(),spot=station('coffee',model.furniture,nav,nav.spawn());
  const opts={visible:true,dt:1/fps,x:spot.end.x,z:spot.end.y,yaw:spot.yaw||0,seated:!!spot.seat};
  const life={...spot,id:'coffee',choreography:true},v=new T.Vector3(),worst={cm:0};
  const arms=['l','r'].map(side=>({side,bone:bone('lowerarm'+side),last:new T.Vector3()}));
  for(const at of leave){
    for(let i=0;i<20;i++)avatar.update({...opts,life:null});
    let t=0,first=true;
    const step=()=>{
      avatar.update({...opts,life});
      for(const a of arms){
        a.bone.getWorldPosition(v);const cm=v.distanceTo(a.last);a.last.copy(v);
        if(!first&&cm>worst.cm)Object.assign(worst,{cm,side:a.side,at,t:life.t});
      }
      first=false;
    };
    const ease=u=>{u=Math.min(1,Math.max(0,u));return u*u*(3-2*u);};
    for(;t<at;t+=1/fps){life.t=t;life.weight=ease(1.6*t);step();}
    const back=finishCoffee({t:at}),dir=back.direction;
    for(let left=back.remaining;left>0;left-=1/fps){t+=dir/fps;life.t=dir<0?Math.max(0,t):t;life.weight=1;step();}
    for(let u=1;u>0;u-=1.6/fps){life.weight=ease(u);step();}
  }
  return worst;
}
