import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fitActivityShot} from '../docs/activity_camera.js';

test('all 15 page-staged activity shots keep face, hands, dog heads and active prop >=80%',()=>{
  const out='/tmp/home3d-activity-shots-regression.json';
  const run=spawnSync(process.execPath,['tools/shot_check.mjs','--assert'],{encoding:'utf8',env:{...process.env,SHOT_CHECK_OUT:out}});
  assert.equal(run.status,0,run.stderr||run.stdout);
  assert.match(run.stdout,/"overall":\s*1/);
});

test('same staged fixtures expose and close the pre-fit balcony shot gap',()=>{
  const out='/tmp/home3d-activity-shots-no-fit.json';
  const run=spawnSync(process.execPath,['tools/shot_check.mjs'],{encoding:'utf8',env:{...process.env,SHOT_CHECK_NO_FIT:'1',SHOT_CHECK_OUT:out}});
  assert.equal(run.status,0,run.stderr||run.stdout);
  const baseline=JSON.parse(readFileSync(out,'utf8'));
  assert.ok(baseline.shots.find(s=>s.shot==='balcony').score<.8);
});

test('automatic fit respects the actual vertical FOV and eases transitions',()=>{
  const view={dx:0,y:180,dz:240,targetX:0,targetY:100,targetZ:0},origin={x:0,y:0,z:0};
  const targets=[{x:-180,y:45,z:0},{x:180,y:170,z:0}];
  const state={};
  const next=fitActivityShot(view,origin,targets,{fov:73,aspect:4/3,dt:.1,state});
  assert.notEqual(next.dz,view.dz);
  assert.ok(state.eye&&state.aim);
  const manual=fitActivityShot(view,origin,targets,{fov:73,aspect:4/3,dt:1,manual:true});
  assert.deepEqual(manual,view);
});
