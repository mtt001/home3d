import test from 'node:test';
import assert from 'node:assert/strict';
import {armCycles,coffeeExits} from './arm_cycles.mjs';

// Only grandfather pre-existing outliers, at their measured f45bf46
// ceilings. The old drinking snap must not return.
const baseline={
  // Right elbow clears the wall blender while moving to the glass (40.77 s).
  "juice": {"lElbow": 3.7, "rElbow": 4.1},
  "eat": {
    "lElbow": 3.6185,
    "lTurn": 162.93877
  },
  "sleep": {
    "rElbow": 3.65453
  },
  "wake": {
    "rElbow": 3.14603
  },
  "brush": {
    "rTurn": 35.41301
  },
  // Batch I, without the wrist work: the same numbers. The peak depends on the idle phase he
  // starts from, 3.39-3.61 for one and the same motion, so scenes added before it move it.
  "tidy": {
    "lElbow": 3.62,
    "rElbow": 3.24
  }
};
test('life cycles: both arms, including starts and fades, stay continuous', {
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async t=>{
  const rows=await armCycles(), failures=[];
  assert.ok(Object.keys(rows).length>=22);
  for(const [id,row] of Object.entries(rows)){
    assert.equal(Object.keys(row).length,6);
    for(const [joint,[value,time,start]] of Object.entries(row)){
      const normal=joint.endsWith('Turn')?25:joint.endsWith('Elbow')?3:6;
      const limit=baseline[id]?.[joint]??normal;
      if(value>limit+.001)failures.push({id,joint,value,limit,time,start});
    }
  }
  t.diagnostic(JSON.stringify(rows));
  assert.deepEqual(failures,[]);
});
test('a coffee put back early retraces its way without a snap',{
  skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)
},async()=>{
  const worst=await coffeeExits();
  assert.ok(worst.cm<=3,JSON.stringify(worst));
});

test('juice arms remain continuous through the full 52-second activity',async()=>{
  const {juice}=await armCycles(['juice']);
  for(const [joint,[value,time]] of Object.entries(juice)){
    const limit=joint.endsWith('Turn')?25:joint.endsWith('Elbow')?(baseline.juice[joint]??3):6;
    assert.ok(value<=limit,JSON.stringify({joint,value,time,limit}));
  }
});
