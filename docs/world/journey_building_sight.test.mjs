import test from 'node:test';
import assert from 'node:assert/strict';
import {createBuildingSight} from './journey_building_sight.js';
import {createOutdoorCameraGuard} from './journey_outdoor_camera.js';

const house={id:'b',p:[[0,0],[10,0],[10,10],[0,10]],b:0,h:12};
test('a building, or its awning beside the lens, hides the owner; open ground and a view over the roof do not',()=>{
  const blocked=createBuildingSight([house],()=>0);
  assert.equal(blocked([5,2,-5],[5,3,15]),true);
  assert.equal(blocked([5,2,-5],[5,3,-1]),true);   // lens 1 m off the wall
  assert.equal(blocked([5,2,-5],[5,3,-3]),false);
  assert.equal(blocked([5,20,-5],[5,30,15]),false);
});

test('the outdoor guard comes in front of a building, and keeps the old view where nothing is clear',()=>{
  const view={target:[0,100,0],camera:[0,300,600]};
  const make=blocked=>createOutdoorCameraGuard({groundY:()=>0,blocked}).apply(view,{snap:true});
  assert.ok(make((head,cam)=>cam[2]>300).camera[2]<=300);
  assert.deepEqual(make(()=>true),make(null));
});
