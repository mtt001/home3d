// Real-street gaps on the walk route uphill from the home building (HOME3D-STREET-GAPS).
// Positions are estimates laid along the mapped OSM lane (way 439390361, 326巷 upper part)
// and the two 金湖路 carriageways (311576793 / 221195129). No lettering anywhere: signs are
// blank colour plates. Everything goes into the shared 'front' kit batches (no new draw calls).
// The placement is a pure plan in world metres so it can be tested without Three.js.
import {makeKit,headingYaw} from './detail_kit.js';
import * as lanes from './lanes.js';

export const GAPS={
  laneId:'road:439390361',mainId:'road:311576793',otherId:'road:221195129',
  carFrom:-112,carTo:-212,carOffset:4.0,carHalfLen:2.2,carHalfWid:.86,carClear:.6,
  wallFrom:-96,wallTo:-216,wallOffset:5.2,wallHigh:3.4,
  westFrom:-215,westTo:-100,eastFrom:30,eastTo:88,medianWest:-3.95,
  homeClear:80.7
};
const CAR_COLORS=[0x3c4044,0xb8bcbf,0x1b1c1e,0xe6e6e2,0x55595c,0xa7abae,0x2a2d30];
const frac=v=>v-Math.floor(v);
const rnd=(a,b=0)=>frac(Math.sin(a*12.9898+b*78.233)*43758.5453);

// Polyline with arc length, tangent (tx,tz) and left normal n=(-tz,tx) at every vertex.
function line(pts){
  const out=[];let s=0;
  for(let i=0;i<pts.length;i++){
    if(i)s+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
    out.push({x:pts[i][0],z:pts[i][1],s});
  }
  return {pts:out,total:s};
}
function at(L,s){
  const p=L.pts;let i=1;
  while(i<p.length-1&&p[i].s<s)i++;
  const a=p[i-1],b=p[i],l=Math.hypot(b.x-a.x,b.z-a.z)||1,u=Math.max(0,Math.min(1,(s-a.s)/(b.s-a.s||1)));
  const tx=(b.x-a.x)/l,tz=(b.z-a.z)/l;
  return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,tx,tz,nx:-tz,nz:tx,s};
}
// First arc length where the line reaches world x (the lines here run west, x decreasing).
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

