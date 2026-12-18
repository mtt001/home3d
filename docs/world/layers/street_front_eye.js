// Eye-level details on the 金湖路 frontage and 358巷 (HOME3D-FRONT-EYE, 2026-12-18).
// Street View photos were looked at only to judge arrangement (manhole covers and kerb inlets in the pavement,
// yellow tactile guide strip near the corner, downlights under the shop canopy, a lane street light); nothing is
// traced or copied. Positions and sizes are estimates (推估). No lettering. Everything rides the shared 'front'
// batch (plus the existing frontLamp finish), so there are no new draw calls.
import {makeKit} from './detail_kit.js';

export const EYE={
  // The OSM sidewalk slab (top gradeCm+26) starts at this plan x; street_front.js lays the tile pavement over it.
  slabX:250,slabTop:27,
  // Pavement manholes (plan cm) on the plain tile zone, and kerb rain inlets on the carriageway beside the kerb.
  manholes:Object.freeze([[1180,2050],[2080,2040]]),
  inlets:Object.freeze([[1000,2225],[1900,2225]]),
  roadLift:11,
  // Road manhole covers in the wheel path (world metres).
  roadCovers:Object.freeze([[3.2,28.95],[10.4,28.95]]),
  tactile:Object.freeze({x0:515,x1:685,z0:2070,z1:2100}),
  // One downlight under the shop canopy per open bay: [x, z] plan cm, lens centre height above grade (cm).
  downlights:Object.freeze([[334,1757],[983,1757],[1630,1757]]),
  downHeight:289.5,floor:45,
  // Lane street lights between the two existing end lamps: world metres, arm direction (-1 = towards the lane centre).
  poles:Object.freeze([{x:-6.95,z:13.5,arm:-1},{x:-6.85,z:1.5,arm:-1}]),
  poleHigh:6.1,
  // 358巷 side entrance of our building (HOME3D-FRONT-EYE-2): wall face at plan x=-8; the door sits z 196..324 (推估
  // from the Street View arrangement: two tiled steps up to a landing, a dark door in a stone frame, a small hood).
  lane:Object.freeze({wallX:-8,z0:196,z1:324,landing:28,riser:14,plinthZ:[20,360],door:218})
};

// Near-round cover: four narrow slabs turned 22.5 degrees apart (a 16-sided disc) that stays plain boxes.
function disc(kit,x,z,y0,y1,d,tint){
  for(let k=0;k<4;k++)kit.rbox('front',x,z,y0,y1,d*.72,d*.72,k*Math.PI/8,tint);
}

// Tiled two-step landing, stone door frame, dark door leaf and hood with a lamp, plus a low granite plinth along the wall.
function laneEntrance(kit,road,t){
  const L=EYE.lane,[wx,wz]=t.planToWorld(L.wallX-30,(L.z0+L.z1)/2),[,,g]=road(wx,wz);
  const w=L.wallX,z0=L.z0,z1=L.z1,top=g+L.landing,zc=(z0+z1)/2;
  const tile=0xc9c2b6,nose=0xe2ddd2,grout=0x8f8a80,granite=0x8e857a,dark=0x2c3235;
  // Steps: lower tread then landing against the wall.
  kit.box('front',w-114,w-64,g,g+L.riser,z0-6,z1+6,tile);
  kit.box('front',w-116,w-114,g+L.riser-2,g+L.riser,z0-6,z1+6,nose);
  kit.box('front',w-64,w,g,top,z0,z1,tile);
  kit.box('front',w-66,w-64,top-2,top,z0,z1,nose);
  for(let z=z0+26;z<z1-10;z+=26)kit.box('front',w-64,w,top,top+.5,z-.5,z+.5,grout);
  for(const x of [w-42,w-21])kit.box('front',x-.5,x+.5,top,top+.5,z0,z1,grout);
  // Door: stone frame, dark leaf with a glass slit and a handle.
  const jb=14;
  kit.box('front',w-7,w,top,top+L.door,z0,z0+jb,granite);
  kit.box('front',w-7,w,top,top+L.door,z1-jb,z1,granite);
  kit.box('front',w-7,w,top+L.door-12,top+L.door,z0,z1,granite);
  kit.box('front',w-4,w-1,top+1,top+L.door-12,z0+jb,z1-jb,dark);
  kit.box('front',w-4.6,w-3.6,top+82,top+190,z0+jb+14,z1-jb-14,0x5d7078);
  kit.box('front',w-8,w-4,top+98,top+148,z1-jb-22,z1-jb-19,0xb9bec0);
  // Hood slab over the door with a downlight.
  kit.box('front',w-60,w,top+L.door+8,top+L.door+14,z0-14,z1+14,0x7d7a74);
  kit.items.at(-1).entryRoof=true;
  kit.box('front',w-60,w-57,top+L.door-4,top+L.door+8,z0-14,z1+14,0x66635e);
  kit.box('front',w-36,w-24,top+L.door+5,top+L.door+8,zc-6,zc+6,0xfff0c4);
  kit.items.at(-1).lampHeight=(top+L.door+5-t.gradeCm-EYE.floor)/100;
  // Low granite plinth either side of the porch (the mosaic base seen along the lane wall).
  kit.box('front',w-5,w,g,g+34,L.plinthZ[0],z0-6,0x6f6a64);
  kit.box('front',w-5,w,g,g+34,z1+6,L.plinthZ[1],0x6f6a64);
  kit.box('front',w-6,w-5,g+34,g+37,L.plinthZ[0],z0-6,0x9a948a);
  kit.box('front',w-6,w-5,g+34,g+37,z1+6,L.plinthZ[1],0x9a948a);
}

