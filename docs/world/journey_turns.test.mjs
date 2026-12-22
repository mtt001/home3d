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

// Second round: the lift-entry flip, the leash-clip aim, the sniff dash, planting across the route, the dogs' way out.
const {createOverheadHold,createClipAim}=await import('./journey_transition.js');
test('a lens passing over its aim does not turn the picture upside down in one frame',()=>{
  const hold=createOverheadHold(),dt=1/30,bearing=(c,t)=>Math.atan2(t[2]-c[2],t[0]-c[0]);
  let previous=null;
  for(let x=-200;x<=200;x+=24){
    const camera=[x,100,0],aim=hold.step(camera,[0,0,.5],dt),now=bearing(camera,aim);
    if(previous!==null){const d=Math.atan2(Math.sin(now-previous),Math.cos(now-previous));assert.ok(Math.abs(d)<=2.5*dt+1e-9,`turned ${d} rad at x=${x}`);}
    previous=now;
  }
  // The aim jumping from one side of the lens to the other (the lift entry at 2645.9 s) is turned round, not flipped.
  const jump=createOverheadHold(),lens=[0,100,0];
  let held=bearing(lens,jump.step(lens,[30,0,.5],dt));
  for(let i=0;i<60;i++){
    const now=bearing(lens,jump.step(lens,[-20,-40,.5],dt)),d=Math.atan2(Math.sin(now-held),Math.cos(now-held));
    assert.ok(Math.abs(d)<=2.5*dt+1e-9,`turned ${d} rad on frame ${i}`);held=now;
  }
  assert.ok(Math.abs(Math.abs(held)-Math.PI)<.05);
});
test('the aim of the leash clip is raised once and does not flip back',()=>{
  const clip=createClipAim(),dt=1/30,at=y=>clip.step([0,y,0],{segment:1,active:true,floor:0,dt});
  let last=at(52)[1];
  for(const y of [95,52,95,52,95,52]){
    for(let i=0;i<9;i++){const now=at(y)[1];assert.ok(now>=last-1e-9&&now-last<=120*dt+1e-9);last=now;}
  }
  assert.ok(last>90);
});
test('a dog sets off for its sniff early and trots, never dashes, on the street',async()=>{
  const {sniffApproach}=await import('./journey_behavior.js');
  assert.ok(sniffApproach([{distance:1000,point:[0,0,0],dog:0}],700).weight>0);
  assert.match(player,/const trot=s\.type==='outdoor-route'\|\|/);
  assert.match(player,/trot\?DOG_TROT:420/);
  assert.ok(Number(player.match(/const DOG_TROT=(\d+)/)[1])<=220);
});
test('a hedge or rail the walking route crosses is left open, one beside it stays',async()=>{
  const {routeCuts}=await import('./layers/lanes.js');
  const lane={pts:[{x:0,z:0,nx:0,nz:1},{x:4,z:0,nx:0,nz:1}]};
  assert.equal(routeCuts(lane,0,1,3,[[[2,0],[2,8]]]),true);
  assert.equal(routeCuts(lane,0,1,3,[[[-4,2],[8,2]]]),false);
});
test('leaving and coming home, each dog has its own way through the living room',async()=>{
  const {createJourney}=await import('./journey.js'),{entryParty}=await import('./journey_entry.js');
  const journey=createJourney({route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  const homes=[[770,0,255],[835,0,300]];
  for(const [from,to] of [[0,journey.segments[0].duration],[journey.total-journey.segments.at(-1).duration,journey.total]])
    for(let t=from;t<to;t+=1/30){
      journey.seek(t);const [a,b]=entryParty(journey.segments,journey.sample(),homes).map(d=>d.position);
      assert.ok(Math.hypot(a[0]-b[0],a[2]-b[2])>=30,`dogs ${Math.hypot(a[0]-b[0],a[2]-b[2])} cm apart at ${t}`);
    }
});
