import test from 'node:test';
import assert from 'node:assert/strict';
import {probeLeash} from '../../tools/journey_leash_probe.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
for(const [label,options] of [['walk out and back',{}],['short walk',{brief:true}],['return from the foyer',{reverse:true}]]){
  test('leash turns: '+label,{skip},async t=>{
    const results=await probeLeash(options);
    for(const [act,p] of Object.entries(results)){
      t.diagnostic(act+' '+JSON.stringify(p));
      assert.ok(p.hip<8,act+' hip turn '+p.hip);
      assert.ok(p.wrist<8,act+' wrist step '+p.wrist);
      assert.ok(p.both<=.5,act+' both soles airborne '+p.both);
      assert.ok(p.slide<=1,act+' planted shoe slides '+p.slide);
      assert.ok(p.reach>=10,act+' never reaches the lead');
      assert.ok(p.firstReachAngle<=5,act+' reaches before facing '+p.firstReachAngle);
      assert.ok(p.shinMax-p.shinMin<.3,act+' shin stretches');
    }
  });
}
