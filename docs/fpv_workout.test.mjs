import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {areaClear, workoutSpots, alignWorkout, exerciseSpots, warmReach} from './fpv_workout.js';
import {createNav} from './fpv_nav.js';
import {DIMS, SPACE} from './avatar_exercise.js';
import {findMapPath} from './fpv_map_path.js';

const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(M,()=>M.furniture);
const angle = (a,b) => Math.atan2(Math.sin(a-b), Math.cos(a-b));

test('workout patch includes all four corners and both arm sweeps at any heading', () => {
  const {behind,ahead,half}=SPACE;
  for (const yaw of [0,Math.PI/2,.53,-1.47]) {
    const f=[Math.sin(yaw),-Math.cos(yaw)],r=[Math.cos(yaw),Math.sin(yaw)];
    for(const sign of [1,-1]) {
      for (const [a,b] of [[-behind,half],[ahead,half],[ahead,0],[DIMS.hipF+1,DIMS.shoulderS+DIMS.arm]]) {
        const cx=f[0]*a+r[0]*b*sign,cy=f[1]*a+r[1]*b*sign;
        assert.equal(areaClear((x,y)=>Math.hypot(x-cx,y-cy)>1,0,0,yaw),false);
      }
    }
  }
});

test('an in-place workout chooses the usable facing, including the half-turn in the real living room', () => {
  for(const [y,yaw] of [[320,0],[310,Math.PI/2]]){
    assert.equal(areaClear(nav.free,720,y,yaw),false);
    const [spot] = workoutSpots(nav.free,720,y,yaw);
    assert.equal(spot.distance,0);
    assert.ok(Math.abs(angle(spot.yaw,Math.PI))<1e-7);
    assert.ok(areaClear(nav.free,spot.x,spot.y,spot.yaw,SPACE,2));
  }
});

test('the entry walk ends on a clear exercise patch with room at the far corners', () => {
  const start=nav.spawn();
  const [spot]=workoutSpots(nav.free,start.x,start.y,start.yaw);
  assert.ok(spot && spot.distance>0);
  const end=findMapPath(nav,start,spot,M).at(-1);
  assert.ok(Math.hypot(spot.x-end.x,spot.y-end.y)<1);
  assert.ok(areaClear(nav.free,end.x,end.y,spot.yaw,SPACE,2));
  assert.equal(areaClear(nav.free,884,486.038,start.yaw+Math.PI/2),false);
});

test('exercise waits for both the actual body and controller to turn, on a short bounded arc',()=>{
  assert.equal(alignWorkout(0,Math.PI,0,1/60).ready,false);
  assert.equal(alignWorkout(Math.PI,0,0,1/60).ready,false);
  for(const hz of [15,30,60,120]){
    const dt=1/hz;
    for(const [a,b] of [[0,Math.PI],[-Math.PI+.1,Math.PI-.15],[.1,-1.3]]){
      let yaw=a, body=a, n=0, travelled=0;
      for(;n<2*hz;n++){
        const turn=alignWorkout(yaw,body,b,dt);
        assert.ok(Math.abs(angle(turn.yaw,yaw))<=4.5*dt+1e-8);
        travelled+=Math.abs(angle(turn.yaw,yaw));
        body+=angle(turn.bodyYaw,body)*(1-Math.exp(-9*dt));
        yaw=turn.yaw;
        if(turn.ready)break;
      }
      assert.ok(n<2*hz && travelled<=Math.abs(angle(a,b))+1e-6);
      assert.ok(Math.abs(angle(yaw,b))<.018 && Math.abs(angle(body,b))<.035);
    }
  }
});

test('a spot asked again on arrival sees furniture that has moved onto it', () => {
  let clear = true;
  const [spot] = exerciseSpots({walls: [], openings: []}, () => clear, [], 0, 0, 0);
  assert.ok(spot.fits(spot.x, spot.y));
  clear = false;
  assert.equal(spot.fits(spot.x, spot.y), false);
});

test('the reach of every move is sampled beforehand, a few at a time', () => {
  const queue = [];
  warmReach(step => queue.push(step));
  let slices = 0;
  while (queue.length) { queue.shift()({timeRemaining: () => 0}); slices++; }
  assert.ok(slices > 30, 'slices ' + slices);
  const before = performance.now();
  assert.ok(exerciseSpots({walls: [], openings: []}, () => true, [], 0, 0, 0).length);
  assert.ok(performance.now() - before < 150);
});
