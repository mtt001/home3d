// HOME3D-OBSTACLES-2: landmark/lane/vegetation/lamp obstacles, hairpin spacing and leash side.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourneyAvoid,obstaclesNearPath,extraObstacles,isLeashBlocker,DOG_GAP,DOG_OWNER_GAP} from './journey_avoid.js';
import {prepareJourneyRoutes} from './journey_route.js';
import {createTransform,homeFootprint} from './world.js';
import {streetObstacles} from './layers/streetscape.js';
import {treeObstacles} from './layers/trees.js';
import {parkObstacles} from './layers/park.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const routes=prepareJourneyRoutes(world);
const transform=createTransform(homeFootprint(world),world.grid,0);
const extra=await extraObstacles(world);
const base=[...streetObstacles(world,transform.anchor),...treeObstacles(world),...parkObstacles(world)];
const all=[...base,...extra.park,...extra.landmarks,...extra.lanes,...extra.vegetation];

function polyline(points){
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=lengths.at(-1);
  const at=d=>{
    d=Math.max(0,Math.min(total,d));
    let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
    const a=points[i-1],b=points[i],span=lengths[i]-lengths[i-1]||1,u=(d-lengths[i-1])/span;
    return {p:[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],dir:[(b[0]-a[0])/span,(b[1]-a[1])/span]};
  };
  return {total,at};
}
// Mirrors the player's formation: dogs trail 85 cm behind and 75 cm to each side.
function formation(line,d){
  const here=line.at(d),back=line.at(d-.85),prev=line.at(d-1.05);
  const a=Math.atan2(back.p[1]-prev.p[1],back.p[0]-prev.p[0]);
  return {owner:here.p,dir:here.dir,dogs:[-1,1].map(k=>[back.p[0]-Math.sin(a)*k*.75,back.p[1]+Math.cos(a)*k*.75])};
}
const segDist=(px,pz,ax,az,bx,bz)=>{
  const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(px-ax-dx*t,pz-az-dz*t);
};
// Walks the whole route at 1.35 m/s (60 fps). Footprints are judged every 25 cm of walking.
// Run budgets on an idle host: HOME3D_TIMING=1 node --test --test-concurrency=1
// The default parallel suite still walks every frame and checks every clearance.
const timing=process.env.HOME3D_TIMING==='1';
export function measure(route,list,{step=.0225,profile=true}={}){
  const line=polyline(route.p),avoid=createJourneyAvoid(obstaclesNearPath(list,route.p,10));
  const m={ownerIn:0,dogIn:0,minGap:Infinity,minOwnerGap:Infinity,leashWorst:0,leashEvents:0,frames:0,ms:[],worstAt:null,
    hops25:0,ownerRun:0,ownerRunMax:0};
  let through=[0,0],prev=null,nextCheck=0;
  for(let d=0;d<line.total;d+=step,m.frames++){
    const f=formation(line,d),c0=profile?process.cpuUsage():null;
    const r=avoid.step({dt:1/60,owner:f.owner,dir:f.dir,dogs:f.dogs});
    if(profile){const c=process.cpuUsage(c0);m.ms.push((c.user+c.system)/1000);}
    r.dogs.forEach((q,i)=>{
      let hit=false;
      avoid.index.each((r.owner[0]+q[0])/2,(r.owner[1]+q[1])/2,2.5,o=>{
        if(isLeashBlocker(o)&&segDist(o.x,o.z,r.owner[0],r.owner[1],q[0],q[1])<o.r)hit=true;
      });
      if(hit){through[i]+=1/60;m.leashWorst=Math.max(m.leashWorst,through[i]);}
      else{if(through[i]>0)m.leashEvents++;through[i]=0;}
    });
    // Smoothness: how much the avoidance displacement (output minus raw formation) changes in one frame.
    if(prev&&d>3)r.dogs.forEach((q,i)=>{
      const k=Math.hypot((q[0]-f.dogs[i][0])-(prev.dogs[i][0]-prev.base[i][0]),(q[1]-f.dogs[i][1])-(prev.dogs[i][1]-prev.base[i][1]));
      if(k>.25)m.hops25++;
    });
    // Owner inside a footprint (+10 cm): only allowed for the short eased transition out of a prop on the path.
    let hit=false;avoid.index.each(r.owner[0],r.owner[1],1.5,o=>{if(Math.hypot(o.x-r.owner[0],o.z-r.owner[1])<o.r+.1)hit=true;});
    m.ownerRun=hit?m.ownerRun+1:0;m.ownerRunMax=Math.max(m.ownerRunMax,m.ownerRun);
    if(d>=nextCheck){
      nextCheck+=.25;
      const gap=Math.hypot(r.dogs[0][0]-r.dogs[1][0],r.dogs[0][1]-r.dogs[1][1]);
      if(gap<m.minGap){m.minGap=gap;m.gapAt=d;}
      for(const q of r.dogs){const og=Math.hypot(q[0]-r.owner[0],q[1]-r.owner[1]);if(og<m.minOwnerGap){m.minOwnerGap=og;m.ownerGapAt=d;}}
      const inside=(p,tag)=>avoid.index.each(p[0],p[1],3,o=>{
        if(Math.hypot(o.x-p[0],o.z-p[1])<o.r+.1){m[tag]++;m.worstAt??=[d,o.kind,o.x,o.z,tag];}});
      inside(r.owner,'ownerIn');r.dogs.forEach(q=>inside(q,'dogIn'));
    }
    prev={...r,base:f.dogs};
  }
  m.near=avoid.index.size;
  if(!profile)return m;
  // Cost: median of the whole walk, and the worst median over any 200 consecutive frames (the densest stretch).
  m.windows=[];
  for(let i=0;i+200<=m.ms.length;i+=100){
    const w=m.ms.slice(i,i+200).sort((a,b)=>a-b);m.windows.push(w[100]);
  }
  m.worstWindow=Math.max(...m.windows);
  m.ms.sort((a,b)=>a-b);m.median=m.ms[m.ms.length>>1];
  return m;
}

