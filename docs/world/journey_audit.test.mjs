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
import {lobbyDoorTarget,activeColliders,bodyHits,officeGateAmount,OFFICE_GATE_SHUT,pergolaPosts,liftDoorLeaves,shutLiftFloors,pointInside} from './journey_colliders.js';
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
  let lobbyOpen=false,prevParty=[];
  const dogBlockers=s=>activeColliders(journeyLiftState(j.segments,s),officeGateAmount(Math.hypot(s.position[0]-gate[0],s.position[2]-gate[2])),lobbyOpen);
  const indoor=createIndoorDogs({plan:createCoreNav(resolveCore(model.buildingCore)).plan,blockers:blockers?dogBlockers:null});
  const counts={owner:0,dogs:0,frames:0,detail:new Map(),maxGateGap:0};
  for(let t=0;t<=j.total;t+=DT){
    j.seek(t);const s=j.sample();if(s.type==='outdoor-route')break;
    lobbyOpen=lobbyDoorTarget([s.position,...prevParty],null,lobbyOpen);
    const out=indoor.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
    const dogs=out.map(d=>d.position.slice());
    entryParty(j.segments,s,homes).forEach((d,i)=>{if(d.free)dogs[i]=d.position.slice();});
    const gd=Math.min(...[s.position,...dogs].map(p=>Math.hypot(p[0]-gate[0],p[2]-gate[2])));
    const amount=officeGateAmount(gd);
    // The leaves are fully open before any body is within 700 cm, so none swings across a body.
    if(gd<700&&amount<.99)counts.maxGateGap++;
    prevParty=dogs;
    const list=activeColliders(journeyLiftState(j.segments,s),amount,lobbyOpen);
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
        setLiftDoors(f.lift,f.lobby);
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

// From the gate to 60 m outside on the real map: neither the owner nor a dog (as the player places them) crosses a railing, wall or
// hedge. The railings are read from the SAME triangles the page draws (laneTileContent, the lanes layer's pure builder), not from
// a parallel model: a vertical face between 35 cm and 1.05 m above the ground (or a post taller than 80 cm) is a barrier edge.
import {prepareJourneyRoutes,createJourneyGround} from './journey_route.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {streetObstacles} from './layers/streetscape.js';
import {treeObstacles} from './layers/trees.js';
import {parkObstacles} from './layers/park.js';
import {extraObstacles,createJourneyAvoid,obstaclesNearPath} from './journey_avoid.js';
import {routeCrossings} from './journey_crossings.js';
import {createTransform,homeFootprint} from './world.js';
import {laneNetwork,laneTileContent,laneObstacles,routeSegments} from './layers/lanes.js';

export function renderedBarriers(world,ground,centers,reach=45){
  const net=laneNetwork(world),segs=routeSegments({data:world});
  const edges=[];
  for(const tile of net.tiles){
    const [x0,z0,x1,z1]=tile.bounds;
    if(!centers.some(([x,z])=>x>x0-reach&&x<x1+reach&&z>z0-reach&&z<z1+reach))continue;
    const {pos}=laneTileContent(net,ground,tile,segs);
    for(let i=0;i<pos.length;i+=9){
      const v=[0,1,2].map(k=>[pos[i+k*3],pos[i+k*3+1],pos[i+k*3+2]]);
      const ys=v.map(p=>p[1]),span=Math.max(...ys)-Math.min(...ys);
      if(span<.04)continue;
      const gy=ground((v[0][0]+v[1][0]+v[2][0])/3,(v[0][2]+v[1][2]+v[2][2])/3),rel=Math.min(...ys)-gy;
      if(!((rel>.3&&rel<1.05)||span>.8))continue;
      // The face's horizontal edge: the two vertices farthest apart in plan.
      let best=null,bd=-1;for(const [p,q] of [[0,1],[1,2],[0,2]]){const d=Math.hypot(v[p][0]-v[q][0],v[p][2]-v[q][2]);if(d>bd){bd=d;best=[[v[p][0],v[p][2]],[v[q][0],v[q][2]]];}}
      if(bd>.005)edges.push(best);
    }
  }
  return edges;
}

test('from the gate to 60 m outside: owner and both dogs cross no rendered railing, wall or hedge',async()=>{
  const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const route=prepareJourneyRoutes(world)[0];
  const ground=createJourneyGround(world,(x,z)=>gridHeight(world.grid,x,z));
  const all=[...streetObstacles(world),...treeObstacles(world),...parkObstacles(world),...Object.values(await extraObstacles(world)).flat()];
  const tr=createTransform(homeFootprint(world),world.grid,-1065);
  const toScene=(x,y,z)=>tr.worldToScene(x,y,z,0,0),toWorld=(x,y,z)=>tr.sceneToWorld(x,y,z,0,0);
  const j=createJourney({access:'lift',route:{...route,path3d:route.p.map(([x,z])=>[x,ground(x,z),z])},toScene,toWorld,ground,crossings:routeCrossings(route,world)});
  const seg=j.segments.find(s=>s.type==='outdoor-route');
  // Start at the front gate (the stop before the gate walk), so the link from the gate to the route is covered too.
  const gateStop=[...j.segments].reverse().find(s=>s.type==='gate'&&s.start<seg.start);
  const avoid=createJourneyAvoid(obstaclesNearPath(all,route.p,10));
  const paths=[[],[],[]];let walked=0,last=null;
  for(let t=gateStop.start;walked<6000&&t<seg.start+200;t+=DT){
    j.seek(t);const s=j.sample();
    const o=toWorld(...s.position),o1=toWorld(s.position[0]+s.direction[0]*50,s.position[1],s.position[2]+s.direction[2]*50);
    const h=Math.atan2(s.direction[2],s.direction[0]),back=toWorld(...j.trail(85));
    const sides=[-1,1].map(k=>[back[0]-Math.sin(h)*.75*k,back[2]+Math.cos(h)*.75*k]);
    let out={owner:[o[0],o[2]],dogs:sides};
    if(s.type==='outdoor-route')out=avoid.step({dt:DT,owner:out.owner,dir:[o1[0]-o[0],o1[2]-o[2]],dogs:sides});
    paths[0].push(out.owner);paths[1].push(out.dogs[0]);paths[2].push(out.dogs[1]);
    if(last&&s.type==='outdoor-route')walked+=Math.hypot(s.position[0]-last[0],s.position[2]-last[2]);last=s.position;
  }
  assert.ok(walked>=5900,'walked '+walked);
  const edges=renderedBarriers(world,ground,paths[0].filter((_,i)=>i%30===0));
  assert.ok(edges.length>200,'the drawn lane geometry near the walk is read ('+edges.length+' edges)');
  const cross=(a,b,c,d)=>{const o=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return o(a,b,c)*o(a,b,d)<0&&o(c,d,a)*o(c,d,b)<0;};
  const segDist=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],L=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/L));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);};
  const crossings=[0,0,0],touching=[0,0,0];
  paths.forEach((P,k)=>{
    for(let q=1;q<P.length;q++)for(const [a,b] of edges)if(cross(P[q-1],P[q],a,b))crossings[k]++;
    for(const p of P)if(edges.some(([a,b])=>segDist(p,a,b)<(k?.1:.15)))touching[k]++;
  });
  assert.deepEqual(crossings,[0,0,0],'owner / dog / dog steps through a drawn railing');
  assert.deepEqual(touching,[0,0,0],'owner / dog / dog frames within 15 / 10 cm of a drawn railing');
});

