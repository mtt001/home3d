import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';
import {windowFan} from './living_finish.js';

function setup(){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(m,[...m.furniture,windowFan]),game=createDogPlay();
  const advance=(t,p=null,enabled=true)=>{
    for(let i=0;i<t;i++){brain.update(.04);game.tick(.04,brain,p,enabled);}
  };
  return {brain,game,advance};
}
test('dogs take turns fetching and bringing the ball to the player on clear floor',()=>{
  const {game,brain,advance}=setup();
  for(const id of ['狗-1','狗-2']){
    assert.ok(game.start(brain,null));assert.equal(game.lead,id);
    const phases=new Set();
    for(let i=0;i<500&&game.phase;i++){
      phases.add(game.phase);advance(1);
      const ball=game.ball();
      if(!ball)continue;
      assert.ok(ball.height>=4.29);
      if(game.phase==='carry')assert.equal(ball.weight,1);
      if(game.phase==='throw'){
        const cell=brain.playPoint(ball);
        assert.ok(Math.hypot(cell.x-ball.x,cell.y-ball.y)<15);
      }
    }
    assert.deepEqual([...phases],['come','ready','throw','pick','carry','give','pet']);
    assert.equal(game.phase,'');assert.equal(game.ball(),null);
  }
});
test('a greeting settles both dogs, the player can pet them and walk away',()=>{
  const {game,brain,advance}=setup(),p={x:840,y:340,yaw:0};
  advance(160,p);assert.equal(game.phase,'call');
  assert.ok(game.start(brain,p,'pet'));advance(65,p);
  assert.equal(game.phase,'pet');
  for(const dog of brain.poses){assert.equal(dog.speed,0);assert.equal(game.pose(dog.id).mood,'pet');}
  advance(1,{...p,x:700});assert.equal(game.phase,'');
  assert.ok(!game.start(brain,{...p,x:460},'fetch'));
});
test('navigation, guide and pause preempt play without stale ball or target',()=>{
  const {game,brain,advance}=setup();
  game.start(brain,null);advance(75);assert.ok(game.ball());
  brain.pauseDog('狗-1');advance(2);assert.equal(game.ball(),null);
  assert.equal(brain.poses[0].state,'stand');assert.equal(brain.poses[0].speed,0);
  brain.resumeDog('狗-1');game.start(brain,null);advance(10,null,false);
  assert.equal(game.phase,'');assert.ok(!brain.isPlaying('狗-2'));
  assert.equal(game.start(brain,null,'fetch',()=>false),false);
  game.automatic=false;advance(600);assert.equal(game.phase,'');
});
test('starting a guided walk mid-throw releases both dogs and keeps the guide route',()=>{
  const {game,brain,advance}=setup();
  assert.ok(game.start(brain,null));advance(75);assert.ok(game.ball());
  const id='狗-2',p=brain.poses.find(d=>d.id===id),start={x:p.x,y:p.y};
  const end={x:start.x-45,y:start.y};
  assert.ok(brain.setGuideRoute(id,[start,end],45));
  advance(10);
  assert.equal(game.phase,'');assert.equal(game.ball(),null);
  assert.ok(brain.poses.every(d=>!brain.isPlaying(d.id)));
  assert.ok(brain.setGuideProgress(id,45));
  assert.ok(p.x<start.x);
});

test('idle dog initiates a handoff before the first throw, then returns the ball',()=>{
  const {game,advance}=setup(),seen=new Set();
  for(let i=0;i<950;i++){
    advance(1);
    if(game.phase)seen.add(game.phase);
    if(game.phase==='invite')assert.equal(game.ball().weight,0);
    if(game.phase==='carry')assert.equal(game.ball().weight,1);
    if(seen.has('pet'))break;
  }
  assert.deepEqual([...seen],['invite','pick','carry','give','ready','throw','pet']);
});

test('guide cancels invitation and blocks autonomous play for the whole route',()=>{
  const {brain,game,advance}=setup();
  assert.ok(game.start(brain,null,'invite'));
  const p=brain.poses[0];
  brain.setGuideRoute(p.id,[{x:p.x,y:p.y},{x:p.x+10,y:p.y}],0);
  advance(700);
  assert.ok(brain.guiding);assert.equal(game.phase,'');assert.equal(game.ball(),null);
  assert.ok(brain.poses.every(p=>!p.role));
  assert.equal(game.start(brain,null,'invite'),false);
  brain.setGuideRoute(p.id,null);brain.resumeDog(p.id);
  assert.ok(game.start(brain,null,'invite'));
});
