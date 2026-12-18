import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyAvoid} from '../docs/world/journey_avoid.js';

test('leash avoidance finds a lamp beside a long lookahead leash',()=>{
  const lamp={x:2,z:0,r:.35,kind:'lamp_post'};
  const avoid=createJourneyAvoid([lamp]);
  let state;
  // Owner and nominal dog pass the post in the same direction. Exercise lookahead
  // placements while keeping the scenario geometric rather than tied to route time.
  for(let x=-2;x<=4;x+=.1){
    state=avoid.step({dt:.1,owner:[x,0],dir:[1,0],dogs:[[x-1,0]]});
    const [ox,oz]=state.owner,[dx,dz]=state.dogs[0];
    const t=Math.max(0,Math.min(1,((lamp.x-ox)*(dx-ox)+(lamp.z-oz)*(dz-oz))/((dx-ox)**2+(dz-oz)**2||1)));
    const distance=Math.hypot(lamp.x-ox-(dx-ox)*t,lamp.z-oz-(dz-oz)*t);
    assert.ok(distance>=lamp.r+.02,`leash intersects post at owner x=${x.toFixed(1)}`);
    assert.ok(Math.hypot(dx-ox,dz-oz)<3, 'dog stays within leash reach');
  }
});

test('a post between owner and trailing dog pulls the leash inward',()=>{
  const avoid=createJourneyAvoid([{x:-1.25,z:.85,r:.3,kind:'street_lamp'}]);
  const state=avoid.step({dt:1,owner:[0,0],dir:[1,0],dogs:[[-2.3,.87],[-.8,-.72]]});
  assert.ok(state.dogs[0][1]<.45);
});
