// HOME3D-ROUTE-SMOOTH: the walked route is cleaned once at load so the owner moves continuously.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareJourneyRoutes,smoothRoutePath} from './journey_route.js';
import {createJourney} from './journey.js';
import {createJourneyAvoid,obstaclesNearPath,extraObstacles} from './journey_avoid.js';
import {createTransform,homeFootprint} from './world.js';
import {streetObstacles} from './layers/streetscape.js';
import {treeObstacles} from './layers/trees.js';
import {parkObstacles} from './layers/park.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const before=prepareJourneyRoutes(world,{smooth:false});
const after=prepareJourneyRoutes(world);
const len=(p,i)=>Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
const segDist=(p,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l2));
  return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
};
function deviation(path,ref){
  const cell=8,grid=new Map();
  for(let i=1;i<ref.length;i++){
    const a=ref[i-1],b=ref[i];
    for(let u=Math.floor((Math.min(a[0],b[0])-1)/cell);u<=Math.floor((Math.max(a[0],b[0])+1)/cell);u++)
      for(let v=Math.floor((Math.min(a[1],b[1])-1)/cell);v<=Math.floor((Math.max(a[1],b[1])+1)/cell);v++){
        const k=u+','+v;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);
      }
  }
  let worst=0;
  for(const p of path){
    let best=Infinity;
    for(const i of grid.get(Math.floor(p[0]/cell)+','+Math.floor(p[1]/cell))??[])best=Math.min(best,segDist(p,ref[i-1],ref[i]));
    worst=Math.max(worst,best);
  }
  return worst;
}

test('smoothRoutePath drops duplicates and micro back-tracks, then resamples and thins',()=>{
  const raw=[[0,0],[10,0],[10.02,0],[20,0],[20.5,0],[20,0.01],[30,0],[30,10]];
  const out=smoothRoutePath(raw);
  for(let i=1;i<out.length;i++)assert.ok(len(out,i)>=.05,'leg '+len(out,i));
  assert.deepEqual(out[0],[0,0]);assert.deepEqual(out.at(-1),[30,10]);
  assert.ok(out.every(p=>p[0]<=30+1e-9));
  assert.ok(deviation(out,raw)<.3);
});
test('a 180 degree turn-back stays continuous and within 30 cm',()=>{
  const raw=[[0,0],[40,0],[0,.01]];
  const out=smoothRoutePath(raw);
  for(let i=1;i<out.length;i++)assert.ok(len(out,i)>=.05);
  assert.ok(deviation(out,raw)<=.3+1e-9);
});
for(const [id,route] of after.entries())test('route '+(id+1)+': no duplicates, bounded vertex count, within 30 cm, length within 1%',()=>{
  const p=route.p;let min=Infinity;
  for(let i=1;i<p.length;i++)min=Math.min(min,len(p,i));
  assert.ok(min>=.05,'near duplicate '+min);
  assert.ok(p.length<2.5*before[id].p.length+500,'vertex count '+p.length);
  assert.ok(p.every(q=>q.every(Number.isFinite)));
  const dev=deviation(p,before[id].p);
  assert.ok(dev<=.3,'deviation '+dev);
  assert.ok(Math.abs(route.total/before[id].total-1)<.01,'length '+before[id].total+' -> '+route.total);
  assert.deepEqual(p[0],before[id].p[0]);assert.deepEqual(p.at(-1),before[id].p.at(-1));
  console.log('  route',id+1,'vertices',before[id].p.length,'->',p.length,'length',before[id].total.toFixed(1),'->',route.total.toFixed(1),'deviation',dev.toFixed(3));
});

const transform=createTransform(homeFootprint(world),world.grid,0);
const extra=await extraObstacles(world);
const props=[...streetObstacles(world,transform.anchor),...treeObstacles(world),...parkObstacles(world),
  ...extra.park,...extra.landmarks,...extra.lanes,...extra.vegetation];
const STEP=1.35/60;

