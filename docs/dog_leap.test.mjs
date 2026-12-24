import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));

test('the welcome leap: crouch, 12-15 cm up, land on bent legs, twice; the voice spin stays low',()=>{
  for(const [more,low,high] of [[{leap:14},12,15],[undefined,6,7]]){
    const brain=makeDogBrain(model,model.furniture);
    const token=brain.playTrick('狗-1','spin',more);
    let top=0,ups=0,was=false;const crouched=[];
    for(let i=0;i<180;i++){
      brain.update(1/60);
      const p=brain.poses[0];
      top=Math.max(top,p.elevation);
      if(p.airborne&&!was)ups++;
      if(p.sofa==='crouch')crouched.push(ups);
      was=p.airborne;
    }
    assert.ok(top>=low&&top<=high,'top '+top);
    assert.equal(ups,2);assert.ok(token.done);
    assert.equal(brain.poses[0].elevation,0);
    if(more)assert.deepEqual([...new Set(crouched)],[0,1,2],'before the first, between, and after the last');
  }
});
