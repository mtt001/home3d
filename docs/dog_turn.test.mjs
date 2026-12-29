import test from 'node:test';
import assert from 'node:assert/strict';
test('both dogs limit chase steering per second and lean into turns',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)&&'no Three.js'},async()=>{
 const {turns}=await import('../tools/dog-landing/turns.mjs');
 for(const r of await turns()){
  const say=JSON.stringify(r);
  assert.ok(r.turns>0&&r.maxRate<=4.001,'angular speed '+say);
  assert.ok(r.lean>0&&r.lean<.2,'body leans '+say);
 }
});
test.todo('Brake every trot before a sharp turn');
test.todo('Keep heading within 25 degrees of actual travel through every corner');