// The railing in front of the gate has a real opening, in the drawn geometry and in the obstacle list.
test('the kerb railing has an opening where the owner leaves the gate (drawn bars and avoidance props agree)',async()=>{
  const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const tr=createTransform(homeFootprint(world),world.grid,-1065);
  const ground=createJourneyGround(world,(x,z)=>gridHeight(world.grid,x,z));
  const c=tr.sceneToWorld(-287,-1065,-1329,0,0);
  const edges=renderedBarriers(world,ground,[[c[0],c[2]]],10).filter(([a,b])=>Math.hypot((a[0]+b[0])/2-c[0],(a[1]+b[1])/2-c[2])<2.4);
  assert.equal(edges.length,0,'drawn barrier edges within 2.4 m of the crossing: '+edges.length);
  const props=laneObstacles(laneNetwork(world),[[[c[0],c[2]],[c[0]+1,c[2]-1]]],12).filter(o=>/^lane_(rail|wall|hedge)$/.test(o.kind)&&Math.hypot(o.x-c[0],o.z-c[2])<2.4);
  assert.equal(props.length,0);
  // Street View: the 358巷 verges beside the home are paved with no pipe railing or hedge box (HOME3D-SV-COMPARE).
  const wide=renderedBarriers(world,ground,[[c[0],c[2]]],10).filter(([a,b])=>Math.hypot((a[0]+b[0])/2-c[0],(a[1]+b[1])/2-c[2])<9);
  assert.ok(wide.length<=30,'no long railing run beside the gate lane ('+wide.length+')');
});
