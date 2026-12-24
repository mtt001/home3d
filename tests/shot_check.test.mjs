import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const tool=fileURLToPath(new URL('../tools/shot_check.mjs',import.meta.url));
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;

test('shot checker exits cleanly when local Three is unavailable',()=>{
  const env={...process.env};delete env.HOME3D_THREE_MODULE;delete env.THREE_MODULE;
  const run=spawnSync(process.execPath,[tool],{encoding:'utf8',env});
  assert.equal(run.status,0,run.stderr);
  assert.equal(JSON.parse(run.stdout).skipped,true);
});

test('shot matrix covers owner activities and all exercise camera modes at both aspect ratios',{skip:!three},()=>{
  for(const size of ['1376x1032','1032x1376']){
    const run=spawnSync(process.execPath,[tool,size,'--assert'],{encoding:'utf8',maxBuffer:4*1024*1024,env:{...process.env,HOME3D_THREE_MODULE:three,SHOT_CHECK_SIZE:size}});
    assert.equal(run.status,0,run.stderr);
    const {summary,shots}=JSON.parse(run.stdout);
    assert.equal(summary.resolution,size);
    assert.equal(summary.coverage.activityShots,30);
    assert.equal(summary.coverage.exerciseMoveViews,summary.coverage.exerciseMoves.length*5);
    assert.deepEqual(summary.coverage.exerciseModes,['auto','side','coach','front','follow']);
    assert.equal(shots.length,summary.coverage.checked);
    assert.equal(shots.length,30+summary.coverage.exerciseMoveViews);
    assert.ok(shots.every(s=>Number.isFinite(s.score)));
    assert.ok(summary.shots.every(s=>s.floor>=.75));
    assert.deepEqual(summary.coverage.missing,[]);
    assert.ok(summary.coverage.exerciseMoves.includes('easeMarch'));
    assert.ok(summary.coverage.exerciseMoves.includes('jog'));
    assert.ok(summary.coverage.exerciseMoves.length>=52);
    assert.equal(new Set(shots.map(s=>s.shot)).size,shots.length);
    for(const shot of shots){
      assert.ok(shot.score>=.75, size+' '+shot.shot);
      assert.ok(shot.points.length>=5);
      assert.ok(shot.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)),shot.shot);
    }
  }
});
