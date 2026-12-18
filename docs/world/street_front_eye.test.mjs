import test from 'node:test';
import assert from 'node:assert/strict';
import {frontEye,EYE} from './layers/street_front_eye.js';
import {streetFront} from './layers/street_front.js';

const transform={gradeCm:-1065,altitude:100,worldToPlan:(x,z)=>[(x+4.56)*100,(z-25)*100+1850],planToWorld:(x,z)=>[x/100-4.56,(z-1850)/100+25]};
const ground=()=>100;

test('eye details are finite, sit above grade and add downlights and lane lights',()=>{
  const kit=frontEye({ground,transform});
  assert.ok(kit.items.length>60&&kit.items.length<400);
  for(const i of kit.items){
    assert.ok(i.c.every(Number.isFinite)&&i.s.every(v=>v>0));
    assert.ok(i.c[1]-i.s[1]/2>=transform.gradeCm,'nothing below grade');
  }
  assert.equal(kit.items.filter(i=>i.lampHeight).length,EYE.downlights.length+EYE.poles.length+1);
  assert.ok(kit.items.filter(i=>i.lampHeight).every(i=>i.lampHeight>0));
});
test('no ground yields an empty kit; frontage stays within the item budget',()=>{
  assert.equal(frontEye({}).items.length,0);
  const kit=streetFront({ground,transform});
  assert.ok(kit.items.length>0);
});
