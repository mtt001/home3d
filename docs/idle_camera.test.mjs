import test from 'node:test';
import assert from 'node:assert/strict';
import {FOLLOW_AFTER,DOG_SHOT,createQuiet,createDogShots,createAttention,settle} from './idle_camera.js';
test('a minute without a touch; a mouse only passing over does not count as one',()=>{
  const on={};const quiet=createQuiet({addEventListener(name,f){on[name]=f;}});
  quiet.tick(FOLLOW_AFTER);assert.ok(quiet.seconds>=FOLLOW_AFTER);
  on.pointermove({type:'pointermove',buttons:0});assert.ok(quiet.seconds>=FOLLOW_AFTER);
  on.pointermove({type:'pointermove',buttons:1});assert.equal(quiet.seconds,0);
  for(const name of ['pointerdown','wheel','keydown','home3d:command']){quiet.tick(9);on[name]({type:name});assert.equal(quiet.seconds,0);}
});
test('a turned camera drifts back without a jump, the short way round',()=>{
  let resets=0;const state={yaw:6,pitch:.4,scale:2,panX:80,panY:-40};
  const orbit={state,reset(){resets++;Object.assign(state,{yaw:0,pitch:0,scale:1,panX:0,panY:0});}};
  settle(orbit,1/30);assert.ok(state.yaw<0&&state.yaw>-.3);assert.ok(state.scale>1.9);
  let n=0;while(settle(orbit,1/30)&&n++<400);
  assert.equal(resets,1);assert.ok(n<240);
});
const dogs=x=>[{id:'maji',x,y:0,heading:0},{id:'sara',x:500,y:0,heading:0}];
test('a running dog gets a short shot, from the best place, then he does again',()=>{
  const shots=createDogShots({rate:(eye)=>eye.x>0?10:200});
  let x=0,first=0,on=0;
  for(let t=0;t<DOG_SHOT.max+3;t+=.1){x+=6;const s=shots.tick(.1,dogs(x),true);if(s){on++;first||=t;assert.equal(s.dog.id,'maji');}}
  assert.ok(first>0&&first<3);assert.ok(on*.1>DOG_SHOT.min&&on*.1<=DOG_SHOT.max+.2);
  assert.equal(shots.active,false);
  const none=createDogShots({rate:()=>null});
  for(let i=0;i<50;i++){x+=6;assert.equal(none.tick(.1,dogs(x),true),null);}
  const quiet=createDogShots({rate:()=>0});
  for(let i=0;i<50;i++)assert.equal(quiet.tick(.1,dogs(0),true),null,'dogs at rest are not worth a shot');
});
test('overview: the dog on the move, him when he is busy, and no flicker between them',()=>{
  const choose=createAttention(9);let x=0,changes=0,last=null;
  for(let t=0;t<30;t+=.1){x+=6;const d=choose(dogs(x),.1,t>15);if((d?.id??null)!==last){changes++;last=d?.id??null;}}
  assert.equal(last,null);assert.equal(changes,2);
});
