// S56: nobody flips round in one frame, and the 1F lobby door never fills the screen on the way out.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHeadingSmoother} from './journey_stairs.js';
const player=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');

test('a sudden half turn is limited to the given turn speed and still arrives',()=>{
  const turn=createHeadingSmoother({rate:9}),dt=1/30;
  let held=turn.step(0,dt);
  for(let i=0;i<60;i++){
    const next=turn.step(Math.PI-.01,dt,false,9,6);
    assert.ok(Math.abs(next-held)<=6*dt+1e-9,`frame ${i} turned ${next-held} rad`);
    held=next;
  }
  assert.ok(Math.abs(held-(Math.PI-.01))<.02);
});

test('the player limits the final facing of the owner and of both dogs',()=>{
  // The dogs: whatever picks the facing (sniff, lift, path), it goes through the limit last.
  assert.match(player,/const faceYaw=dogTurns\[i\]\.step\([\s\S]{0,260}?DOG_TURN\);/);
  // The owner: after the leash-clip turn and before the rig, which takes the yaw as it is while clipping.
  assert.match(player,/ownerYaw=ownerTurn\.step\(ownerYaw,[^\n]*OWNER_TURN\);\s*const ownerGait=avatar\.update\(/);
});

test('the lobby is cut away on the way out by lift as well as by the stairs',()=>{
  const leaving=player.match(/const leaving=[^\n]*/)[0];
  assert.doesNotMatch(leaving,/access\.value/);
  assert.match(leaving,/!s\.homeward/);
});
