// HOME3D-WALK-AUDIT: from leaving the 4F door to 60 m outside, the owner and both dogs never stand inside a wall, a post, a planter,
// a shut lift door, the gate wall or the gate's leaves; the lens is never inside a solid; the route crosses no railing.
// Lift and stairs routes, sampled every frame (an owner step is under 5 cm, so well under the 10 cm sampling the audit calls for).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {createIndoorDogs} from './journey_indoor.js';
import {entryParty} from './journey_entry.js';
import {createCoreNav} from '../world_core_nav.js';
import {resolveCore,CORE_WAYPOINTS} from '../building_core.js';
import {activeColliders,bodyHits,officeGateAmount,OFFICE_GATE_SHUT,pergolaPosts,liftDoorLeaves,shutLiftFloors,pointInside} from './journey_colliders.js';
import {journeyLiftState} from './journey_lift.js';
import {setLiftDoors,solidAt,solidsAround} from './journey_view.js';
import {aspectRun,ASPECTS} from './journey_aspects.test.mjs';

const model=JSON.parse(readFileSync(new URL('../model.json',import.meta.url)));
const homes=['狗-1','狗-2'].map((id,i)=>{const f=model.furniture.find(x=>x.id===id);return [f?.x??770+i*65,0,f?.y??255+i*45];});
const DT=1/30;

// Frames of the building part of the trip: owner, dogs (placed as the player places them) and the colliders then in force.
export function bodyHitCounts(access,{blockers=true}={}){
  const j=createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const gate=CORE_WAYPOINTS.frontGate;
  const dogBlockers=s=>activeColliders(journeyLiftState(j.segments,s),officeGateAmount(Math.hypot(s.position[0]-gate[0],s.position[2]-gate[2])));
  const indoor=createIndoorDogs({plan:createCoreNav(resolveCore(model.buildingCore)).plan,blockers:blockers?dogBlockers:null});
  const counts={owner:0,dogs:0,frames:0,detail:new Map(),maxGateGap:0};
  for(let t=0;t<=j.total;t+=DT){
    j.seek(t);const s=j.sample();if(s.type==='outdoor-route')break;
    const out=indoor.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
    const dogs=out.map(d=>d.position.slice());
    entryParty(j.segments,s,homes).forEach((d,i)=>{if(d.free)dogs[i]=d.position.slice();});
    const gd=Math.min(...[s.position,...dogs].map(p=>Math.hypot(p[0]-gate[0],p[2]-gate[2])));
    const amount=officeGateAmount(gd);
    // The leaves are fully open before any body is within 700 cm, so none swings across a body.
    if(gd<700&&amount<.99)counts.maxGateGap++;
    const list=activeColliders(journeyLiftState(j.segments,s),amount);
    counts.frames++;
    for(const [p,r,h,who] of [[s.position,30,170,'owner'],[dogs[0],25,45,'dog'],[dogs[1],25,45,'dog']]){
      const c=bodyHits(p,r,h,list);
      if(c){counts[who==='owner'?'owner':'dogs']++;const k=`${who} ${c.name} @${s.label}`;counts.detail.set(k,(counts.detail.get(k)||0)+1);}
    }
  }
  return counts;
}

for(const access of ['lift','stairs']){
  test(`${access}: the owner and both dogs never touch a wall, post, planter, shut door, gate wall or gate leaf (4F door to the street)`,()=>{
    const c=bodyHitCounts(access);
    assert.ok(c.frames>1000);
    assert.equal(c.maxGateGap,0,'the gate must be open before anyone is within 7 m');
    assert.equal(c.owner+c.dogs,0,[...c.detail].map(([k,v])=>k+' x'+v).join('; '));
  });
  test(`${access}: the camera is never inside a solid (walls, pergola posts, shut lift doors) in any layout`,()=>{
    for(const aspect of ASPECTS){
      const tr=[];aspectRun(access,aspect,{trace:tr});
      let bad=0;const names=new Map();
      for(const f of tr){
        setLiftDoors(f.lift);
        const hit=solidAt(f.cam,0,solidsAround(f.tgt));
        if(hit){bad++;names.set(hit.name,(names.get(hit.name)||0)+1);}
        // 20 cm clear of every pergola post and shut lift door leaf (one grey column must never fill the screen).
        const close=[...pergolaPosts(),...shutLiftFloors(f.lift).flatMap(liftDoorLeaves)].find(c=>pointInside(f.cam,c,20));
        if(close){bad++;names.set(close.name+' (<20 cm)',(names.get(close.name+' (<20 cm)')||0)+1);}
      }
      assert.equal(bad,0,`aspect ${aspect.toFixed(2)}: camera inside ${[...names].map(([k,v])=>k+' x'+v).join(', ')}`);
    }
  });
}
test('the audit detects what it is for: without the dog blockers the dogs walk through planters and shut doors',()=>{
  const c=bodyHitCounts('lift',{blockers:false});
  assert.ok(c.dogs>20,String(c.dogs));
});
test('the white gate shuts only when nobody is near: open (>= 0.99) within 7 m, shut beyond 12 m',()=>{
  assert.ok(officeGateAmount(699)>=.99&&officeGateAmount(0)===1);
  assert.equal(officeGateAmount(1300),0);
  assert.ok(OFFICE_GATE_SHUT.length===2);
});

