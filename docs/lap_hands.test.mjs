import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Review 12/29: 40 s into the television his left hand lay 6 cm inside his thigh; the leg moves with each posture.
for(const id of ['tv','music'])for(const sitting of [1,2,3])test(`${id}, sitting ${sitting}: his hands lie on his thighs, not in them`,{skip},async()=>{
  const {lapProbe}=await import('../tools/lap_probe.mjs');
  for(const r of await lapProbe(id,sitting,[10,20,35,50,60,75,90]))
    assert.ok(r.deep<=.6,`${r.side} hand ${r.deep} cm deep at ${r.t} s (${r.inside} vertices)`);
});
test('on the thigh, not above it',{skip},async()=>{
  const {lapProbe}=await import('../tools/lap_probe.mjs');
  for(const n of [1,3])for(const r of await lapProbe('tv',n,[20,60],['l']))assert.ok(r.gap<2,`${r.gap} cm above`);
});
