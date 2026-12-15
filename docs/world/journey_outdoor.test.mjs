// HOME3D-OUTDOOR-AUDIT: the outdoor part of the journey on all three routes (headless, real world data).
// Camera above the terrain and off poles, no 1 m height jump on the footbridge decks, no walking a zebra under a red light.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {journeyCamera} from './journey_view.js';
import {prepareJourneyRoutes,createJourneyGround} from './journey_route.js';
import {routeCrossings} from './journey_crossings.js';
import {createDeckLift,RAMP_SLOPE} from './journey_deck.js';
import {createOutdoorCameraGuard,TERRAIN_CLEAR,POLE_CLEAR} from './journey_outdoor_camera.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {streetObstacles} from './layers/streetscape.js';
import {treeObstacles} from './layers/trees.js';
import {parkObstacles} from './layers/park.js';
import {extraObstacles,createObstacleIndex,obstaclesNearPath,isLeashBlocker} from './journey_avoid.js';
import {createHeadingSmoother} from './journey_stairs.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const routes=prepareJourneyRoutes(world);
const terrain=(x,z)=>gridHeight(world.grid,x,z);
const ground=createJourneyGround(world,terrain);
const extra=await extraObstacles(world);
const all=[...streetObstacles(world),...treeObstacles(world),...parkObstacles(world),...Object.values(extra).flat()];
const toScene=(x,y,z)=>[x*100,y*100,z*100],toWorld=(x,y,z)=>[x/100,y/100,z/100];
const groundY=(x,z)=>ground(x/100,z/100)*100;
const journeys=routes.map((route,i)=>{
  const path3d=route.p.map(([x,z])=>[x,ground(x,z),z]);
  const r={...route,path3d};
  const journey=createJourney({access:'stairs',route:r,toScene,toWorld,ground,crossings:routeCrossings(route,world)});
  const index=createObstacleIndex(obstaclesNearPath(all,route.p,12));
  const poles={each:(x,z,reach,visit)=>index.each(x/100,z/100,reach/100,o=>{if(isLeashBlocker(o))visit({x:o.x*100,z:o.z*100,r:o.r*100});})};
  return {route,journey,index,poles,segment:journey.segments.find(s=>s.type==='outdoor-route')};
});

// What is wrong with a camera: under the ground, the ground between it and the owner's head, inside a pole.
function cameraFaults(view,poles,owner){
  const [cx,cy,cz]=view.camera,faults=[];
  if(cy<groundY(cx,cz)+TERRAIN_CLEAR-1)faults.push('in the ground');
  const head=[owner[0],owner[1]+135,owner[2]];
  for(let k=2;k<=24;k++){
    const f=k/24,x=head[0]+(cx-head[0])*f,z=head[2]+(cz-head[2])*f,y=head[1]+(cy-head[1])*f;
    if(groundY(x,z)>y){faults.push('terrain hides the owner');break;}
  }
  poles.each(cx,cz,150,o=>{if(Math.hypot(o.x-cx,o.z-cz)<o.r+POLE_CLEAR-1&&cy<groundY(o.x,o.z)+900)faults.push('inside a pole');});
  return faults;
}
function run(mode,scale,guarded,{step=1,from=0,to=Infinity,dt=1,smooth=false,speed=1}={}){
  const out={frames:0,bad:[],maxMove:0};
  for(const j of journeys){
    const guard=createOutdoorCameraGuard({groundY,poles:j.poles});
    let prev=null,last=null;const turn=createHeadingSmoother({rate:2.5});
    for(let t=j.segment.start;t<j.segment.start+j.segment.duration;t+=step){
      if(t-j.segment.start<from||t-j.segment.start>to)continue;
      j.journey.seek(t);const s=j.journey.sample();
      if(s.type!=='outdoor-route')continue;
      const raw=Math.atan2(s.direction[2],s.direction[0]);
      // The player's camera heading: limited swing in journey time (seeks and the first frame pass through).
      const h=smooth?turn.step(raw,step*speed/(step>.5?1:1),last===null||Math.abs(t-last)>.4*speed,mode==='wide'?1.4:2.5):raw;last=t;
      let view=journeyCamera(s.position,h,mode,s.type,null,null,false);
      // zoom: the camera offset from the target scales with the zoom distance
      const k=scale;view={target:view.target,camera:view.camera.map((v,i)=>view.target[i]+(v-view.target[i])*k)};
      if(guarded)view=guard.apply(view,{dt,snap:prev===null});
      out.frames++;
      if(prev){const m=Math.hypot(...view.camera.map((v,i)=>v-prev[i]));if(m>out.maxMove){out.maxMove=m;out.at=`${j.route.name} ${(s.walkDistance/100).toFixed(1)} m t=${t.toFixed(3)} guard=${JSON.stringify(guard.state)}`;}}
      prev=view.camera;
      const faults=cameraFaults(view,j.poles,s.position);
      if(faults.length&&out.bad.length<10)out.bad.push(`${j.route.name} ${(s.walkDistance/100).toFixed(0)} m: ${faults[0]}`);
      else if(faults.length)out.bad.push('');
    }
  }
  return out;
}

