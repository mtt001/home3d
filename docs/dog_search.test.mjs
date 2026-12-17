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
