import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWalkSpace,placeWalkDog,repairWalkPath} from '../docs/walk3d/dog_walk.js';
import {createOutdoorRoute} from '../docs/walk3d/outdoor.js';
import {matchLeashHands,worldDogTip} from '../docs/avatar_leashes.js';

const world=JSON.parse(await readFile(new URL('../docs/walk3d/world.json',import.meta.url)));
function sampler(points){
  const ds=[0];
  for(let i=1;i<points.length;i++)ds.push(ds.at(-1)+Math.hypot(
    points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=ds.at(-1);
  function sample(d){
    d=Math.max(0,Math.min(total,d));
    let lo=1,hi=ds.length-1;
    while(lo<hi){const m=(lo+hi)>>>1;if(ds[m]<d)lo=m+1;else hi=m;}
    const a=points[lo-1],b=points[lo],t=(d-ds[lo-1])/(ds[lo]-ds[lo-1]||1);
    return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t};
  }
  return {sample,total};
}

test('footprints and water block dogs while bridge decks allow passage',()=>{
  const square=(x,z,w,h)=>[[x,z],[x+w,z],[x+w,z+h],[x,z+h]];
  const space=createWalkSpace({
    buildings:[{p:square(10,0,4,4)}],
    water:[{p:square(0,10,10,10)}],
    roads:[{p:[[0,15],[10,15]],w:2,br:true}]
  });
  assert.equal(space.safe(11,1),false);
  assert.equal(space.safe(5,12),false);
  assert.equal(space.safe(5,15),true);
  assert.equal(space.safe(5,16),false);
  assert.equal(space.limitToPath(5,16,5,15),false);
  assert.equal(space.clearLine(9,2,15,2),false);
});

test('repair detours around a building and preserves original waypoint indices',()=>{
  const w={buildings:[{p:[[2,-1],[4,-1],[4,1],[2,1]]}],water:[],roads:[]};
  const space=createWalkSpace(w);
  const repaired=repairWalkPath([[0,0],[3,0],[6,0]],w,space);
  assert.deepEqual(repaired.points[repaired.indices[0]],[0,0]);
  assert.deepEqual(repaired.points[repaired.indices[2]],[6,0]);
  assert.ok(repaired.points.length>3);
  for(let i=1;i<repaired.points.length;i++){
    const [a,b]=[repaired.points[i-1],repaired.points[i]];
    assert.ok(space.clearLine(...a,...b));
  }
});

test('both dogs fit every route in both directions, including core and narrow bridges',()=>{
  const space=createWalkSpace(world);
  const paths=[...world.routes.map(r=>r.p),createOutdoorRoute(world).points];
  for(const path of paths){
    const repaired=repairWalkPath(path,world,space);
    assert.equal(repaired.indices.length,path.length);
    const {sample,total}=sampler(repaired.points);
    for(const sign of [1,-1])for(let d=0;d<=total;d+=1.25){
      const a=placeWalkDog({sample,total,distance:d,sign,index:0,space});
      const b=placeWalkDog({sample,total,distance:d,sign,index:1,space,other:a});
      assert.ok(a&&b,`no placement at ${d}, direction ${sign}`);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=.48);
      const p=sample(d);
      for(const dog of [a,b]){
        assert.ok(space.safe(dog.x,dog.z));
        assert.ok(space.clearLine(p.x,p.z,dog.x,dog.z));
        assert.ok(Math.hypot(p.x-dog.x,p.z-dog.z)<3);
        assert.ok(Math.abs(Math.hypot(dog.dx,dog.dz)-1)<1e-8);
      }
    }
  }
});

test('shared leash assignment avoids crossed hands and tip uses harness transform',()=>{
  const v=(x,y,z)=>({x,y,z});
  assert.deepEqual(matchLeashHands([v(-1,0,0),v(1,0,0)],[v(2,0,1),v(-2,0,1)]),[1,0]);
  class Vector3{constructor(x,y,z){Object.assign(this,{x,y,z});}}
  const harness={localToWorld:p=>({x:p.x*.01+3,y:p.y*.01+4,z:p.z*.01+5})};
  const root={getObjectByName:name=>name==='close-fitting-harness'?harness:null};
  const tip=worldDogTip({Vector3},root,{d:58,h:42});
  assert.ok(Math.abs(tip.x-(3+58*.082*.01))<1e-9);
  assert.ok(Math.abs(tip.y-(4+(42*.85+.55)*.01))<1e-9);
  assert.equal(worldDogTip({Vector3},{getObjectByName:()=>null}),null);
});
