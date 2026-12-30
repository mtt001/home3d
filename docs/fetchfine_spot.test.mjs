import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';

const raw=readFileSync(new URL('./model.json',import.meta.url),'utf8');
test('the ball ends on the floor beside him, whoever began the game',()=>{
  const old=globalThis.dispatchEvent;globalThis.dispatchEvent=()=>true;
  try{
    let done=0;
    for(const mode of ['fetch','invite'])for(const id of ['狗-1','狗-2'])for(let seed=1;seed<=12;seed++){
      const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed}),g=createDogPlay();
      const o={x:700+(seed%4)*45,y:300+(seed%3)*40,yaw:seed};
      g.automatic=false;if(!g.start(b,o,mode,()=>true,id))continue;
      let phase='';
      for(let i=0;i<30*80&&g.phase;i++){
        b.update(1/30);g.tick(1/30,b,o,true);phase=g.phase||phase;
        const ball=g.ball();
        if(ball&&(g.phase==='give'||g.phase==='pet'))assert.ok(Number.isFinite(ball.x)&&Number.isFinite(ball.y),mode+' '+g.phase+': the ball is nowhere');
        if(ball&&g.phase==='pet'){done++;assert.ok(Math.hypot(ball.x-o.x,ball.y-o.y)>=12,mode+' '+seed+': under him');}
      }
    }
    assert.ok(done>0);
  }finally{globalThis.dispatchEvent=old;}
});
