// Far band (80-150 m from the home building) of the upper 326巷 and the 金湖路 slope (HOME3D-FAR-BAND, 2026-12-18).
// Written fact list only (tools/far-band-20261218.md); every position, size and colour is an estimate (推估).
// No lettering, no canvases, no textures. Everything is a plain box or ellipsoid in the shared 'front' batches
// so no new draw calls. Hooked from street_hill.js.
import {makeKit,headingYaw} from './detail_kit.js';
import * as lanes from './lanes.js';

export const BAND={
  min:80.7,max:150.5,                       // distance to the home building / world origin, metres
  laneId:'road:439390361',mainId:'road:311576793',otherId:'road:221195129',
  laneFrom:-89,laneTo:-146,                 // world x range along 326巷 (the lane runs west, uphill)
  roadFrom:-100,roadTo:-146,                // world x range along 金湖路
  railOffset:3.93,railUnit:3,railClear:1.1, // south railing: offset from the lane centre line
  lampOffset:4.55,lampEvery:4,              // one lamp every 4th railing post
  treeOffset:7.0,treeStep:6,
  hut:{x:-134,offset:7.6,len:4.8,dep:3.6,wall:2.55},
  slat:{len:5.4,offset:5.2,gap:.14},
  medianOffset:3.95,medianTreeStep:10.5,
  bungalow:{offset:23.5,step:9.2,from:-106,to:-146,len:7.4,dep:5.2,wall:2.7},
  stop:{x:-127}
};
const frac=v=>v-Math.floor(v);
const rnd=(a,b=0)=>frac(Math.sin(a*12.9898+b*78.233)*43758.5453);
const dist=(x,z,c)=>Math.hypot(x-c[0],z-c[1]);

// Polyline with arc length; right-hand normal of a west-running line points south.
function line(pts){
  const out=[];let s=0;
  for(let i=0;i<pts.length;i++){if(i)s+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);out.push({x:pts[i][0],z:pts[i][1],s});}
  return {pts:out,total:s};
}
function at(L,s){
  const p=L.pts;let i=1;while(i<p.length-1&&p[i].s<s)i++;
  const a=p[i-1],b=p[i],l=Math.hypot(b.x-a.x,b.z-a.z)||1,u=Math.max(0,Math.min(1,(s-a.s)/((b.s-a.s)||1)));
  const tx=(b.x-a.x)/l,tz=(b.z-a.z)/l;
  return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,tx,tz,rx:tz,rz:-tx,s};
}
function sAtX(L,x){
  for(let i=1;i<L.pts.length;i++){
    const a=L.pts[i-1],b=L.pts[i];
    if((a.x-x)*(b.x-x)<=0&&a.x!==b.x)return a.s+(b.s-a.s)*(x-a.x)/(b.x-a.x);
  }
  return null;
}
const segDist=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
};
const polyDist=(x,z,pts)=>{let m=Infinity;for(let i=1;i<pts.length;i++)m=Math.min(m,segDist(x,z,pts[i-1],pts[i]));return m;};
// A point `r` metres to the right (south) of a line sample, `a` metres ahead.
const off=(q,a,r)=>[q.x+q.tx*a+q.rx*r,q.z+q.tz*a+q.rz*r];

const NETS=new WeakMap();
const networkOf=data=>{let n=NETS.get(data);if(!n){try{n=lanes.laneNetwork(data);}catch{n=null;}NETS.set(data,n);}return n;};

export function inBand(x,z,home){
  const dh=Math.hypot(x-home[0],z-home[1]),d0=Math.hypot(x,z);
  return dh>=BAND.min&&d0>=BAND.min&&Math.min(dh,d0)<=BAND.max;
}

