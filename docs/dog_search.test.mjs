import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';
const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
for(const offset of [0,28])test('scent search, 3 rounds, table shift '+offset,()=>{
 const m=model();m.furniture.find(f=>f.id==='客廳-4').x+=offset;
 const b=makeDogBrain(m,m.furniture),game=createDogPlay();
 const count=m.furniture.length;
 for(const id of ['狗-1','狗-2','狗-1']){
   assert.ok(game.start(b,null,'search',()=>true,id));
   let sniff=false;
   for(let i=0;i<900&&game.phase!=='find';i++){
     assert.equal(game.ball(),null);b.update(.04);game.tick(.04,b,null,true);
     if(game.phase==='scent')sniff=true;
   }
   assert.ok(sniff);assert.equal(game.phase,'find');assert.equal(game.lead,id);
   assert.ok(game.ball());game.stop();assert.equal(game.ball(),null);
   assert.equal(m.furniture.length,count);
 }
});
test('bad destination is refused and changing the layout releases the dog',()=>{
 const m=model(),b=makeDogBrain(m,m.furniture),g=createDogPlay();
 assert.equal(g.start(b,null,'search',()=>true,'狗-1',{x:-500,y:0}),false);
 assert.ok(g.start(b,null,'search',()=>true,'狗-1',b.playPoint({x:800,y:315})));
 b.rebuild(m.furniture);g.tick(.1,b,null,true);
 assert.equal(g.phase,'');assert.equal(g.ball(),null);
});
test('找球球 brings the ball back to his feet, sits, then barks twice (owner 12/22)',()=>{
 const heard=[],listen=e=>{if(e.detail.action==='bark')heard.push(e.detail);};
 const old=[globalThis.dispatchEvent,globalThis.CustomEvent];
 globalThis.CustomEvent=class{constructor(t,o){this.type=t;this.detail=o.detail;}};
 globalThis.dispatchEvent=e=>(e.type==='home3d:dog-cue'&&listen(e),true);
 try{
  const m=model();let done=0,runs=0;
  for(const owner of [{x:840,y:340,yaw:-Math.PI/2},{x:790,y:300,yaw:0},{x:760,y:330,yaw:Math.PI}])for(const id of ['狗-1','狗-2']){
   runs++;heard.length=0;
   const b=makeDogBrain(m,m.furniture),g=createDogPlay(),seen=[];g.automatic=false;
   assert.ok(g.start(b,owner,'search',()=>true,id));
   for(let i=0;i<3000&&g.phase;i++){
    b.update(.03);g.tick(.03,b,owner,true);
    if(g.phase&&g.phase!==seen.at(-1))seen.push(g.phase);
    if(g.phase==='carry'&&g.age>.1)assert.equal(g.ball().weight,1);
    if(g.phase==='proud'&&g.age>1){
     const ball=g.ball(),dog=b.poses.find(p=>p.id===id);
     assert.equal(dog.state,'sit');assert.equal(ball.weight,0);
     const feet=Math.hypot(ball.x-owner.x,ball.y-owner.y);assert.ok(feet>12&&feet<48,'ball '+feet+' cm from him');
     assert.ok(Math.hypot(ball.x-dog.x,ball.y-dog.y)<62);
    }
   }
   if(seen.includes('proud')){done++;assert.deepEqual(seen.slice(-5),['find','pick','carry','drop','proud']);
    assert.deepEqual(heard.map(d=>[d.id,d.times]),[[id,2]]);}
   assert.equal(g.phase,'');
  }
  assert.equal(done,runs,'brought back '+done+'/'+runs);
 }finally{[globalThis.dispatchEvent,globalThis.CustomEvent]=old;}
});