export function planStreetGaps({data,segs=[],scooters=[]}={}){
  const plan={cars:[],wall:[],median:[],studs:[],arrows:[],hedges:[],lattice:[],bench:null,plate:null};
  const road=id=>data?.roads?.find(r=>r.id===id);
  const lane=road(GAPS.laneId),main=road(GAPS.mainId),other=road(GAPS.otherId);
  if(!lane||!main||!other)return plan;
  const crosswalks=data.crosswalks??[];
  const net=lanes.laneNetwork?.(data);
  const inBuilding=(x,z)=>!!net?.building?.(x,z)?.inside;
  const clearOfRoute=(x,z,tx,tz,hl,hw,clear)=>lanes.footprintClear?.(x,z,tx,tz,hl,hw,segs,clear)??true;
  const cwOk=(x,z)=>!crosswalks.some(c=>segDist(x,z,c.p[0],c.p[1])<9);

  // 1. Parked cars on the wall side (north, uphill right) of 326巷.
  const L=line(lane.p);
  const s0=sAtX(L,GAPS.carFrom),s1=sAtX(L,GAPS.carTo);
  if(s0!=null&&s1!=null){
    let s=s0+1,k=0;
    while(s<s1-2&&plan.cars.length<8){
      const q=at(L,s),x=q.x+q.nx*GAPS.carOffset,z=q.z+q.nz*GAPS.carOffset;
      const car={x,z,tx:q.tx,tz:q.tz,color:CAR_COLORS[k%CAR_COLORS.length],covered:false};
      const free=clearOfRoute(x,z,q.tx,q.tz,GAPS.carHalfLen,GAPS.carHalfWid,GAPS.carClear)
        &&!scooters.some(c=>Math.hypot(c.x-x,c.z-z)<GAPS.carHalfLen+.8)
        &&!inBuilding(x,z);
      if(free){plan.cars.push(car);k++;s+=5.6+rnd(k,3)*3;}else s+=1;
    }
    if(plan.cars.length>=4)plan.cars[3].covered=true;
  }
  // 2. Lattice retaining wall behind the cars (326巷 upper part).
  const w0=sAtX(L,GAPS.wallFrom),w1=sAtX(L,GAPS.wallTo);
  if(w0!=null&&w1!=null){
    const cell=2.4,n=Math.floor((w1-w0)/cell);
    for(let i=0;i<n;i++){
      const a=at(L,w0+i*cell),b=at(L,w0+(i+1)*cell),m=at(L,w0+(i+.5)*cell);
      plan.wall.push({x:m.x+m.nx*GAPS.wallOffset,z:m.z+m.nz*GAPS.wallOffset,tx:m.tx,tz:m.tz,len:Math.hypot(b.x-a.x,b.z-a.z),i});
    }
  }
  // 3. 金湖路: median, arrows, hedges, bench and a blank blue plate.
  const M=line(main.p);
  const section=(x0,x1,west)=>{
    const a=sAtX(M,x0),b=sAtX(M,x1);if(a==null||b==null)return;
    const lo=Math.min(a,b),hi=Math.max(a,b),step=2.7;
    for(let s=lo+1,i=0;s<hi-1;s+=step,i++){
      const q=at(M,s);
      const gap=polyDist(q.x,q.z,other.p);
      const rm=west?GAPS.medianWest:-gap/2;
      const mx=q.x+q.nx*rm,mz=q.z+q.nz*rm;
      if(!cwOk(mx,mz)||!clearOfRoute(mx,mz,q.tx,q.tz,1.4,.4,.6))continue;
      plan.median.push({x:mx,z:mz,tx:q.tx,tz:q.tz,len:step+.02,west});
      for(const d of [-step/2+.3,step/2-.3]){
        plan.studs.push({x:mx+q.tx*d,z:mz+q.tz*d,tx:q.tx,tz:q.tz,west});
      }
      for(const r of west?[7.65,-15.2]:[7.65,-gap-5.5-1.1]){
        const hx=q.x+q.nx*r,hz=q.z+q.nz*r;
        if(inBuilding(hx,hz)||!cwOk(hx,hz)||!clearOfRoute(hx,hz,q.tx,q.tz,step/2,.3,.6))continue;
        plan.hedges.push({x:hx,z:hz,tx:q.tx,tz:q.tz,len:step+.02,r});
      }
      // Lane arrows every ~40 m: straight on both carriageways, right-turn only on the outer lane.
      if(i%15===7){
        const kind=west&&i%30===7?'right':'straight';
        const lanes2=[[west?-1.55:-1.4,1],[west?3.15:3.2,kind==='right'?-1:1]];
        for(const [r,dir] of lanes2){
          const ax=q.x+q.nx*r,az=q.z+q.nz*r;
          if(inBuilding(ax,az)||!cwOk(ax,az))continue;
          plan.arrows.push({x:ax,z:az,tx:q.tx,tz:q.tz,kind:dir<0?'right':'straight',side:'near'});
        }
        const fx=q.x+q.nx*(-gap+1.5),fz=q.z+q.nz*(-gap+1.5);
        if(!inBuilding(fx,fz)&&cwOk(fx,fz))plan.arrows.push({x:fx,z:fz,tx:-q.tx,tz:-q.tz,kind:'straight',side:'far'});
      }
    }
  };
  section(GAPS.westFrom,GAPS.westTo,true);
  section(GAPS.eastFrom,GAPS.eastTo,false);
  // West side pavement: wooden bench facing the road and a blank blue plate on a short pole.
  const bs=sAtX(M,-168);
  if(bs!=null){
    const q=at(M,bs),r=7.35;
    plan.bench={x:q.x+q.nx*r,z:q.z+q.nz*r,tx:q.tx,tz:q.tz,nx:q.nx,nz:q.nz};
    const p=at(M,bs+6);
    plan.plate={x:p.x+p.nx*7.55,z:p.z+p.nz*7.55,tx:p.tx,tz:p.tz};
  }
  return plan;
}

