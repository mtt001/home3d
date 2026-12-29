import test from 'node:test';
import assert from 'node:assert/strict';
import {measure} from '../tools/palms/measure.mjs';

test('plank keeps both palms stacked and planted on the owner rig', {timeout:20000},async()=>{
  const {plank}=await measure(['plank']);
  for(const [side,m] of Object.entries(plank)){
    assert.ok(m.contacts>0,side+' has no floor contact');
    for(const [key,max] of Object.entries({
      flare:15,extension:85,side:25,twist:80,backward:.1,height:.8,slide:.6,jump:2.5
    })){
      assert.ok(m[key],side+' missing '+key);
      assert.ok(m[key][0]<=max,side+' '+key+' '+m[key][0]+' > '+max+' at '+m[key][1]+' s');
    }
  }
});
