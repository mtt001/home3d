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
test('each dog stops with its muzzle over its own gate bowl, having walked in by the open side',()=>{
 const {b,m}=setup(),gate=m.furniture.find(f=>f.category==='doggate'),bowls=[];
 const ids=b.poses.map(p=>p.id),spots=ids.map(id=>b.bowlFor(id));
 ids.forEach((id,i)=>assert.ok(b.playMove(id,spots[i].point,94,{polite:true})));
 const came=ids.map(()=>false),there=i=>Math.hypot(b.poses[i].x-spots[i].point.x,b.poses[i].y-spots[i].point.y)<1;
 for(let n=0;n<900&&!ids.every((_,i)=>there(i));n++){
   b.update(.05);
   // The gate is turned a quarter: its open side faces -x, its closed front panel +x.
   b.poses.forEach((p,i)=>{if(p.x>gate.x-26&&p.x<gate.x+26&&Math.abs(p.y-gate.y)<46)came[i]=true;
     assert.ok(!(p.x>gate.x+26&&p.x<gate.x+39&&Math.abs(p.y-gate.y)<40),'never through the front panel');});
 }
 ids.forEach((_,i)=>{
   assert.ok(there(i),'arrives');assert.ok(came[i]);
   const {point,heading}=spots[i],// The drawn muzzle reaches 32 cm ahead of the dog's centre (measured on the sculpt in the page).
   nose={x:point.x+32*Math.cos(heading),y:point.y+32*Math.sin(heading)};
   bowls.push(nose);
   // Inside the bowl itself (23 x 15, centres at x gate.x+12, y 13 above and 14 below gate.y).
   assert.ok(Math.abs(nose.x-(gate.x+12))<7.5&&Math.abs(Math.abs(nose.y-gate.y)-13.5)<3,'muzzle at the bowl');
 });
 assert.ok(Math.hypot(spots[0].point.x-spots[1].point.x,spots[0].point.y-spots[1].point.y)>=36,'side by side');
});
test('the household left to itself does not take a dog from a meal it started; a command still does',()=>{
 const {b}=setup(),game=createDogPlay();
 b.setLivingRoom({hour:7,tv:false,dogLife:true,life:true,dogPair:true});b.setRoutine(new Date(2026,11,25,7,10));
 const ate=new Set();let dined=0;
 for(let i=0;i<20*120;i++){
   b.update(.05);game.tick(.05,b,null,true);
   if(b.dining){dined++;assert.equal(game.phase,'','no game starts by itself during a meal');}
   for(const p of b.poses)if(p.state==='eat')ate.add(p.id);
 }
 assert.ok(dined>0,'a meal happens');assert.equal(ate.size,2,'both get to eat');
 for(let i=0;i<20*600&&!b.dining;i++)b.update(.05);
 if(b.dining)assert.ok(game.start(b,null,'invite'),'an explicit command may interrupt');
});