export function frontEye({ground,transform:t}={}){
  const kit=makeKit();
  if(!ground||!t?.worldToPlan)return kit;
  const g0=t.gradeCm;
  const road=(wx,wz)=>{const [u,v]=t.worldToPlan(wx,wz);return [u,v,g0+100*(ground(wx,wz)-t.altitude)];};
  const top=g0+EYE.slabTop+1;
  // Pavement manholes: pale rim, dark cover with a crossed rib pattern.
  for(const [x,z] of EYE.manholes){
    disc(kit,x,z,top+.3,top+.9,64,0x8e918f);
    disc(kit,x,z,top+.9,top+1.5,54,0x45484a);
    kit.rbox('front',x,z,top+1.5,top+1.9,46,2.4,0,0x6b6e6e);
    kit.rbox('front',x,z,top+1.5,top+1.9,2.4,46,0,0x6b6e6e);
  }
  // Kerb rain inlets: iron grating with dark slots, flush with the carriageway.
  for(const [x,z] of EYE.inlets){
    const [wx,wz]=t.planToWorld(x,z),[,,g]=road(wx,wz),y=g+EYE.roadLift+.3;
    kit.box('front',x-48,x+48,y,y+.8,z-21,z+21,0x6a6e6f);
    for(let k=0;k<6;k++)kit.box('front',x-42,x+42,y+.8,y+1.3,z-17+k*6.8,z-14+k*6.8,0x1b1e1f);
  }
  // Round covers in the carriageway.
  for(const [wx,wz] of EYE.roadCovers){
    const [u,v,g]=road(wx,wz),y=g+EYE.roadLift+.3;
    disc(kit,u,v,y,y+.7,76,0x5d6061);
    disc(kit,u,v,y+.7,y+1.2,62,0x484b4d);
    kit.rbox('front',u,v,y+1.2,y+1.5,50,2.6,0,0x72767a);
    kit.rbox('front',u,v,y+1.2,y+1.5,2.6,50,0,0x72767a);
  }
  // Yellow tactile guide strip: a base with raised bars across the walking direction.
  {
    const {x0,x1,z0,z1}=EYE.tactile,y=top+.3;
    kit.box('front',x0,x1,y,y+.7,z0,z1,0xd9ad2b);
    for(let x=x0+6;x<x1-3;x+=11)kit.box('front',x,x+4,y+.7,y+1.6,z0+3,z1-3,0xf0cd48);
  }
  // Canopy downlights: small trim ring on the underside, the lens glows at dusk (frontLamp via lampHeight).
  for(const [x,z] of EYE.downlights){
    const y=g0+EYE.downHeight;
    kit.box('front',x-11,x+11,y-.8,y+1.5,z-11,z+11,0x4a4a48);
    kit.box('front',x-8,x+8,y-1.6,y-.8,z-8,z+8,0xfff0c4);
    kit.items.at(-1).lampHeight=(EYE.downHeight-1.2-EYE.floor)/100;
  }
  laneEntrance(kit,road,t);
  // Lane street lights with a curved arm towards the lane centre, as the end lamps have.
  for(const p of EYE.poles){
    const [u,v,g]=road(p.x,p.z),h=EYE.poleHigh*100,s=p.arm,steel=0x767977,ink=0x303536;
    kit.box('front',u-9,u+9,g,g+45,v-9,v+9,ink);
    kit.box('front',u-5.5,u+5.5,g+45,g+h,v-5.5,v+5.5,steel);
    kit.box('front',Math.min(u,u+s*200)-5,Math.max(u,u+s*200)+5,g+h-12,g+h-4,v-3.5,v+3.5,steel);
    kit.box('front',Math.min(u+s*150,u+s*205),Math.max(u+s*150,u+s*205),g+h-9,g+h-5,v-2.5,v+2.5,steel);
    const hx=u+s*215;
    kit.box('front',hx-38,hx+38,g+h-4,g+h+7,v-13,v+13,ink);
    kit.box('front',hx-30,hx+30,g+h-8,g+h-4,v-9,v+9,0xffefbb);
    kit.items.at(-1).lampHeight=(h-6)/100;
  }
  return kit;
}
