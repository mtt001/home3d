import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';
const setup=()=>{
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 return {m,b:makeDogBrain(m,m.furniture),g:createDogPlay()};
};
test('both dogs find distinct bowls, eat and settle before release',()=>{
 const {b,g}=setup();assert.ok(g.start(b,null,'meal'));
 const states=new Set();
 for(let i=0;i<600&&g.phase;i++){
   b.update(.05);g.tick(.05,b,null,true);states.add(g.phase);
   if(g.phase==='meal'&&g.age>.3){
     for(const d of b.poses){
       const p=b.bowlFor(d.id).point;
       assert.ok(Math.hypot(d.x-p.x,d.y-p.y)<1);
       assert.equal(d.state,'eat');
     }
   }
 }
 assert.deepEqual([...states],['supper','meal','full','']);
 assert.ok(!b.poses.some(d=>b.isPlaying(d.id)));
});
test('single meal, cancel and missing bowls',()=>{
 const {b,g,m}=setup();
 assert.ok(g.start(b,null,'meal',()=>true,'狗-2'));
 assert.equal(b.isPlaying('狗-1'),false);
 g.stop();assert.equal(b.isPlaying('狗-2'),false);
 b.rebuild(m.furniture.filter(f=>f.category!=='doggate'));
 assert.equal(g.start(b,null,'meal'),false);
});
