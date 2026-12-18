// Street View comparison fixes within ~50 m of the home (HOME3D-SV-COMPARE, 2026-12-18).
// Owner Street View screenshots (looked at, never copied or traced): the 358巷 verges are PAVED (grey slabs on the
// gate side, white tile along the shop side) with a red kerb line and no lawn; round clipped shrubs stand in low
// granite planters beside the 金湖路 crosswalk. Positions and sizes are estimates (推估). No lettering.
// Everything rides the shared 'front' batch: no new draw calls.
import {makeKit,headingYaw} from './detail_kit.js';

export const SV={
  laneX:-10.55,half:3,
  // Paved verge strips: [x0,x1] across, [z0,z1] along, top height above ground (m), piece length (m), two slab tones.
  verges:Object.freeze([
    {id:'east-shop',x:[-7.5,-5.7],z:[6.5,24.3],top:.1,piece:2.5,tones:[0xe9e5da,0xdedacd]},
    {id:'east-gate',x:[-7.5,-6.3],z:[-21,6.5],top:.1,piece:2.5,tones:[0xa9a8a2,0x9f9e98]},
    {id:'west',x:[-15.4,-13.6],z:[-19,24.3],top:.1,piece:2.5,tones:[0xaaa9a3,0x9e9d97]}
  ]),
  // Round clipped shrubs in low granite boxes on the west verge, beside the 金湖路 crosswalk.
  planters:Object.freeze([[-14.35,16.5],[-14.35,18.4],[-14.35,20.3],[-14.35,22.2]]),
  planter:{w:.7,h:.38},shrub:{rx:.42,ry:.34,rz:.42}
};

// Pure plan in world metres.
export function planSv(){
  const strips=[];
  for(const v of SV.verges){
    const n=Math.max(1,Math.round((v.z[1]-v.z[0])/v.piece)),len=(v.z[1]-v.z[0])/n;
    for(let i=0;i<n;i++)strips.push({id:v.id,x:(v.x[0]+v.x[1])/2,w:v.x[1]-v.x[0],z0:v.z[0]+i*len,z1:v.z[0]+(i+1)*len,top:v.top,color:v.tones[i%2]});
  }
  return {strips,planters:SV.planters.map(([x,z])=>({x,z}))};
}

export function streetSv({ground,transform:t}={}){
  const kit=makeKit();
  if(!ground||!t?.worldToPlan)return kit;
  const plan=planSv();
  const point=(x,z)=>{const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];};
  for(const s of plan.strips){
    const zm=(s.z0+s.z1)/2,[u,v,g]=point(s.x,zm),L=s.z1-s.z0;
    const y0=ground(s.x,s.z0),y1=ground(s.x,s.z1);
    kit.rbox('front',u,v,g,g+s.top*100,L*100+.5,s.w*100,headingYaw(0,1),s.color);
    kit.items.at(-1).slope=Math.atan2(y1-y0,L);
  }
  for(const p of plan.planters){
    const [u,v,g]=point(p.x,p.z),w=SV.planter.w*100,h=SV.planter.h*100;
    kit.box('front',u-w/2,u+w/2,g,g+h,v-w/2,v+w/2,0x9b9a95);
    kit.box('front',u-w/2-2,u+w/2+2,g+h,g+h+3,v-w/2-2,v+w/2+2,0xb6b4ad);
    kit.blob('front',u,g+h+SV.shrub.ry*100*.8,v,SV.shrub.rx*100,SV.shrub.ry*100,SV.shrub.rz*100,0x3f7d3b);
  }
  return kit;
}
