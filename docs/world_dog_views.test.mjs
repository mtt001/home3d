import test from 'node:test';
import assert from 'node:assert/strict';
import {dogEye,dogMotion} from './world_core_follow.js';
import {worldDogTip,createWorldLeashes} from './avatar_leashes.js';

test('dog eye uses the current floor and points along the dog heading',()=>{
  const eye=dogEye({x:10,z:20,y:-1020},Math.PI/2);
  assert.ok(Math.abs(eye.x-10)<1e-8);
  assert.equal(eye.z,32);assert.equal(eye.y,-990);
  assert.ok(Math.abs(eye.rotationY+Math.PI)<1e-8);
});
test('sniff is intermittent and yields immediately to walking',()=>{
  assert.equal(dogMotion(0,7,0),'eat');
  assert.equal(dogMotion(0,1,0),'stand');
  assert.equal(dogMotion(5,7,0),'walk');
});
test('harness tip uses the animated harness transform',()=>{
  class Vector3 { constructor(x,y,z){Object.assign(this,{x,y,z});} }
  let input;
  const root={getObjectByName(name){assert.equal(name,'close-fitting-harness');return {
    localToWorld(v){input=v;return Object.assign(v,{y:v.y-1020});}
  };}};
  const tip=worldDogTip({Vector3},root,{d:58,h:42});
  assert.equal(tip,input);assert.equal(tip.y,42*.85+.55-1020);
  assert.equal(worldDogTip({Vector3},{getObjectByName(){return null;}}),null);
});