// Fraction of the path (by length) that lies inside an obstacle footprint.
function densify(path,step=.25){
  const out=[path[0]];
  for(let i=1;i<path.length;i++){const l=len(path,i),n=Math.max(1,Math.ceil(l/step));
    for(let k=1;k<=n;k++)out.push([path[i-1][0]+(path[i][0]-path[i-1][0])*k/n,path[i-1][1]+(path[i][1]-path[i-1][1])*k/n]);}
  return out;
}
function insideLength(raw){
  const path=densify(raw);
  const near=obstaclesNearPath(props,path,6),cell=4,grid=new Map();
  for(const o of near){const k=Math.floor(o.x/cell)+','+Math.floor(o.z/cell);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(o);}
  let n=0,total=0,vertices=0;
  for(let q=0;q<path.length;q++){
    const p=path[q],i=Math.floor(p[0]/cell),j=Math.floor(p[1]/cell);let hit=false;
    for(let a=-1;a<=1&&!hit;a++)for(let b=-1;b<=1&&!hit;b++)
      for(const o of grid.get((i+a)+','+(j+b))??[])if(Math.hypot(o.x-p[0],o.z-p[1])<o.r){hit=true;break;}
    const l=q?len(path,q):0;total+=l;if(hit){n+=l;vertices++;}
  }
  return {metres:n,vertices};
}
for(const [id,route] of after.entries())test('route '+(id+1)+': smoothing does not put more of the path inside obstacle footprints',()=>{
  const was=insideLength(before[id].p),now=insideLength(route.p);
  console.log('  route',id+1,'path inside footprints',was.metres.toFixed(1),'m ->',now.metres.toFixed(1),'m');
  assert.ok(now.metres<=was.metres+2,'inside footprints '+was.metres+' -> '+now.metres);
});

// Mirrors the player: the journey places the owner by arc length at 60 fps and 1x speed.
for(const [id,route] of after.entries())test('route '+(id+1)+': the owner moves at the walking speed on every frame',()=>{
  const j=createJourney({route,toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>1});
  const out=j.segments.find(s=>s.type==='outdoor-route');
  const expect=out.length/out.moveDuration/60;
  let prev=null,worst=0;
  for(let k=0;;k++){
    const t=out.start+k/60;if(t>=out.start+out.moveDuration)break;
    j.seek(t);const s=j.sample().position;
    if(prev)worst=Math.max(worst,Math.hypot(s[0]-prev[0],s[2]-prev[2])/100);
    prev=s;
  }
  assert.ok(worst<=2.5*expect,'step '+worst+' vs '+expect);
});

// With the real obstacles the avoidance sidesteps; the cleaned route must not make it jump more.
function avoidSteps(path){
  const lengths=[0];for(let i=1;i<path.length;i++)lengths.push(lengths.at(-1)+len(path,i));
  const total=lengths.at(-1),avoid=createJourneyAvoid(obstaclesNearPath(props,path,10));
  let i=1,prev=null,jumps=0,hard=0,worst=0;
  for(let d=0;d<total;d+=STEP){
    while(i<lengths.length-1&&lengths[i]<d)i++;
    const a=path[i-1],b=path[i],span=lengths[i]-lengths[i-1]||1,u=(d-lengths[i-1])/span;
    const p=[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
    const r=avoid.step({dt:1/60,owner:p,dir:[(b[0]-a[0])/span,(b[1]-a[1])/span],dogs:[p,p]});
    if(prev){const s=Math.hypot(r.owner[0]-prev[0],r.owner[1]-prev[1]);worst=Math.max(worst,s);if(s>2.5*STEP)jumps++;if(s>.5)hard++;}
    prev=r.owner;
  }
  return {jumps,hard,worst};
}
for(const [id,route] of after.entries())test('route '+(id+1)+': owner steps with avoidance are no worse than before',()=>{
  const was=avoidSteps(before[id].p),now=avoidSteps(route.p);
  console.log('  route',id+1,'frames over 2.5x:',was.jumps,'->',now.jumps,'steps over 50 cm',was.hard,'->',now.hard,'max step',was.worst.toFixed(2),'->',now.worst.toFixed(2),'m');
  assert.ok(now.jumps<=was.jumps,'jump frames '+was.jumps+' -> '+now.jumps);
  assert.ok(now.hard<=was.hard,'steps over 50 cm '+was.hard+' -> '+now.hard);
});
