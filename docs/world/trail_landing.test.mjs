import test from 'node:test';
import assert from 'node:assert/strict';
import {hairpins,landingSteps} from './layers/landmarks.js';

test('only a turn back within a couple of metres gets a landing',()=>{
  const hairpin=[[0,0],[10,0],[10.6,.6],[10.4,1.4],[2,6]];
  const [run,...rest]=hairpins(hairpin,0);
  assert.equal(rest.length,0);
  assert.ok(run[0]>=10-1e-9&&run[1]-run[0]<2);
  assert.equal(hairpins([[0,0],[10,0],[16,3],[22,9]],0).length,0);
});
const hull=[[-1,-1],[1,-1],[1,1],[-1,1]];
test('a landing is one level square on gentle ground',()=>{
  const {steps}=landingSteps(hull,()=>5);
  assert.equal(steps.length,1);
  assert.equal(steps[0].y,5.17);
  assert.deepEqual(steps[0].quad,hull);
});
test('on a steep slope it drops in level steps that stay at the walking height',()=>{
  for(const [ground,turned] of [[(x)=>x*.8,false],[(x,z)=>z*.8,true],[(x)=>-x*.8,false]]){
    const got=landingSteps(hull,ground);
    assert.equal(got.turned,turned);
    assert.equal(got.steps.length,4);
    for(const {quad,y} of got.steps){
      // Level, and never more than half a step above or below the ground under it.
      const heights=quad.map(p=>ground(...p));
      assert.ok(y-.17>=Math.min(...heights)-1e-9&&y-.17<=Math.max(...heights)+1e-9);
      assert.ok(Math.max(...heights)-Math.min(...heights)<=.4+1e-9);
    }
  }
});
