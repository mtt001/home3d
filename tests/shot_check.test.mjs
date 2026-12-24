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
    const run=spawnSync(process.execPath,[tool,size],{encoding:'utf8',env:{...process.env,HOME3D_THREE_MODULE:three,SHOT_CHECK_SIZE:size}});
    assert.equal(run.status,0,run.stderr);
    const {summary,shots}=JSON.parse(run.stdout);
    assert.equal(summary.resolution,size);
    assert.equal(summary.coverage.activityShots,30);
    assert.equal(summary.coverage.exerciseMoveViews,summary.coverage.exerciseMoves.length*5);
    assert.deepEqual(summary.coverage.exerciseModes,['auto','side','coach','front','follow']);
    assert.equal(shots.length,summary.coverage.checked);
    assert.equal(shots.length,30+summary.coverage.exerciseMoveViews+3);
    assert.ok(shots.every(s=>Number.isFinite(s.score)));
    assert.ok(summary.shots.every(s=>s.floor>=.75));
    // The refrigerator's page station cannot be reached from the canonical spawn.
    assert.deepEqual(summary.coverage.missing,['fridge']);
    for(const shot of ['exercise-pushup-follow','exercise-plank-follow'])
      assert.ok(shots.find(s=>s.shot===shot).score>=.75,`${size} ${shot} must keep the hands in frame`);
  }
});

