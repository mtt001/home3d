import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planLandmarks,landmarkSites} from './journey_landmarks.js';

const world={roads:[],routes:[],buildings:[],water:[],details:{points:[{name:'大湖公園',p:[1,2]}]}};
const fake=answer=>class{
  postMessage(url){fake.asked=url;queueMicrotask(()=>answer(this));}
  terminate(){fake.ended=true;}
};

test('the landmark names come from the worker',async()=>{
  const sites=[{name:'x',points:[[0,0]],path:null,radius:1}];
  const got=await planLandmarks(world,'https://page/walk3d/world.json',{Worker:fake(w=>w.onmessage({data:{sites}}))});
  assert.equal(got,sites);assert.equal(fake.asked,'https://page/walk3d/world.json');assert.equal(fake.ended,true);
});

test('a failed or missing worker builds them here',async()=>{
  for(const Worker of [fake(w=>w.onerror()),fake(w=>w.onmessage({data:{error:'no'}})),null])
    assert.deepEqual(await planLandmarks(world,'u',{Worker}),landmarkSites(world));
});

test('the walk does not work the names out on the main thread',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.doesNotMatch(src,/landmarkSites\(/);
});
