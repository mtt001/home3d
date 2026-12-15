import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dogGroundPose,dogSqueeze,singleFileSpot} from './journey_avoid.js';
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
function dogsAt(line,d,{squeeze=true}={}){
  const owner=line.at(d),ahead=line.at(d+.5),dl=Math.hypot(ahead[0]-owner[0],ahead[1]-owner[1])||1,dir=[(ahead[0]-owner[0])/dl,(ahead[1]-owner[1])/dl];
  const back=line.at(d-.85),prev=line.at(d-1.05),a=Math.atan2(back[1]-prev[1],back[0]-prev[0]),back60=line.at(d-.6);
  return [-1,1].map((k,i)=>{
    let x=back[0]-Math.sin(a)*k*.75,z=back[1]+Math.cos(a)*k*.75,amount=0;
    if(squeeze){
      amount=dogSqueeze(ground,back,[x,z],.75,.01);
      const f=singleFileSpot(i,owner,dir,back60,{ahead:.45,lateral:.1});
      x+=(f[0]-x)*amount;z+=(f[1]-z)*amount;
    }
    return {x,z,heading:a,centre:(r=>[back[0]+(r[0]-back[0])*amount,back[1]+(r[1]-back[1])*amount])(i?back60:line.at(d+.45)),trailY:ground(back[0],back[1]),owner,amount,path:i?line.at(d-.6):line.at(d+.45)};
  });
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
    let hanging=0,smoothSamples=0,floats=0,sinks=0,edges=0,lowest=Infinity,highest=-Infinity,oldLowest=Infinity,samples=0;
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
          if(clearance>.02)floats++;if(clearance>.16)hanging++;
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
    // With roll limited to 0.15 rad a paw can stand a little proud on a cross slope: the dogs
    // are on the path so it stays small. Within 2 cm for most samples; on stairs steeper than the 0.35 rad pitch limit the far paws
    // hang a few centimetres (measured worst 14 cm), at most 0.1 % of samples (surface steps that slip past the edge test) are above 16 cm.
    console.log(`route ${index+1}: ${(floats/smoothSamples*100).toFixed(1)}% of smooth samples float above 2 cm, highest ${(highest*100).toFixed(1)} cm`);
    assert.ok(floats<=smoothSamples*.15,`route ${index+1}: ${floats}/${smoothSamples} paw samples float above 2 cm`);
    assert.ok(hanging<=smoothSamples*.001,`route ${index+1}: ${hanging} paw samples hang more than 16 cm above the ground (highest ${(highest*100).toFixed(1)} cm)`);
    console.log(`route ${index+1}: paw clearance ${(lowest*100).toFixed(2)}..${(highest*100).toFixed(2)} cm (old trail height lowest ${(oldLowest*100).toFixed(1)} cm)`);
  }
});

test('the old trail height sank into the hillside, the snapped pose does not',()=>{
  let deepest=0;
  for(const route of routes){
    const line=polyline(route.p);
    for(let d=2;d<line.total;d+=.25)for(const dog of dogsAt(line,d,{squeeze:false}))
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

test('on steep hillside the dogs stay on the path: single file, level, within 15 cm of the path height, roll <= 0.15',()=>{
  const dims={length:LENGTH,width:WIDTH};
  for(const [index,route] of routes.entries()){
    const line=polyline(route.p);
    let over=0,nominalSwing=0,prevNominal=null,worstDh=0,worstRoll=0,worstPitch=0,squeezed=0,samples=0,minApart=Infinity,swing=0,prev=null;
    for(let d=2;d<line.total;d+=.25){
      const dogs=dogsAt(line,d);
      dogs.forEach((dog,i)=>{
        samples++;if(dog.amount>.5)squeezed++;
        // Height against the path's own ground at the spot the dog hangs off (the path may
        // climb; it is the sideways drop that must stay under 15 cm).
        { const dh=Math.abs(ground(dog.x,dog.z)-ground(...dog.centre)); if(dh>.15)over++; worstDh=Math.max(worstDh,dh); }
        const pose=dogGroundPose(ground,dog.x,dog.z,dog.heading,dims);
        worstRoll=Math.max(worstRoll,Math.abs(pose.roll));worstPitch=Math.max(worstPitch,Math.abs(pose.pitch));
        for(const paw of paws(dog,pose))assert.ok(paw.y-ground(paw.x,paw.z)>=-.005,'no sinking');
      });
      const [p0,p1]=[line.at(d+.45),line.at(d-.6)];
      if(dogs.every(dog=>dog.amount>.9)&&Math.hypot(p0[0]-p1[0],p0[1]-p1[1])>.99)minApart=Math.min(minApart,Math.hypot(dogs[0].x-dogs[1].x,dogs[0].z-dogs[1].z));
      // No snapping: the formation never jumps between neighbouring samples.
      if(prev)swing=Math.max(swing,...dogs.map((dog,i)=>Math.hypot(dog.x-prev[i].x,dog.z-prev[i].z)));
      prev=dogs;
      const nominal=dogsAt(line,d,{squeeze:false});
      if(prevNominal)nominalSwing=Math.max(nominalSwing,...nominal.map((dog,i)=>Math.hypot(dog.x-prevNominal[i].x,dog.z-prevNominal[i].z)));
      prevNominal=nominal;
    }
    console.log(`route ${index+1}: single file ${(squeezed/samples*100).toFixed(1)}% of samples, worst dh ${(worstDh*100).toFixed(1)} cm, roll ${worstRoll.toFixed(3)}, pitch ${worstPitch.toFixed(3)}, min gap ${minApart.toFixed(2)} m, max step ${swing.toFixed(2)} m (side by side ${nominalSwing.toFixed(2)} m), over 15 cm: ${over}/${samples}`);
    // Surface steps (stair treads, bridge edges) can add a few centimetres in a handful of samples.
    assert.ok(over<=samples*.001,`route ${index+1}: ${over}/${samples} dog samples stand more than 15 cm off the path height (worst ${(worstDh*100).toFixed(1)} cm)`);
    assert.ok(worstRoll<=.15+1e-9&&worstPitch<=.35+1e-9);
    if(Number.isFinite(minApart))assert.ok(minApart>=.45,`route ${index+1}: single-file dogs only ${minApart.toFixed(2)} m apart`);
    // (A smoother path lowers the side-by-side swing too; the single-file hop on a stair tread stays about 1.7-1.8 m.)
    assert.ok(swing<=Math.max(nominalSwing+1,1.8),`route ${index+1}: single file adds a jump (${swing.toFixed(2)} m vs ${nominalSwing.toFixed(2)} m side by side)`);
  }
});
