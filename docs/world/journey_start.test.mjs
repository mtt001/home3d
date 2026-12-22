import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planWalk,planWalkData} from './journey_avoid.js';
import {createSidewalkPaths} from './layers/streetscape.js';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const world=JSON.parse(read('../walk3d/world.json'));
const input={source:world,data:world,anchor:[0,0]};

test('the walk plans obstacles and routes in a module worker, and here when that fails',async()=>{
  const sent=[],plan={props:[],routes:[]};
  class Good{constructor(url,o){assert.match(String(url),/journey_obstacle_worker\.js$/);assert.equal(o.type,'module');}
    postMessage(m){sent.push(structuredClone(m));queueMicrotask(()=>this.onmessage({data:plan}));}terminate(){sent.push('end');}}
  assert.equal(await planWalk(input,{Worker:Good}),plan);
  assert.equal(sent.at(-1),'end');
  class Bad{postMessage(){queueMicrotask(()=>this.onmessage({data:null}));}terminate(){}}
  const local=await planWalk(input,{Worker:Bad});
  assert.deepEqual(local,await planWalkData(input));
  assert.ok(local.props.length>1000&&local.routes.length===world.routes.length);
});

test('the pavement path takes the planned routes instead of repairing them again',()=>{
  const routes=world.routes.map(()=>({p:[[1,2],[3,4]]}));
  assert.deepEqual(createSidewalkPaths(world,()=>5,()=>routes)(0).map(p=>[p[0],p[2]]),[[1,2],[3,4]]);
});

test('the party is posed in a task of its own before the walk draws',()=>{
  assert.match(read('./journey_player.js'),/await nextTask\(\);\n    if\(!previous\)return;[^\n]*\n    active=true;party\.visible=true;api\.update\(0\);/);
});
