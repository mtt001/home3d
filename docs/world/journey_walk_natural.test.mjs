// The walk looks natural: the picture never whips round, a loose dog keeps off his legs and is not thrown to its
// leashed spot, and no dog ends up inside a prop it was steered round.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createAimTurn,AIM_RATE} from './journey_transition.js';
import {createJourneyAvoid,DOG_R} from './journey_avoid.js';
import {roundOwner,LOOSE_GAP} from './journey_indoor.js';

const yaw=(c,t)=>Math.atan2(t[2]-c[2],t[0]-c[0])*180/Math.PI;

test('a re-aim in one frame becomes a short eased swing',()=>{
  const turn=createAimTurn(),out=[0,0,0],camera=[0,150,0];
  turn.step(out,camera,[300,150,0],1/30,{reset:true});
  let last=yaw(camera,out),first=null,top=0;
  for(let i=0;i<45;i++){
    turn.step(out,camera,[0,150,300],1/30);
    const deg=(yaw(camera,out)-last)*30;last=yaw(camera,out);
    first??=deg;top=Math.max(top,deg);
  }
  assert.ok(top<=AIM_RATE+1e-6,`fastest ${top}`);
  assert.ok(first<=31,`start ${first}`);
  assert.ok(Math.abs(last-90)<.01,`arrives ${last}`);
});

test('a cut (seek, or the lens moved across the room) is not eased',()=>{
  const turn=createAimTurn(),out=[0,0,0];
  turn.step(out,[0,150,0],[300,150,0],1/30);
  turn.step(out,[500,150,0],[500,150,300],1/30);
  assert.ok(Math.abs(yaw([500,150,0],out)-90)<.01);
  turn.step(out,[500,150,0],[800,150,0],1/30,{reset:true});
  assert.ok(Math.abs(yaw([500,150,0],out))<.01);
});

test('a loose dog is put outside his legs, one already clear stays',()=>{
  const owner=[100,0,100];
  const [x,z]=roundOwner(110,120,owner);
  assert.ok(Math.abs(Math.hypot(x-100,z-100)-LOOSE_GAP)<1e-9);
  assert.deepEqual(roundOwner(200,100,owner),[200,100]);
});

test('a dog trotting after its spot is kept out of the prop between',()=>{
  const avoid=createJourneyAvoid([{x:0,z:0,r:.5,kind:'highway=bus_stop'}]);
  avoid.step({dt:1/30,owner:[-2,0],dir:[1,0],dogs:[[-3,.5],[-3,-.5]]});
  const p=avoid.keepClear([.1,.2]);
  assert.ok(Math.hypot(...p)>=.5+DOG_R-1e-9);
});