// Pure plan (world metres). `segs` are the walk route segments, `home` the building anchor.
export function planFarBand({data,segs=[],home=[0,0]}={}){
  const plan={rails:[],posts:[],lamps:[],trees:[],hut:null,slats:[],medianTrees:[],bungalows:[],stop:null};
  const road=id=>data?.roads?.find(r=>r.id===id);
  const lane=road(BAND.laneId),main=road(BAND.mainId),other=road(BAND.otherId);
  if(!lane||!main||!other)return plan;
  const net=networkOf(data);
  const bld=(x,z)=>net?.building?.(x,z)??{inside:false,d:Infinity};
  const clear=(x,z,tx,tz,hl,hw,c)=>lanes.footprintClear?.(x,z,tx,tz,hl,hw,segs,c)??true;
  const ok=(x,z)=>inBand(x,z,home);
  const cwOk=(x,z)=>!(data.crosswalks??[]).some(c=>segDist(x,z,c.p[0],c.p[1])<9);

  // 1. 326巷 south side: dark green iron railing on a low stone wall, stone posts, lamps, white-flowering trees.
  const L=line(lane.p),s0=sAtX(L,BAND.laneFrom),s1=sAtX(L,BAND.laneTo);
  if(s0!=null&&s1!=null){
    const unit=BAND.railUnit;let k=0;
    for(let s=s0;s<s1-unit;s+=unit,k++){
      const m=at(L,s+unit/2),[x,z]=off(m,0,BAND.railOffset);
      if(!ok(x,z)||bld(x,z).inside||bld(...off(m,0,BAND.railOffset+.6)).inside)continue;
      if(!clear(x,z,m.tx,m.tz,unit/2,.25,BAND.railClear))continue;
      plan.rails.push({x,z,tx:m.tx,tz:m.tz,len:unit,k});
      const p=at(L,s),[px,pz]=off(p,0,BAND.railOffset);
      plan.posts.push({x:px,z:pz,tx:p.tx,tz:p.tz,k});
      if(k%BAND.lampEvery===1){
        const [lx,lz]=off(p,0,BAND.lampOffset);
        if(ok(lx,lz)&&!bld(lx,lz).inside&&clear(lx,lz,p.tx,p.tz,.3,.3,BAND.railClear))plan.lamps.push({x:lx,z:lz,tx:p.tx,tz:p.tz});
      }
    }
    let s=s0+2,i=0;
    while(s<s1-2){
      const q=at(L,s),r=BAND.treeOffset+(rnd(i,1)-.5)*1.4,[x,z]=off(q,0,r);
      if(ok(x,z)&&bld(x,z).d>=3.2&&!bld(x,z).inside&&clear(x,z,q.tx,q.tz,.6,.6,2.2))plan.trees.push({x,z,seed:i,h:3.65+rnd(i,2)*.95});
      s+=BAND.treeStep+(rnd(i,3)-.5)*2.4;i++;
    }
    // 2. Red-brick hut with a red-tile roof and a dark grey vertical-slat fence, opposite the wall side.
    const hs=sAtX(L,BAND.hut.x);
    if(hs!=null){
      const q=at(L,hs),[x,z]=off(q,0,BAND.hut.offset);
      const fine=[[-1,-1],[1,-1],[1,1],[-1,1]].every(([a,b])=>{const [cx,cz]=off(q,a*BAND.hut.len/2,BAND.hut.offset+b*BAND.hut.dep/2);return !bld(cx,cz).inside&&ok(cx,cz);});
      if(fine)plan.hut={x,z,tx:q.tx,tz:q.tz,...BAND.hut};
      const fs=hs+BAND.hut.len/2+BAND.slat.len/2+.5,f=at(L,fs),[fx,fz]=off(f,0,BAND.slat.offset);
      if(ok(fx,fz)&&!bld(fx,fz).inside&&clear(fx,fz,f.tx,f.tz,BAND.slat.len/2,.15,1.4))plan.slats.push({x:fx,z:fz,tx:f.tx,tz:f.tz,len:BAND.slat.len});
    }
  }
  // 3. 金湖路: street trees in the concrete median, low old bungalows and a bus stop on the south (west) side.
  const M=line(main.p),m0=sAtX(M,BAND.roadFrom),m1=sAtX(M,BAND.roadTo);
  if(m0!=null&&m1!=null){
    const lo=Math.min(m0,m1),hi=Math.max(m0,m1);
    let i=0;
    for(let s=lo+3;s<hi-2;s+=BAND.medianTreeStep+(rnd(i,5)-.5)*2,i++){
      const q=at(M,s),[x,z]=off(q,0,BAND.medianOffset);
      if(ok(x,z)&&cwOk(x,z)&&!bld(x,z).inside)plan.medianTrees.push({x,z,seed:i,h:3.2+rnd(i,6)*.8});
    }
    const bg=BAND.bungalow,bs0=sAtX(M,bg.from),bs1=sAtX(M,bg.to);
    if(bs0!=null&&bs1!=null){
      let j=0;
      for(let s=Math.min(bs0,bs1);s<Math.max(bs0,bs1);s+=bg.step,j++){
        const q=at(M,s),[x,z]=off(q,0,bg.offset);
        const rect=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>off(q,a*bg.len/2,bg.offset+b*bg.dep/2));
        if(!rect.every(([cx,cz])=>ok(cx,cz)&&!bld(cx,cz).inside&&bld(cx,cz).d>1.2))continue;
        plan.bungalows.push({x,z,tx:q.tx,tz:q.tz,len:bg.len*(.92+rnd(j,7)*.2),dep:bg.dep,wall:bg.wall,j});
      }
    }
    const ss=sAtX(M,BAND.stop.x);
    if(ss!=null){
      const q=at(M,ss),gap=polyDist(q.x,q.z,other.p);
      const [px,pz]=off(q,0,gap+6),[bx,bz]=off(q,0,gap+8.3);
      if(ok(px,pz)&&!bld(bx,bz).inside)plan.stop={pole:[px,pz],bench:[bx,bz],tx:q.tx,tz:q.tz};
    }
  }
  return plan;
}

