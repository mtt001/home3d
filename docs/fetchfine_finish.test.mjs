import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';
const raw=readFileSync(new URL('./model.json',import.meta.url),'utf8');
test('fetch finishes seated with the ball at his feet in tight places',()=>{
  for(const fps of [30,60])for(const id of ['狗-1','狗-2']){
    const m=JSON.parse(raw),brain=makeDogBrain(m,m.furniture,{seed:7}),game=createDogPlay();
    const owner={x:760,y:160,yaw:.9987};game.automatic=false;
    brain.setLivingRoom({hour:14,life:true,needs:true,owner});
    assert.ok(game.start(brain,owner,'fetch',()=>true,id));
    for(let i=0;i<fps*45&&game.phase!=='pet'&&game.phase;i++){
      brain.update(1/fps);game.tick(1/fps,brain,owner,true);
    }
    assert.equal(game.phase,'pet');
    brain.update(1/fps);
    assert.equal(brain.poses.find(p=>p.id===id).state,'sit');
    const ball=game.ball();assert.ok(ball&&Math.hypot(ball.x-owner.x,ball.y-owner.y)<26);   // beside his shoe, not under it
    assert.equal(ball.weight,0);
  }
});
