import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {direct} from '../docs/owner_life.js';

test('a viewer-controlled orbit keeps its angle, zoom and aim',()=>{
  const manual={dx:75,dz:-115,y:135,targetX:21,targetY:80,targetZ:-11};
  for(const id of ['phone','balcony']){
    assert.equal(direct(manual,{x:50,y:30},[],{id,t:6,weight:0,yaw:0}),manual);
  }
});

test('all 15 activity shots keep their landmarks at iPad size',
  {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},()=>{
  const run=spawnSync(process.execPath,['tools/shot_check.mjs','--legacy','--assert'],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  const {summary,shots}=JSON.parse(run.stdout);
  assert.equal(summary.resolution,'1376x1032');
  assert.equal(new Set(shots.map(s=>s.shot)).size,15);
  for(const row of shots){
    assert.equal(row.activeDogCount,2);
    assert.ok(Math.hypot(...row.dogs[0].map((v,i)=>v-row.dogs[1][i]))>20);
    assert.deepEqual(row.points.slice(0,5).map(p=>p.name),['face','left hand','right hand','dog 1 head','dog 2 head']);
    assert.equal(row.points.length,row.shot.startsWith('exercise-')?5:6);
    assert.ok(row.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));
    assert.ok(row.points.slice(0,3).every(p=>p.visible),row.shot);
    assert.ok(row.score>=.8,row.shot);
  }
  assert.equal(new Set(shots.filter(s=>s.shot.startsWith('exercise-')).map(s=>s.camera.eye.join())).size,3);
});
