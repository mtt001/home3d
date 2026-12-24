import test from 'node:test';
import assert from 'node:assert/strict';
import {hairpins,landingSteps,STEP_RISE,treadWidths,TREAD_HALF,TREAD_NARROW} from './layers/landmarks.js';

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
test('on a steep slope it drops in small steps that stay at the walking height',()=>{
  for(const [ground,turned] of [[(x)=>x*.8,false],[(x,z)=>z*.8,true],[(x)=>-x*.8,false]]){
    const got=landingSteps(hull,ground);
    assert.equal(got.turned,turned);
    assert.equal(got.steps.length,10);
    for(let i=1;i<got.steps.length;i++)assert.ok(Math.abs(got.steps[i].y-got.steps[i-1].y)<=STEP_RISE*1.3,'a comfortable riser');
    for(const {quad,ya,yb} of got.steps){
      // Each end sits on its own ground, so no side stands proud of the slope.
      const m=(a,b)=>ground((a[0]+b[0])/2,(a[1]+b[1])/2);
      assert.ok(Math.abs(ya-.17-m(quad[0],quad[1]))<1e-9&&Math.abs(yb-.17-m(quad[3],quad[2]))<1e-9);
    }
  }
});
test('across a sideways slope a step follows the ground at both ends',()=>{
  const [first]=landingSteps(hull,(x,z)=>x*.8+z*.3).steps;
  assert.ok(Math.abs(first.yb-first.ya-.6)<1e-9);
});
test('two flights side by side stop halfway between them; a lone flight keeps its width',()=>{
  // Out 20 m, turn, back 20 m at 1.2 m to the side.
  const at=s=>s<=20?[s,0]:s<=21.2?[20,s-20]:[41.2-s,1.2],half=treadWidths({at,length:41.2},0,41.2);
  assert.ok(Math.abs(half(10)-.58)<.02&&Math.abs(half(31)-.58)<.02,'half the gap: '+half(10));
  assert.equal(treadWidths({at:s=>[s,0],length:40},0,40)(20),TREAD_HALF);
  assert.ok(half(20.6)>=TREAD_NARROW);
});