// The first 60 m outside the gate on the real map: neither the owner nor a dog (as the player places them) crosses a railing
// (the lane rail props, joined into chains), with the avoidance running as in the player.
import {prepareJourneyRoutes,createJourneyGround} from './journey_route.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {streetObstacles} from './layers/streetscape.js';
import {treeObstacles} from './layers/trees.js';
import {parkObstacles} from './layers/park.js';
import {extraObstacles,createJourneyAvoid,obstaclesNearPath} from './journey_avoid.js';
import {routeCrossings} from './journey_crossings.js';
import {createTransform,homeFootprint} from './world.js';

test('outside the gate: 60 m of the real route cross no railing (owner and both dogs)',async()=>{
  const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const route=prepareJourneyRoutes(world)[0];
  const ground=createJourneyGround(world,(x,z)=>gridHeight(world.grid,x,z));
  const all=[...streetObstacles(world),...treeObstacles(world),...parkObstacles(world),...Object.values(await extraObstacles(world)).flat()];
  const tr=createTransform(homeFootprint(world),world.grid,-1065);
  const toScene=(x,y,z)=>tr.worldToScene(x,y,z,0,0),toWorld=(x,y,z)=>tr.sceneToWorld(x,y,z,0,0);
  const j=createJourney({access:'lift',route:{...route,path3d:route.p.map(([x,z])=>[x,ground(x,z),z])},toScene,toWorld,ground,crossings:routeCrossings(route,world)});
  const seg=j.segments.find(s=>s.type==='outdoor-route');
  const avoid=createJourneyAvoid(obstaclesNearPath(all,route.p,10));
  const rails=all.filter(o=>/^lane_(rail|wall|hedge)$/.test(o.kind)).map(o=>[o.x,o.z,o.kind]);
  const chains=[];
  for(let i=0;i<rails.length;i++)for(let k=i+1;k<rails.length;k++)if(rails[i][2]===rails[k][2]&&Math.hypot(rails[i][0]-rails[k][0],rails[i][1]-rails[k][1])<.8)chains.push([rails[i],rails[k]]);
  const cross=(a,b,c,d)=>{const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0;};
  const paths=[[],[],[]];let walked=0,last=null;
  for(let t=seg.start;walked<6000&&t<seg.start+200;t+=DT){
    j.seek(t);const s=j.sample();
    const o=toWorld(...s.position),o1=toWorld(s.position[0]+s.direction[0]*50,s.position[1],s.position[2]+s.direction[2]*50);
    const h=Math.atan2(s.direction[2],s.direction[0]),back=toWorld(...j.trail(85));
    const sides=[-1,1].map(k=>[back[0]-Math.sin(h)*.75*k,back[2]+Math.cos(h)*.75*k]);
    const out=avoid.step({dt:DT,owner:[o[0],o[2]],dir:[o1[0]-o[0],o1[2]-o[2]],dogs:sides});
    paths[0].push(out.owner);paths[1].push(out.dogs[0]);paths[2].push(out.dogs[1]);
    if(last)walked+=Math.hypot(s.position[0]-last[0],s.position[2]-last[2]);last=s.position;
  }
  assert.ok(walked>=5900,'walked '+walked);
  const near=chains.filter(([a])=>Math.hypot(a[0]-paths[0][0][0],a[1]-paths[0][0][1])<90);
  let crossings=0;
  for(const P of paths)for(let q=1;q<P.length;q++)for(const [a,b] of near)if(cross(P[q-1],P[q],a,b))crossings++;
  const segDist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],L=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/L));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);};
  const touching=[0,0,0];
  paths.forEach((P,k)=>{for(const p of P){if(near.some(([a,b])=>segDist(p,a,b)<(k?.12:.2)))touching[k]++;}});
  assert.deepEqual(touching,[0,0,0],'owner / dog / dog frames within 20 / 12 cm of a railing, wall or hedge chain');
  assert.equal(crossings,0);
});