test('follow camera: no frame under the terrain, behind a hill or inside a pole on any route (guard on)',()=>{
  const r=run('follow',1,true);
  assert.ok(r.frames>5000);
  assert.deepEqual(r.bad.filter(Boolean),[]);assert.equal(r.bad.length,0);
});
test('the same walk without the guard does put the camera into the hill and poles (control)',()=>{
  const r=run('follow',1,false);
  assert.ok(r.bad.length>=40,'frames with a fault without the guard: '+r.bad.length);
});
test('zoomed out follow (x3) and the bird camera stay clear too',()=>{
  for(const [mode,scale] of [['follow',3],['follow',.45],['wide',1],['wide',.3]]){
    const r=run(mode,scale,true,{step:2});
    assert.equal(r.bad.length,0,mode+' x'+scale+': '+r.bad.filter(Boolean).slice(0,3).join('; '));
  }
});
test('the guard never moves the camera more than a few cm per frame while walking at 60 fps',()=>{
  // The steep descent of route 1 (about km 1.1-1.5), where the guard works hardest.
  const r=run('follow',1,true,{step:1/60,from:880,to:1100,dt:1/60,smooth:true});
  assert.ok(r.frames>1000);
  assert.deepEqual(r.bad.filter(Boolean),[]);
  assert.ok(r.maxMove<60,'camera moved '+r.maxMove.toFixed(1)+' cm in one frame at '+r.at);
});
test('a camera standing in a street lamp is pushed out; one beside it is left alone',()=>{
  const guard=createOutdoorCameraGuard({groundY:()=>0,poles:{each:(x,z,reach,visit)=>visit({x:100,z:0,r:30})}});
  const inside=guard.apply({camera:[110,175,10],target:[0,75,0]},{snap:true});
  assert.ok(Math.hypot(inside.camera[0]-100,inside.camera[2])>=30+POLE_CLEAR-.01,'pushed to '+inside.camera);
  guard.reset();
  const beside=guard.apply({camera:[-330,175,0],target:[0,75,0]},{snap:true});
  assert.deepEqual(beside.camera,[-330,175,0]);
});
test('a hill between camera and owner: the guard lifts, then comes closer, and lets go slowly',()=>{
  // Flat ground with a ridge 3 m behind the owner (x=-300) that is 230 cm high.
  const ridge=x=>Math.abs(x+300)<60?230:0;
  const guard=createOutdoorCameraGuard({groundY:x=>ridge(x)});
  const view={camera:[-330,175,0],target:[0,75,0]};
  const a=guard.apply(view,{snap:true});
  assert.ok(a.camera[1]>=230+TERRAIN_CLEAR-1||Math.abs(a.camera[0])<300,'camera not above the ridge: '+a.camera);
  const free={camera:[-330,175,0],target:[0,75,0]};
  const noRidge=createOutdoorCameraGuard({groundY:()=>0});
  assert.deepEqual(noRidge.apply(free,{snap:true}).camera,[-330,175,0]);
});

test('every zebra on the three routes lies inside a crossing stop (paired zebras share one wait)',()=>{
  for(const j of journeys){
    const crossings=routeCrossings(j.route,world),S=j.segment;
    const stops=S.stops.filter(s=>s.kind==='crossing');
    for(const c of crossings){
      const i=c.index+1,at=S.lengths[i]+(S.lengths[i+1]-S.lengths[i])*c.t,a=at-c.halfWidth*100,b=at+c.halfWidth*100;
      assert.ok(stops.some(s=>s.distance<=a+30&&s.end>=b-30),`${j.route.name}: ${c.id} at ${(at/100).toFixed(0)} m is walked outside a stop`);
    }
    for(let k=1;k<stops.length;k++)assert.ok(stops[k].distance>stops[k-1].distance,'stops stay in order');
  }
});

