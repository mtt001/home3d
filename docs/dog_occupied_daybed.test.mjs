import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sofaSeats} from './dog_sofa.js';
import {bedPlace} from './life_night.js';
import {makeDogBrain} from './dog_brain.js';

const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('occupied daybed keeps the connected side approach',()=>{
  const m=model(),bed=m.furniture.find(f=>f.category==='daybed');
  const slots=sofaSeats(bed,m.version,true),night=bedPlace(bed,1,true);
  assert.deepEqual(slots[0].approach,{x:740,y:180});
  assert.equal(slots.length,2);

  assert.deepEqual(night.takeoff,bedPlace(bed,1).takeoff);
  assert.ok(slots[0].lip>0&&slots[0].lip<slots[0].run);
  const b=makeDogBrain(m,m.furniture,{seed:1,storage:null});
  for(const p of [slots[0].approach])
    assert.ok(b.clearFloor(p.x,p.y));
});
