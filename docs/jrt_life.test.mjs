import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay,withinReach,PET_TIME} from './dog_play.js';
const setup=()=>{
 const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 return makeDogBrain(m,m.furniture);
};
for(const id of ['狗-1','狗-2'])test(id+' named recall, settle, pet and release',()=>{
 const brain=setup(),game=createDogPlay(),player={x:840,y:340,yaw:0};
 const tick=()=>{brain.update(.04);game.tick(.04,brain,player,true)};
 assert.ok(game.start(brain,player,'call',()=>true,id));
 assert.equal(brain.isPlaying(id==='狗-1'?'狗-2':'狗-1'),false);
 for(let i=0;i<300&&game.phase==='come';i++)tick();
 assert.equal(game.phase,'call');
 const d=brain.poses.find(d=>d.id===id);
 player.yaw=Math.atan2(d.y-player.y,d.x-player.x)+Math.PI/2;
 assert.ok(withinReach(player,d,brain));
 assert.ok(game.start(brain,player,'touch',()=>true,id));
 tick();assert.equal(game.phase,'pet');assert.equal(d.speed,0);
 for(let i=0;i<PET_TIME/.04+3;i++)tick();
 assert.ok(!brain.isPlaying(id));
});
test('wall, out of reach and facing away prevent petting',()=>{
 const p={x:0,y:0,yaw:0},brain={playPoint:q=>q.y< -20?null:q};
 for(const y of [-55,-150,50])assert.equal(withinReach(p,{x:0,y},brain),false);
});
// One home in five happens to see no rest in these four minutes, so eight homes are watched.
test('two autonomous terriers investigate, change pace and rest',()=>{
 let rested=0;
 for(let seed=0;seed<8;seed++){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))),b=makeDogBrain(m,m.furniture,{seed}),seen=new Set();
  for(let i=0;i<2400;i++)for(const d of b.update(.1))seen.add(d.state);
  assert.ok(seen.has('sniff'),'sniff, home '+seed);assert.ok(seen.has('walk'),'walk, home '+seed);
  if(seen.has('sit')||seen.has('down'))rested++;
 }
 assert.ok(rested>=5,rested+' of 8 homes rested');
});