export function streetFarBand(context){
  const kit=makeKit();
  const {ground,transform:t,data}=context??{};
  if(!ground||!t?.worldToPlan||!data)return kit;
  let segs=[];
  try{segs=lanes.routeSegments?.(context)??[];}catch{segs=[];}
  const plan=planFarBand({data,segs,home:t.anchor});
  const point=(x,z)=>{const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];};
  const box=(o,a,r,y0,y1,len,wid,color)=>{        // a along the heading, r to the right (south), metres; heights cm
    o={tx:1,tz:0,...o};
    const x=o.x+o.tx*a+o.tz*r,z=o.z+o.tz*a-o.tx*r,[u,v,h]=point(x,z);
    kit.rbox('front',u,v,h+y0,h+y1,len*100,wid*100,headingYaw(o.tx,o.tz),color);
  };
  const ball=(o,a,r,y,rx,ry,rz,color)=>{
    o={tx:1,tz:0,...o};
    const x=o.x+o.tx*a+o.tz*r,z=o.z+o.tz*a-o.tx*r,[u,v,h]=point(x,z);
    kit.blob('front',u,h+y,v,rx*100,ry*100,rz*100,color);
  };
  const green=0x2f4d3d,stone=0xb9ad98,post=0xa89c88,cap=0xcdc3b2;
  // Railing: low stone wall, two iron rails, slim balusters; stone posts with caps every unit.
  for(const r of plan.rails){
    // Arcade entrance opposite the upper bend. Leave the flanking
    // stone piers and lantern in place, with a paved approach between.
    if(r.x>-95 && r.x<-92){
      box(r,0,0,0,9,2.54,1.95,cap);
      continue;
    }
    box(r,0,0,-25,55,r.len+.04,.3,stone);
    box(r,0,0,57,63,r.len,.3,cap);
    box(r,0,0,66,72,r.len,.06,green);box(r,0,0,128,134,r.len,.06,green);
    const n=Math.floor(r.len/.23);
    for(let i=0;i<n;i++)box(r,-r.len/2+.2+i*(r.len-.4)/(n-1),0,72,128,.03,.03,green);
  }
  for(const p of plan.posts){
    box(p,0,0,-25,150,.42,.42,post);box(p,0,0,150,162,.52,.52,cap);ball(p,0,0,170,.16,.14,.16,cap);
  }
  // European-style lamp: dark post, collar, side bracket and a cream lantern with a cap and finial.
  const iron=0x2b3b33;
  for(const l of plan.lamps){
    box(l,0,0,-20,60,.34,.34,iron);box(l,0,0,60,330,.1,.1,iron);box(l,0,0,150,158,.18,.18,iron);
    box(l,0,.25,300,306,.5,.05,iron);
    box(l,0,0,330,336,.38,.38,iron);
    box(l,0,0,336,392,.3,.3,0xf6e7b8);
    kit.items.at(-1).lampHeight=3.64; // lens centre, metres above local grade
    box(l,0,0,392,404,.42,.42,iron);ball(l,0,0,416,.09,.1,.09,iron);
  }
  // White-flowering trees: slim trunk, green crown, scattered white blossom clusters.
  const tree=(o,h,trunk,crown,crown2,white)=>{
    box({x:o.x,z:o.z,tx:1,tz:0},0,0,-15,h*100,.29,.29,trunk);
    ball(o,0,0,h*100+90,2.2,1.5,2.0,crown);ball(o,.5,.3,h*100+190,1.5,1.05,1.4,crown2);
    return white;
  };
  for(const o of plan.trees){
    tree(o,o.h,0x6a5140,0x4a7843,0x5c8c4a);
    for(const [a,r,y,s,c] of [[.9,.5,.9,.62,0xf8f4ec],[-.8,.7,1.15,.55,0xf1ece2],[.2,-.9,1.35,.6,0xfbf7f1],[-.4,-.5,1.7,.5,0xf4efe6]])
      ball(o,a,r,o.h*100+y*100,s,s*.7,s*.9,c);
  }
  // Red-brick hut (brick courses, plank door, small window, stepped red-tile roof) and dark grey slat fence.
  const H=plan.hut;
  if(H){
    const brick=0x9c4b36,course=0xb06a50;
    box(H,0,0,-30,H.wall*100,H.len,H.dep,brick);
    for(let c=0;c<5;c++)box(H,0,0,35+c*45,40+c*45,H.len+.04,H.dep+.04,course);
    box(H,0,-H.dep/2-.02,0,205,1.0,.06,0x3d3a37);box(H,1.5,-H.dep/2-.02,95,165,.9,.06,0x39464a);
    const roof=[[H.len+.7,H.dep+.7,0],[H.len-.1,H.dep-.1,14],[H.len-.9,H.dep-.9,28],[H.len-1.7,H.dep-1.7,42]];
    roof.forEach(([l,d,y],i)=>box(H,0,0,H.wall*100+y,H.wall*100+y+16,l,d,i===3?0x86372a:0xa24a35));
  }
  for(const f of plan.slats){
    const n=Math.floor(f.len/BAND.slat.gap);
    box(f,0,0,20,28,f.len,.05,0x474b4e);box(f,0,0,175,183,f.len,.05,0x474b4e);
    for(let i=0;i<n;i++)box(f,-f.len/2+.08+i*BAND.slat.gap,0,0,200,.07,.05,i%2?0x3e4245:0x4b4f52);
  }
  // Street trees in the concrete median.
  for(const o of plan.medianTrees){
    box({x:o.x,z:o.z,tx:1,tz:0},0,0,30,o.h*100,.24,.24,0x5b4a3a);
    ball(o,0,0,o.h*100+80,1.9,1.35,1.8,0x3f7138);ball(o,-.6,.3,o.h*100+170,1.3,.95,1.2,0x5a8a3a);
  }
  // Low old bungalows: plain plaster walls, hip tile roof, door and two windows facing the road (north).
  const WALLS=[0xcfc3a6,0xb7bfb4,0xcaa99a,0xd7cdb8];
  for(const b of plan.bungalows){
    const w=WALLS[b.j%WALLS.length],f={x:b.x,z:b.z,tx:b.tx,tz:b.tz};
    box(f,0,0,-30,b.wall*100,b.len,b.dep,w);
    box(f,0,0,0,18,b.len+.1,b.dep+.1,0x8e8a80);
    const front=-b.dep/2-.03;
    box(f,-b.len*.18,front,0,205,.95,.06,0x4a3f36);
    for(const a of [b.len*.2,b.len*.36])box(f,a,front,105,190,.9,.06,0x39464a);
    [[b.len+.9,b.dep+.9,0],[b.len-.3,b.dep-.3,16],[b.len-1.5,b.dep-1.5,32]].forEach(([l,d,y],i)=>box(f,0,0,b.wall*100+y,b.wall*100+y+17,l,d,i===2?0x83402f:0x9c4a36));
    box(f,b.len*.28,b.dep*.15,b.wall*100+40,b.wall*100+130,.5,.5,0x8b8478);
  }
  // Bus stop: pole with a blank blue plate, and a bench under a small flat canopy.
  const S=plan.stop;
  if(S){
    const o={x:S.pole[0],z:S.pole[1],tx:S.tx,tz:S.tz},p={x:S.bench[0],z:S.bench[1],tx:S.tx,tz:S.tz};
    box(o,0,0,0,260,.09,.09,0x6c7072);box(o,0,0,185,250,.05,.8,0x1f5fa8);
    box(p,0,0,42,48,1.8,.5,0x8a6a45);box(p,0,.22,48,92,1.8,.06,0x8a6a45);
    for(const a of [-.8,.8])box(p,a,0,0,42,.08,.42,0x4a4f50);
    for(const a of [-1,1])box(p,a,.2,0,235,.07,.07,0x6c7072);
    box(p,0,0,235,245,2.4,1.2,0x7a8b96);
  }
  return kit;
}
