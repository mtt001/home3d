import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney} from './journey.js';
import {departureEnd} from './journey_leave.js';

const make=leave=>createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0,leave});
const run=j=>{for(let i=0;i<200000&&!j.sample().finished;i++)j.update(.1);return j.sample();};

test('回家 before he has left the flat does not count as a walk',()=>{
  const j=make({brief:false});j.play();
  for(let i=0;i<30;i++)j.update(.1);
  assert.ok(j.sample().time<departureEnd(j.segments));
  assert.equal(j.returnHome(),true);
  assert.equal(run(j).finished,true);
  assert.equal(j.departed,false);
});

test('a walk that left the flat counts, and a restart forgets it',()=>{
  const j=make({brief:false});j.play();
  j.seek(departureEnd(j.segments));
  assert.equal(j.departed,true);
  assert.equal(j.returnHome(),true);
  assert.equal(run(j).finished,true);
  assert.equal(j.departed,true);
  j.reset();
  assert.equal(j.departed,false);
});

test('the player records and greets only a walk that departed',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/cameHome=[^\n]*journey\.departed/);
  assert.match(src,/!recorded&&journey\.departed/);
});
