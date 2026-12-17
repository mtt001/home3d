import test from 'node:test';
import assert from 'node:assert/strict';
import {clothTransmission} from '../docs/living_curtain.js';
import {rainGain,wallCount} from '../docs/room_rain_audio.js';

test('folded curtain transmits less light and night does not glow',()=>{
  assert.ok(clothTransmission(220,110,1)>clothTransmission(110,110,1));
  assert.equal(clothTransmission(220,110,0),0);
});
test('door gap and source wall stay clear, partition muffles rain',()=>{
  const a={x:0,y:0},b={x:80,y:0};
  const wall=x=>({x0:x,y0:-10,x1:x,y1:10});
  assert.equal(wallCount([wall(80),{...wall(20),y1:-1}],a,b),0);
  const walls=wallCount([wall(20),wall(80)],a,b);
  assert.equal(walls,1);
  const listen=walls=>rainGain({walls,raining:true,muted:false});
  assert.ok(listen(1).gain<listen(0).gain&&listen(1).cutoff<listen(0).cutoff);
});
