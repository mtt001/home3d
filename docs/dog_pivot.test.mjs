import test from 'node:test';
import assert from 'node:assert/strict';
test('sculpted paws step on both direction reversals at 60 Hz',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const {pivot}=await import('../tools/dog-steps/pivot.mjs');
 const results=await pivot();console.log('pivot',results);
 for(const r of results){
  assert.equal(r.stepped,4);
  assert.ok(r.lowMin>=-1&&r.lowMax<=1.5,JSON.stringify(r));
  assert.ok(r.contacts>0&&r.slide<=3&&r.paw<=8&&r.body<=6,JSON.stringify(r));
 }
});
