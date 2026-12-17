import test from 'node:test';
import assert from 'node:assert/strict';
import {nightSchedule,onWindowLights,skyPeriod,setSolarClock,windowCoverage,signPower} from '../docs/world/layers/night_clock.js';
test('individual apartments turn off progressively across midnight without flicker',()=>{
  const states=[1200,1380,0,180].map(m=>nightSchedule('night',m));
  let count=0;
  for(let i=0;i<10000;i++){
    const flags=states.map(s=>s.lit(751,1,3,i));
    if(flags[0])count++;
    for(let j=1;j<4;j++)assert.ok(!flags[j]||flags[j-1]);
  }
  assert.ok(count>5200&&count<6000);
  assert.equal(states[2].sign,0);assert.equal(states[2].street,1);
});
test('preview overrides sky, new tiles see current time, stop restores current preset',()=>{
  skyPeriod('day');
  setSolarClock({minute:1090,elevation:-2});
  const seen=[],off=onWindowLights(s=>seen.push(s.period));
  assert.equal(signPower.value,1);
  for(let i=0;i<300;i++)assert.equal(skyPeriod('morning'),'dusk');
  setSolarClock({minute:60,elevation:-22});
  assert.ok(windowCoverage.value<.3);
  setSolarClock(null);
  assert.equal(windowCoverage.value,0);off();skyPeriod('default');
  assert.deepEqual(seen,['dusk','night','morning']);
});
