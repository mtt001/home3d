import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dogCome,dogTrip} from './nl_actions.js';
import {makeDogBrain} from './dog_brain.js';
import {createBus} from './command_feedback.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const spots={cook:{x:220,y:640},desk:{x:120,y:120},tv:{x:760,y:200},read:{x:760,y:250},feed:{x:560,y:520}};
const apart=b=>Math.hypot(b.poses[0].x-b.poses[1].x,b.poses[0].y-b.poses[1].y);

test('「過來」 with him behind a door does not put one dog inside the other',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  const b=makeDogBrain(model,model.furniture.map(f=>({...f})));b.setLivingRoom({hour:10});
  const fpv={playOwner:{...spots.desk,yaw:0}};
  createBus()('k','過來',x=>dogCome({dog:2},{brain:()=>b,fpv},x));
  for(let i=0;i<120;i++){b.update(.1);t.mock.timers.tick(100);}
  assert.ok(apart(b)>=50,'centres '+apart(b));
});

// Eight simulated minutes of the household changing what he does. Centre distance under
// 20 cm means the two 23 cm wide bodies are inside each other whichever way they face.
test('the dogs seldom stand or walk inside each other in a busy, commanded household',t=>{
  t.mock.timers.enable({apis:['setTimeout','Date']});
  let inside=0,longest=0,run=0;
  const b=makeDogBrain(model,model.furniture.map(f=>({...f})));
  const owner={x:760,y:460,yaw:0},room={hour:10,life:true,dogLife:true,dogPair:true,needs:{},owner,ownerActivity:null};
  b.setLivingRoom(room);
  const acts=[null,'cook','desk','tv','read','feed',null];
  const ctx={brain:()=>b,rooms:model.rooms,fpv:{playOwner:owner},play:{game:{}}};
  const room1=name=>x=>dogTrip({kind:'room',dog:2,room:name},ctx,x),come=x=>dogCome({dog:2},ctx,x);
  const orders=[come,room1('廚房'),come,room1('客廳'),come,room1('後陽台')];
  for(let i=0;i<4800;i++){
    if(i%600===0){
      const id=acts[i/600%acts.length];
      Object.assign(owner,spots[id]??{x:720,y:450});
      room.ownerActivity=id?{id,t:0,itemId:'sim-'+id,...owner}:null;
    }
    if(room.ownerActivity)room.ownerActivity.t+=.1;
    if(i%450===300){const n=i/450|0;createBus()('o'+n,'',orders[n%orders.length]);}
    b.update(.1);t.mock.timers.tick(100);
    const [p,q]=b.poses;
    if(!p.sofa&&!q.sofa&&Math.abs((p.elevation||0)-(q.elevation||0))<15&&apart(b)<20){
      inside+=.1;run+=.1;longest=Math.max(longest,run);
    }else run=0;
  }
  assert.ok(inside<8,'inside '+inside.toFixed(1)+' s');
  assert.ok(longest<5,'longest '+longest.toFixed(1)+' s');
});

test('a chase waits for the narrow corridor to clear and resumes without passing through the other dog',()=>{
  const brain=makeDogBrain(model,structuredClone(model.furniture));
  const [a,b]=brain.poses;
  const advance=n=>{for(let i=0;i<n;i++)brain.update(.05);};
  brain.playHold(b.id,0,'sit');
  brain.playMove(a.id,{x:380,y:440},155);advance(120);
  brain.playMove(b.id,{x:500,y:400},140);advance(150);
  brain.playHold(b.id,Math.PI/2,'sit');
  assert.ok(brain.playMove(a.id,{x:580,y:440},155,{polite:true,waitForLane:true}));
  for(let i=0;i<120;i++){
    advance(1);
    assert.ok(apart(brain)>38,'blocked chase at '+i);
  }
  brain.playMove(b.id,{x:720,y:340},120);
  advance(170);
  assert.ok(a.x>550,'resumed when the lane opened');
});
