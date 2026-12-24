import test from 'node:test';
import assert from 'node:assert/strict';

const skip=!process.env.HOME3D_THREE_MODULE&&'set HOME3D_THREE_MODULE';

test('全家 keeps him and both dogs, heads and bodies, in the picture 90% of the time in each room',{skip},async()=>{
  const {run,measure}=await import('../tools/living_check.mjs');
  for(const row of measure())assert.ok(row.all>=90,row.room+' '+row.all+'%');
  // The two walks that lost a standing dog's body for half the time (dining area) and a third (kitchen).
  for(const [room,seed] of [[/餐廳/,5],[/廚房/,3]]){
    const r=run(room,seed);
    assert.ok(r.frame/r.together>=.9,`${r.room} seed ${seed}: ${Math.round(100*r.frame/r.together)}%`);
  }
});
