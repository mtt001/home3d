import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {outings,crossings,signalStep} from '../docs/walk3d/outing.js';
import {measurePath,pathPoint,projectPath} from '../docs/world/mobility_paths.js';
import {createWalkSpace,repairWalkPath,placeWalkDog} from '../docs/walk3d/dog_walk.js';
import {streetSequence,vergePlan,streetLabel} from '../docs/walk3d/park_street.js';
const world=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
const space=createWalkSpace(world),park=outings(world).find(r=>r.park);
const path=measurePath(repairWalkPath(park.p,world,space).points),zones=crossings(path.points,world.crosswalks);
test('WORLD3 mapped lane order and park transition',()=>{
  const stages=streetSequence(path);
  assert.deepEqual(stages.map(s=>s.zh),['金湖路326巷','成功路五段45巷','成功路五段','大湖公園','錦帶橋']);
  for(const s of stages.slice(0,3)){
    const q=pathPoint(path,s.at+25);
    assert.ok(world.roads.some(r=>r.n===s.zh&&projectPath(measurePath(r.p),[q.x,q.z]).distance<8));
    assert.ok(streetLabel(stages,s.at).startsWith(s.zh));
  }
});
test('WORLD3 clear verges and stop before entering a crossing even at 16x',()=>{
  const trees=vergePlan(path,space,zones);
  assert.ok(trees.length>10&&zones.length);
  for(const p of trees)assert.ok(space.safe(...p,.72)&&projectPath(path,p).distance>1.75);
  for(const zone of zones){
    assert.equal(signalStep(zones,zone.at-1,zone.at+1,2).distance,zone.at);
    assert.equal(signalStep(zones,zone.at,zone.at+1,7).distance,zone.at+1);
  }
});
test('WORLD3 both dogs can reach the park and return along the mapped path',()=>{
  const sample=d=>pathPoint(path,d);
  for(const sign of [1,-1])for(let i=0;i<=Math.ceil(path.length);i++){
    const distance=Math.min(i,path.length),p=sample(distance);
    let other;
    for(const index of [0,1]){
      const q=placeWalkDog({sample,total:path.length,distance,sign,index,space,other});
      assert.ok(q&&space.clearLine(p.x,p.z,q.x,q.z),[distance,sign,index].join('/'));
      other=q;
    }
  }
});
import {lensFloor} from '../docs/walk3d/outing.js';
test('WORLD3 follow lens clears the crest even when the camera itself is over low ground',()=>{
  const terrain=(x,z)=>z>2&&z<3?2.2+x*.2:0;
  const y=lensFloor({x:0,z:5},{x:0,y:0,z:0},terrain);
  assert.ok(y>4.8&&y<7);
  assert.equal(lensFloor({x:0,z:5},{x:0,y:0,z:0},()=>0),1.9);
});