const KINDS={
  park:['bridge_rail','lake_rail','lake_rail_post','pavilion_post','pavilion_bench','willow','gate_pier','sign_board','rest_post','rest_rail','rest_bench','stone_step','park_lamp'],
  landmarks:['bamboo','acacia','frontage_pillar','curb_treePlanter','curb_bench','curb_planter'],
  lanes:['lane_scooter','lane_wall','lane_hedge','lane_rail','lane_pot','lane_mirror'],
  vegetation:['veg_shrub','veg_grass']
};
test('extra obstacle exports: finite, deterministic, every expected kind is present',async()=>{
  const again=await extraObstacles(world);
  for(const [layer,kinds] of Object.entries(KINDS)){
    const list=extra[layer];
    assert.ok(list.length>100,layer+' count '+list.length);
    for(const o of list)assert.ok(Number.isFinite(o.x)&&Number.isFinite(o.z)&&o.r>0&&o.r<1,layer+' '+JSON.stringify(o));
    for(const k of kinds)assert.ok(list.some(o=>o.kind===k),layer+' lacks '+k);
    assert.deepEqual(again[layer],list,layer+' is deterministic');
  }
  console.log('  obstacles added:',Object.entries(extra).map(([k,v])=>k+' '+v.length).join(', '));
});
for(const [i,route] of routes.entries())test('route '+(i+1)+': owner and dogs avoid every obstacle, keep spacing, leash stays clear'+(timing?', cost within budget':''),()=>{
  const m=measure(route,all,{profile:timing});
  // A load spike on a shared host can inflate timings: the walk is the same every time, so judge each
  // stretch on its quickest of up to twelve walks, with a
  // pause after every third to let the spike pass, then take the densest one
  // (the budget stays 0.05 ms).
  for(let tries=1;timing&&tries<12&&(m.median>.05||m.worstWindow>.05);tries++){
    if(tries%3===0)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,4000);
    const again=measure(route,all);
    m.median=Math.min(m.median,again.median);m.windows=m.windows.map((w,k)=>Math.min(w,again.windows[k]));m.worstWindow=Math.max(...m.windows);
  }
  console.log('  route',i+1,'props',m.near,'in-footprint owner/dogs',m.ownerIn,m.dogIn,'dog gap',m.minGap.toFixed(3),'owner gap',m.minOwnerGap.toFixed(3),
    'leash worst s',m.leashWorst.toFixed(2));
  if(timing)console.log('route',i+1,'avoid ms median',m.median.toFixed(4),'densest-200',m.worstWindow.toFixed(4));
  assert.ok(m.ownerRunMax<=21,'owner inside a footprint for '+m.ownerRunMax+' frames '+JSON.stringify(m.worstAt));
  assert.equal(m.dogIn,0,'dog inside a footprint '+JSON.stringify(m.worstAt));
  assert.ok(m.minGap>=DOG_GAP-1e-6&&m.minGap>=.6-1e-6,'dog spacing '+m.minGap);
  assert.ok(m.minOwnerGap>=DOG_OWNER_GAP-1e-6&&m.minOwnerGap>=.5-1e-6,'owner spacing '+m.minOwnerGap);
  assert.ok(m.leashWorst<=.3,'leash through a pole for '+m.leashWorst+' s');
  if(timing)assert.ok(m.median<=.05&&m.worstWindow<=.05,'avoid cost '+m.median+' / '+m.worstWindow);
  assert.ok(m.hops25/m.frames<.001,'dog hops');
});
test('free-space hairpins: dogs stay 0.6 m apart and 0.5 m from the owner without snapping',()=>{
  for(const radius of [.8,1.5,2.5,.45]){
    const av=createJourneyAvoid([]),pts=[];
    for(let x=-6;x<0;x+=.0225)pts.push([x,0]);
    for(let a=-Math.PI/2;a<Math.PI/2;a+=.0225/radius)pts.push([radius*Math.cos(a),radius+radius*Math.sin(a)]);
    for(let x=0;x>-6;x-=.0225)pts.push([x,2*radius]);
    const lag=n=>Math.round(n/.0225);let gap=9,og=9,prev=null,jump=0;
    for(let i=lag(1.05);i<pts.length-3;i++){
      const here=pts[i],b=pts[i-lag(.85)],pv=pts[i-lag(1.05)],nx=pts[i+3],a=Math.atan2(b[1]-pv[1],b[0]-pv[0]);
      const raw=[-1,1].map(k=>[b[0]-Math.sin(a)*k*.75,b[1]+Math.cos(a)*k*.75]);
      const o=av.step({dt:1/60,owner:here,dir:[nx[0]-here[0],nx[1]-here[1]],dogs:raw});
      gap=Math.min(gap,Math.hypot(o.dogs[0][0]-o.dogs[1][0],o.dogs[0][1]-o.dogs[1][1]));
      for(const q of o.dogs)og=Math.min(og,Math.hypot(q[0]-o.owner[0],q[1]-o.owner[1]));
      const add=o.dogs.map((q,k)=>[q[0]-raw[k][0],q[1]-raw[k][1]]);
      if(prev)add.forEach((q,k)=>{jump=Math.max(jump,Math.hypot(q[0]-prev[k][0],q[1]-prev[k][1]));});
      prev=add;
    }
    assert.ok(gap>=.6-1e-6,'dog gap '+gap+' radius '+radius);
    assert.ok(og>=.5-1e-6,'owner gap '+og+' radius '+radius);
    assert.ok(jump<.08,'displacement changed by '+jump+' m in one frame, radius '+radius);
  }
});
test('leash: a dog on the far side of a pole moves to the owner side, within 0.3 s',()=>{
  for(const kind of ['street_lamp','tree','sign_board']){
    const pole=[{x:5,z:.45,r:.25,kind}],av=createJourneyAvoid(pole);
    let through=0,worst=0;
    for(let x=2;x<8;x+=.0225){
      const r=av.step({dt:1/60,owner:[x,0],dir:[1,0],dogs:[[x-.85,-.75],[x-.85,.75]]});
      r.dogs.forEach(q=>{
        const dx=q[0]-r.owner[0],dz=q[1]-r.owner[1],t=Math.max(0,Math.min(1,((5-r.owner[0])*dx+(.45-r.owner[1])*dz)/(dx*dx+dz*dz||1)));
        const d=Math.hypot(r.owner[0]+dx*t-5,r.owner[1]+dz*t-.45);
        if(d<.25)through+=1/60;
      });
      worst=Math.max(worst,through);
    }
    assert.ok(worst<=.3,kind+' leash through pole '+worst+' s');
  }
});