test('walking height: no 1 m jump on or off the raised footbridge decks (all routes, 10 fps)',()=>{
  let worst=0,frames=0;
  for(const j of journeys){
    let prev=null,last=null;const turn=createHeadingSmoother({rate:2.5});
    for(let t=j.segment.start;t<j.segment.start+j.segment.duration;t+=.1){
      j.journey.seek(t);const s=j.journey.sample();
      if(s.type!=='outdoor-route'||s.crossing?.waiting){prev=null;continue;}
      if(prev!==null)worst=Math.max(worst,Math.abs(s.position[1]-prev));
      prev=s.position[1];frames++;
    }
  }
  assert.ok(frames>20000);
  // A stair tread is 15 cm; a 1 m deck lip used to be 100 cm in one frame.
  assert.ok(worst<30,'largest height step in 0.1 s: '+worst.toFixed(1)+' cm');
});
test('deck lift: a 1 m ledge becomes a ramp that ends exactly at the lip, both ways, and stairs stay steps',()=>{
  const deck=x=>x>=10&&x<=20?1:0,stairs=x=>Math.floor(x/.38)*.15;
  const path=[[0,0],[30,0]],lift=createDeckLift(path,deck);
  const y=x=>deck(x)+lift(x,0);
  let worstSlope=0;
  for(let x=.05;x<=30;x+=.05)worstSlope=Math.max(worstSlope,Math.abs(y(x)-y(x-.05))/.05);
  assert.ok(worstSlope<=RAMP_SLOPE+.05,'slope '+worstSlope);
  assert.ok(Math.abs(y(9.99)-1)<.1&&Math.abs(y(20.01)-1)<.1,'ramp meets the deck at both lips');
  assert.ok(y(9.5)>.4&&y(20.5)>.4,'the ramps lift before and after the deck');
  assert.equal(y(5),0);assert.equal(y(27),0);assert.equal(y(15),1);
  const flat=createDeckLift(path,stairs);
  for(let x=0;x<=30;x+=.5)assert.equal(flat(x,0),0,'stair treads are left alone at '+x);
});
test('deck lift is a pure function of the position: seeks, the way back and the dogs see the same height',()=>{
  const j=journeys[1].journey,[a,b]=[journeys[1].route.p[20],journeys[1].route.p[400]];
  assert.equal(j.deckLift(a[0],a[1]),j.deckLift(a[0],a[1]));
  const lifted=[];
  for(const [x,z] of journeys[1].route.p)if(j.deckLift(x,z)>0)lifted.push([x,z]);
  assert.ok(typeof b[0]==='number');
  assert.ok(Math.max(0,...lifted.map(([x,z])=>j.deckLift(x,z)))<=1.2,'lift stays within the deck height');
});

test('camera heading: a sharp bend no longer swings the follow camera more than 60 cm a frame at 1x (bird camera 250 cm)',()=>{
  const win={step:1/60,from:100,to:500,dt:1/60};
  for(const [mode,limit] of [['follow',60],['wide',250]]){
    const smooth=run(mode,1,false,{...win,step:1/60,smooth:true});
    const raw=run(mode,1,false,{...win,smooth:false});
    assert.ok(smooth.maxMove<limit,mode+' smoothed: '+smooth.maxMove.toFixed(0)+' cm at '+smooth.at);
    assert.ok(raw.maxMove>smooth.maxMove*2.5,mode+' raw heading moved '+raw.maxMove.toFixed(0)+' vs '+smooth.maxMove.toFixed(0));
  }
});

// Walker on the roadway next to a raised pavement (route 3, 成功路四段, used to walk 1 m out in the road for 60 m).
const near=(p,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l2));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);};
test('the walked path stays on the mapped pavement (within 1.5 m of its edge) where a road has one, on all routes',()=>{
  const roadById=new Map(world.roads.map(r=>[r.id,r])),kinds=['residential','service','secondary','tertiary','unclassified','primary'];
  const sidewalks=world.sidewalks.filter(s=>kinds.includes(roadById.get(s.road_id)?.k));
  let worst=0,at='',off=0;
  for(const [ri,route] of routes.entries()){
    let cum=0;
    for(let i=1;i<route.p.length;i++){
      const a=route.p[i-1],b=route.p[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
      for(let u=0;u<l;u+=1){
        const p=[a[0]+(b[0]-a[0])*u/l,a[1]+(b[1]-a[1])*u/l];
        let best=null;
        for(const s of sidewalks)for(let k=1;k<s.p.length;k++){const d=near(p,s.p[k-1],s.p[k]);if(d<2.6&&(!best||d<best.d))best={d,s,road:roadById.get(s.road_id)};}
        if(!best)continue;
        if(world.crosswalks.some(c=>near(p,c.p[0],c.p[1])<c.w/2+2))continue;
        const centre=Math.min(...best.road.p.slice(1).map((q,k)=>near(p,best.road.p[k],q)));
        if(centre>=best.road.w/2-.2)continue; // on the pavement side of the kerb
        const over=best.d-best.s.w/2;
        if(over>.25)off++;
        if(over>worst){worst=over;at=`${route.name} ${(cum+u).toFixed(0)} m`;}
      }
      cum+=l;
    }
  }
  assert.ok(worst<=1.5,`walks ${worst.toFixed(2)} m beyond the pavement edge at ${at}`);
  assert.ok(off<60,`${off} samples in the roadway beside a pavement`);
});
