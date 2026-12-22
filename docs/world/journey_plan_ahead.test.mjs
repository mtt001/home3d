import test from 'node:test';
import assert from 'node:assert/strict';
import {createWalkPlanner,whenIdleAndReady} from './journey_avoid.js';

const context={data:{},transform:{anchor:[0,0]},laneRouteSegments:[]};

test('the walk plan made ahead is the one departure waits for', async () => {
  const calls=[];
  const planner=createWalkPlanner((input,options)=>{calls.push(options.fallback);return Promise.resolve({props:[],routes:[]});});
  const early=planner.ahead({},context);
  assert.equal(await planner.now({},context),await early);
  assert.deepEqual(calls,[false],'planned once, never on the main thread ahead of time');
});

test('a failed early plan is made again at departure', async () => {
  const calls=[];
  const planner=createWalkPlanner((input,{fallback})=>{calls.push(fallback);return fallback?Promise.resolve('plan'):Promise.reject(Error('no worker'));});
  const early=planner.ahead({},context);early.catch(()=>{});
  assert.equal(await planner.now({},context),'plan');
  assert.deepEqual(calls,[false,true]);
});

test('planning ahead waits for the world, runs once in idle time, and gives up', () => {
  const queue=[];let ready=false,runs=0,idled=0;
  const later=fn=>queue.push(fn),idle=fn=>{idled++;fn();};
  whenIdleAndReady(()=>ready,()=>runs++,{later,idle,tries:5});
  queue.shift()();assert.equal(runs,0);
  ready=true;queue.shift()();
  assert.deepEqual([runs,idled,queue.length],[1,1,0]);
  whenIdleAndReady(()=>false,()=>runs++,{later,idle,tries:3});
  let waits=0;while(queue.length){queue.shift()();waits++;}
  assert.deepEqual([waits,runs],[3,1]);
});