// Lattice retaining wall of the district stretch (north of 金湖路, west): extra ribs on the existing wall.
export function streetGaps(context){
  const kit=makeKit();
  const {ground,transform:t,data}=context??{};
  if(!ground||!t?.worldToPlan||!data)return kit;
  let segs=[];
  try{segs=lanes.routeSegments?.(context)??[];}catch{segs=[];}
  let scooters=[];
  try{
    const net=lanes.scheduledNetwork?.(context)??lanes.laneNetwork?.(data),lane=net?.lanes?.find(l=>l.id===GAPS.laneId);
    scooters=(lane&&lanes.laneScooters?.(net,lane,segs))??[];
  }catch{scooters=[];}
  const plan=planStreetGaps({data,segs,scooters});
  context.parkedBays=plan.cars;
  const point=(x,z)=>{const [u,v]=t.worldToPlan(x,z);return [u,v,t.gradeCm+100*(ground(x,z)-t.altitude)];};
  const yaw=(tx,tz)=>headingYaw(tx,tz);
  // Box along a heading, offsets in metres along (a) / across (b) the heading, heights in cm above the ground.
  const part=(o,a,b,y0,y1,len,wid,color,extraYaw=0,slope=0)=>{
    const x=o.x+o.tx*a-o.tz*b,z=o.z+o.tz*a+o.tx*b,[u,v,h]=point(x,z);
    kit.rbox('front',u,v,h+y0,h+y1,len*100,wid*100,yaw(o.tx,o.tz)+extraYaw,color);
    if(slope)kit.items.at(-1).slope=slope;
  };
  const ball=(o,a,b,y,rx,ry,rz,color)=>{
    const x=o.x+o.tx*a-o.tz*b,z=o.z+o.tz*a+o.tx*b,[u,v,h]=point(x,z);
    kit.blob('front',u,h+y,v,rx*100,ry*100,rz*100,color);
  };
  // The planting that gets real leaves when he is near (leaf_edges.js reads these, as it does the lane hedges).
  kit.shrubs=[];
  const shrub=(o,a,b,y,r,h,color)=>{
    const x=o.x+o.tx*a-o.tz*b,z=o.z+o.tz*a+o.tx*b;
    kit.shrubs.push({x,y:ground(x,z)+y,z,r,h,color:[16,8,0].map(s=>(((color>>s&255)/255+.055)/1.055)**2.4)});
  };
  // All panels share the existing front InstancedMesh. Use one grade per
  // chassis so the roof, lights and windows stay aligned on the uphill bend.
  let slot=0;
  for(const [index,c] of plan.cars.entries()){
    const suv=!c.covered&&index%3===1;
    const paint=c.covered?0xb9bfc2:c.color, glass=c.covered?0xb1b6b9:0x293c49;
    const height=a=>ground(c.x+c.tx*a,c.z+c.tz*a);
    const pitch=Math.atan2(height(1.4)-height(-1.4),2.8);
    const base=t.gradeCm+100*((height(1.4)+height(-1.4))/2-t.altitude);
    Object.assign(c,{y:(base-t.gradeCm)/100+t.altitude,pitch,start:slot,count:0});
    const panel=(a,b,y,len,w,h,tint,tilt=0)=>{
      slot++;c.count++;
      const u=a*Math.cos(pitch)-y*Math.sin(pitch);
      const [x,z]=t.worldToPlan(c.x+c.tx*u-c.tz*b,c.z+c.tz*u+c.tx*b);
      const mid=base+100*(y*Math.cos(pitch)+a*Math.sin(pitch));
      kit.rbox('front',x,z,mid-h*50,mid+h*50,len*100,w*100,yaw(c.tx,c.tz),tint);
      kit.items.at(-1).slope=pitch+tilt;
      kit.items.at(-1).parkedCar=true;
    };
    panel(0,0,.38,4.2,1.61,.28,0x26292c);
    panel(0,0,.655,4.36,1.68,.47,paint);
    panel(1.62,0,.915,1.06,1.62,.105,paint,-.09);
    panel(-1.78,0,.94,.74,1.63,.12,paint,.05);
    const rise=suv ? .69:.54, roof=.91+rise;
    const rear=suv?-1.84:-1.23, front=.57;
    const pane=(a,b,y0,y1,offset,width,h,tint)=>{
      panel((a+b)/2,offset,(y0+y1)/2,Math.hypot(b-a,y1-y0),width,h,tint,Math.atan2(y1-y0,b-a));
    };
    panel((rear+front)/2,0,.91+rise/2,front-rear,1.51,rise,glass);
    pane(front,1.33,roof,.91,0,1.51,.06,glass);
    pane(-1.94,rear,.91,roof,0,1.51,.06,glass);
    panel((rear+front)/2,0,roof+.025,front-rear+.04,1.55,.076,paint);
    if(suv)for(const b of [-.55,.55])panel(-.63,b,roof+.09,1.96,.06,.064,0x333638);
    for(const side of [-1,1]){
      for(const x of [-1.4,1.4]){
        // Six narrow chords form a twelve-sided tread in the existing
        // front batch. Stagger depths so the sidewalls never Z-fight.
        for(let i=0;i<6;i++)panel(x,side*.752,.31,.616,.2+.001*i,.165,0x191c20,i*Math.PI/6);
        for(let i=0;i<3;i++)panel(x,side*.858,.31,.31,.012+.001*i,.179,i?0x90989c:0x9da2a4,i*Math.PI/3);
        panel(x,side*.867,.31,.084,.012,.084,0x515960);
      }
      if(c.covered)continue;
      panel(-.15,side*.759,.91+rise/2,.088,.04,rise,0x1b2229);
      pane(front,1.33,roof,.91,side*.757,.062,.075,paint);
      pane(-1.94,rear,.91,roof,side*.757,.07,.09,paint);
      panel(.78,side*.848,1.03,.07,.21,.055,0x252a30);
      panel(.78,side*.944,1.076,.15,.165,.12,paint);
      panel(.70,side*.944,1.076,.018,.14,.09,0x536675);
      panel(2.181,side*.59,.74,.036,.38,.134,0xf7edcc);
      panel(-2.18,side*.59,.774,.035,.4,.144,0xa4332e);

    }
    if(!c.covered){
      panel(2.178,0,.455,.08,1.59,.09,0x36383a);
      panel(2.181,0,.59,.035,.81,.19,0x24282a);
      panel(-2.186,0,.654,.03,.55,.196,0x26292c);
      panel(-2.206,0,.654,.015,.45,.138,0xe5e3d8);
      panel(-2.18,0,.467,.054,1.59,.06,0x36383a);
      for(const side of [-1,1]){
        panel(-2.203,side*.467,.754,.016,.113,.048,0xeee2c6);
        panel(-2.203,side*.705,.805,.016,.144,.046,0xd97929);
      }
    }
  }
  // Lattice concrete wall: moss-dark panel, repeating diamond ribs, ferns on top.
  const H=GAPS.wallHigh*100;
  for(const w of plan.wall){
    const dark=w.i%3===0?0x35452f:0x3f4e36;
    part(w,0,0,0,H,w.len,.45,dark);
    // Ribs stand proud of the panel on the lane side (+ b is the left normal = north; lane side is -b).
    for(const f of [0,.5,1])part(w,-w.len/2+f*w.len,-.27,0,H,.2,.12,0x77786c);
    for(const y of [0,H/2-6,H-12])part(w,0,-.27,y,y+12,w.len,.12,0x77786c);
    for(const [a,y0,sgn] of [[-w.len/4,0,1],[w.len/4,0,-1],[-w.len/4,H/2,-1],[w.len/4,H/2,1]]){
      // Each brace spans half the 340 cm wall height, not a quarter.
      // Anchor at the panel centre so the slope does not shift individual ends.
      const rise=H/200,run=w.len/2;
      const h=point(w.x,w.z)[2];
      const [u,v]=t.worldToPlan(w.x+w.tx*a+w.tz*.31,w.z+w.tz*a-w.tx*.31);
      const mid=h+y0+H/4;
      kit.rbox('front',u,v,mid-4,mid+4,Math.hypot(run,rise)*100,8,yaw(w.tx,w.tz),0x6e6f64);
      kit.items.at(-1).slope=sgn*Math.atan2(rise,run);
    }
    // A slope lattice: plants root in its cells, more at the foot of each, some cells barer than others.
    const greens=[0x46683a,0x567a3f,0x3a5a34,0x66853f,0x4d6f46];
    for(const [col,a] of [-w.len/4,w.len/4].entries())for(const [row,y0] of [0,H/2].entries()){
      const seed=w.i*4+col*2+row,n=Math.floor(rnd(seed,31)*3);   // 0 to 2: the blobs are triangles on every frame
      for(let k=0;k<n;k++){
        const u=rnd(seed,32+k)-.5,v=rnd(seed,40+k);
        ball(w,a+u*w.len*.34,-.2-.04*rnd(seed,48+k),y0+16+v*v*H*.28,.18+.16*rnd(seed,56+k),.11+.12*v,.12,
          greens[(seed+k)%greens.length]);
      }
    }
    // The bush at the foot: two leafy domes of different heights over a few dark masses, not one smooth oval.
    if(w.i%4===1)for(const [a,r,h] of [[-.42,.5,.55],[.4,.62,.72]]){
      for(const [da,y,k] of [[-.2,.16,.55],[.22,.2,.5],[0,h*.55,.48]])ball(w,a+da*r,-.34,y,r*k,r*k*.8,r*k*.8,0x2c4a28);
      shrub(w,a,-.34,.02,r,h,greens[(w.i+(a>0?1:3))%greens.length]);
    }
    else if(w.i%2===0)shrub(w,(rnd(w.i,110)-.5)*w.len*.6,-.24,.04,.32,.34,greens[w.i%greens.length]);
    if(w.i%2===0){
      ball(w,-.5,.05,H+14,.5,.28,.45,0x3d7a35);
      ball(w,.35,.05,H+18,.4,.32,.4,0x4f8c3a);
    }
  }
  // Median: a concrete cap with small yellow reflector studs (the west stretch widens the existing yellow-topped kerb).
  for(const m of plan.median)part(m,0,0,10,m.west?36:34,m.len,m.west ? .82:1,0xa9a79f);
  for(const s of plan.studs)part(s,0,0,s.west?36:34,s.west?41:39,.14,.14,0xf2c22d);
  for(const h of plan.hedges)part(h,0,0,10,66,h.len,.55,0x3d6a33);
  // Arrows painted flat: shaft plus head; the right-turn arrow bends to the outer side.
  const white=0xefeee7;
  for(const a of plan.arrows){
    const flip=a.side==='far'?1:1;
    if(a.kind==='straight'){
      part(a,-.2,0,15.6,17.2,2.6,.24,white);
      part(a,1.35,.2*flip,15.6,17.2,.9,.16,white,Math.PI*.78);
      part(a,1.35,-.2*flip,15.6,17.2,.9,.16,white,-Math.PI*.78);
    }else{
      part(a,-.6,0,15.6,17.2,1.8,.24,white);
      part(a,.6,-.55,15.6,17.2,1.4,.24,white,-Math.PI*.25);
      part(a,1.12,-1.05,15.6,17.2,.9,.16,white,-Math.PI*.78+Math.PI*.25);
      part(a,1.12,-1.05,15.6,17.2,.9,.16,white,Math.PI*.78-Math.PI*.1);
    }
  }
  // Wooden bench (seat, back, two ends) and a plain blue plate on a short pole.
  if(plan.bench){
    const b=plan.bench,wood=0x8a6a45,iron=0x4a4f50;
    part(b,0,0,42,47,1.7,.48,wood);
    part(b,0,.2,47,90,1.7,.06,wood);
    for(const a of [-.7,.7])part(b,a,0,0,42,.08,.42,iron);
  }
  if(plan.plate){
    const p=plan.plate;
    part(p,0,0,0,230,.09,.09,0x6c7072);
    part(p,0,0,160,225,.05,.78,0x1f5fa8);
    part(p,0,0,164,221,.065,.74,0x1a4f90);
  }
  return kit;
}
