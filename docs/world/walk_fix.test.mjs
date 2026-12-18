import test from 'node:test';
import assert from 'node:assert/strict';
import * as camera from './journey_outdoor_camera.js';
import * as routes from './journey_route.js';
import * as pavement from './layers/pavement.js';

test('gate approach follows the same sidewalk both ways and clears the sign',()=>{
  const loop=[[-10.5,22,-27.1],[-38,24,-29],[-10.5,22,-27.1]];
  const r=routes.withSidewalkPath?.({},0,{sidewalkPath:()=>loop});
  assert.equal(loop.length,3);
  assert.deepEqual(r.p.slice(0,4),r.p.slice(-4).reverse());
  assert.equal(r.p.length,r.path3d.length);
  for(let i=1;i<=4;i++){
    const [x,z]=r.p[i-1],[X,Z]=r.p[i];
    for(let step=0;step<=20;step++){
      const a=x+(X-x)*step/20,b=z+(Z-z)*step/20;
      if(b>=-19)assert.ok(a>-7.5&&a<-6.3);
      assert.ok(Math.hypot(a+6.9,b+21.1)>.5);
    }
  }
});

test('a projecting grille pulls the lens in and a parked row gives lateral clearance',()=>{
  const view={camera:[0,230,800],target:[0,90,0]};
  const guard=camera.createOutdoorCameraGuard?.({groundY:()=>0,nearFacade:(x,z)=>z>670});
  const a=guard.apply(view,{snap:true});
  assert.ok(a.camera[2]<=670);
  const b=camera.createOutdoorCameraGuard?.({groundY:()=>0,clearance:()=>({lift:160,side:150})})
    .apply({camera:[400,220,0],target:view.target});
  assert.ok(b.camera[1]>300&&b.camera[2]>=150);
  assert.deepEqual(b.target,view.target);
  assert.deepEqual(view.camera,[0,230,800]);
});

test('divided boulevard ramps stop at the corner without mutating shared OSM spans',()=>{
  const p=Array.from({length:29},(_,i)=>[i,0]);
  const sidewalks=[{id:'sidewalk:23759366:1',p,spans:[[2,.61111,1],[3,0,1]]},
    {id:'sidewalk:1323084279:1',p,spans:[[26,0,1],[27,0,.18182]]}];
  const tiles=pavement.pavementLayer?.().region({data:{sidewalks,crosswalks:[]}});
  assert.deepEqual(tiles[0].sidewalks.map(s=>s.spans),[[[2,.81,1],[3,0,1]],[[26,0,1]]]);
  assert.equal(sidewalks[0].spans[0][1],.61111);
  assert.equal(sidewalks[1].spans.length,2);
});
