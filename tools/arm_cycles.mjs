// Offline 4C hand/prop audit. Coordinates and distances are centimetres.
import { readFileSync } from 'node:fs';
import { load } from './motion_fixture.mjs';
import { choices } from '../docs/owner_wander.js';
import { day, storyDay, station } from '../docs/owner_life.js';
import { DAILY } from '../docs/life_daily.js';
import { createNav } from '../docs/fpv_nav.js';
import { applyKitchenPhoto } from '../docs/kitchen_photo.js';

const model = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav = createNav(model, () => model.furniture);

// Repeat complete starts with different idle phases. Keep the long pose clock
// continuous: coffee repeats at 10 s, the toothbrush has an 18 s cycle.
export async function armCycles(only, fps=60, starts=3){
  const {avatar,THREE:T,bone}=await load();
  const ids=only||[...new Set([...day,...storyDay].map(r=>r[1]).concat(Object.keys(DAILY),
    ...Array.from({length:24},(_,h)=>choices(h).filter(c=>!c.kind).map(c=>c.id))))];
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
      const end=Math.max(36,2*(DAILY[id]?.lasts||0));
      for(let i=0;i<=end*fps;i++){
        const t=i/fps,u=Math.min(1,1.6*t,(end-t)*(id==='cook'?1.1:1.6));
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
