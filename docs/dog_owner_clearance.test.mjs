import test from 'node:test';
import assert from 'node:assert/strict';

const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
for(const [mode,seed] of [['water',217],['water',272],['walk',13],['walk',93],['walk',317]]){
  test(`make-way clearance during ${mode}, seed ${seed}`,{skip},async()=>{
    const {trial}=await import('../tools/dog_owner_clearance_probe.mjs');
    const result=trial(seed,mode);
    assert.equal(result.causes.yieldStep||0,0,JSON.stringify(result.events));
    assert.equal(result.blocked,0);
    assert.equal(result.sleepingMoved,0);
  });
}
