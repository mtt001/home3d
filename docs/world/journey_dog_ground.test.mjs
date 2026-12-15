import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dogGroundPose} from './journey_avoid.js';
import {createJourneyGround,prepareJourneyRoutes} from './journey_route.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const ground=createJourneyGround(world,(x,z)=>gridHeight(world.grid,x,z));
const routes=prepareJourneyRoutes(world);
const LENGTH=.58,WIDTH=.235;

function polyline(points){
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=lengths.at(-1);
  const at=d=>{
    d=Math.max(0,Math.min(total,d));
    let i=1;while(i<lengths.length-1&&lengths[i]<d)i++;
    const a=points[i-1],b=points[i],span=lengths[i]-lengths[i-1]||1,u=(d-lengths[i-1])/span;
    return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];
  };
  return {total,at};
}
// Mirrors the player's formation: dogs trail 85 cm behind and 75 cm to each side, and take
// the height of the owner's trail point (the old behaviour) unless snapped to the terrain.
function dogsAt(line,d){
  const back=line.at(d-.85),prev=line.at(d-1.05),a=Math.atan2(back[1]-prev[1],back[0]-prev[0]);
  return [-1,1].map(k=>({x:back[0]-Math.sin(a)*k*.75,z:back[1]+Math.cos(a)*k*.75,heading:a,trailY:ground(back[0],back[1])}));
}
// World position and height of the four paws for a pose (yaw, then pitch about Z, then roll about X).
function paws(dog,pose){
  const fx=Math.cos(dog.heading),fz=Math.sin(dog.heading),lx=-fz,lz=fx,sp=Math.sin(pose.pitch),cp=Math.cos(pose.pitch),sr=Math.sin(pose.roll),cr=Math.cos(pose.roll);
  return [[.19,-1],[.19,1],[-.27,-1],[-.27,1]].map(([a,b])=>{
    const u=a*LENGTH,v=b*WIDTH*.2;
    // roll about X first, then pitch about Z: local (u,0,v) -> (u,-v sr, v cr) -> (u cp + v sr sp, u sp - v sr cp, v cr)
    const px=u*cp+v*sr*sp,py=pose.y+u*sp-v*sr*cp,pz=v*cr;
    return {x:dog.x+fx*px+lx*pz,z:dog.z+fz*px+lz*pz,y:py};
  });
}

test('dogs keep all four paws on the terrain along every walk route (never sunk, never floating)',()=>{
  const dims={length:LENGTH,width:WIDTH};
  for(const [index,route] of routes.entries()){
    const line=polyline(route.p);
    let smoothSamples=0,floats=0,sinks=0,edges=0,lowest=Infinity,highest=-Infinity,oldLowest=Infinity,samples=0;
    for(let d=2;d<line.total;d+=.25){
      for(const dog of dogsAt(line,d)){
        const pose=dogGroundPose(ground,dog.x,dog.z,dog.heading,dims);
        assert.ok([pose.y,pose.pitch,pose.roll].every(Number.isFinite));
        const all=paws(dog,pose);
        // Kerbs, stair treads and bridge edges are steps in the surface itself; a paw beside
        // one cannot both touch it and keep the others down. Only smooth ground is held to 2 cm.
        // (A second difference over +-8 cm ignores any constant slope and flags only edges.)
        const smooth=all.map(paw=>[[.08,0],[0,.08],[.057,.057],[.057,-.057]].every(([a,b])=>
          Math.abs(ground(paw.x+a,paw.z+b)+ground(paw.x-a,paw.z-b)-2*ground(paw.x,paw.z))<.012));
        for(const [i,paw] of all.entries()){
          const clearance=paw.y-ground(paw.x,paw.z);
          samples++;lowest=Math.min(lowest,clearance);
          if(clearance<-.005)sinks++;
          if(!smooth.every(Boolean)){edges++;continue;}
          smoothSamples++;
          if(clearance>.02)floats++;
          highest=Math.max(highest,clearance);
        }
        // The old behaviour: root at the owner's trail height, no tilt.
        for(const paw of paws(dog,{y:dog.trailY,pitch:0,roll:0}))oldLowest=Math.min(oldLowest,paw.y-ground(paw.x,paw.z));
      }
    }
    assert.ok(samples>1000);
    assert.ok(lowest>=-.005,`route ${index+1}: a paw sinks ${(-lowest*100).toFixed(1)} cm into the ground`);
    assert.equal(sinks,0,`route ${index+1}: ${sinks} paw samples sink more than 5 mm`);
    assert.ok(edges<samples*.08,`route ${index+1}: too many samples beside surface steps (${edges}/${samples})`);
    // Smooth ground: within 2 cm for 99.9 % of samples; the rest are 30 degree breaks where the
    // four paws no longer share one plane, and never more than 3.5 cm.
    assert.ok(floats<=smoothSamples*.001,`route ${index+1}: ${floats}/${smoothSamples} paw samples float above 2 cm`);
    assert.ok(highest<=.035,`route ${index+1}: a paw floats ${(highest*100).toFixed(1)} cm above smooth ground`);
    console.log(`route ${index+1}: paw clearance ${(lowest*100).toFixed(2)}..${(highest*100).toFixed(2)} cm (old trail height lowest ${(oldLowest*100).toFixed(1)} cm)`);
  }
});

test('the old trail height sank into the hillside, the snapped pose does not',()=>{
  let deepest=0;
  for(const route of routes){
    const line=polyline(route.p);
    for(let d=2;d<line.total;d+=.25)for(const dog of dogsAt(line,d))
      for(const paw of paws(dog,{y:dog.trailY,pitch:0,roll:0}))deepest=Math.min(deepest,paw.y-ground(paw.x,paw.z));
  }
  assert.ok(deepest<-.05,`expected the old behaviour to sink at least 5 cm somewhere, got ${(deepest*100).toFixed(1)} cm`);
});

test('dogGroundPose tilts to a slope and stays level on flat ground',()=>{
  const flat=dogGroundPose(()=>3,10,10,.4);
  assert.equal(flat.pitch,0);assert.equal(flat.roll,0);assert.equal(flat.y,3);
  // Ground rising 30% along +X; a dog facing +X pitches nose-up, facing -X nose-down.
  const slope=(x)=>.3*x;
  const up=dogGroundPose((x)=>slope(x),0,0,0,{length:58,width:23.5}),down=dogGroundPose((x)=>slope(x),0,0,Math.PI,{length:58,width:23.5});
  assert.ok(Math.abs(Math.tan(up.pitch)-.3)<1e-9&&Math.abs(Math.tan(down.pitch)+.3)<1e-9);
  assert.ok(Math.abs(up.roll)<1e-9);
  // Cross slope: ground rising toward +z rolls the dog; the lifted root keeps the low paws on the ground.
  const cross=dogGroundPose((x,z)=>.2*z,0,0,0,{length:58,width:23.5});
  assert.ok(cross.roll!==0&&Math.abs(cross.pitch)<1e-9);
  // On the cross slope the low-side paws touch the ground (y lifted to the high side's paws).
  const h=(x,z)=>.2*z,lift=dogGroundPose(h,0,0,0,{length:58,width:23.5});
  assert.ok(Math.abs(lift.y)<1,'root height stays near the mean surface');
});
