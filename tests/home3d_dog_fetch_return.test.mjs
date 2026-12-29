import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
import {createDogPlay} from '../docs/dog_play.js';
let three=false;
try { if(process.env.THREE_MODULE) {await import(process.env.THREE_MODULE);three=true;} } catch {}
const raw=readFileSync(new URL('../docs/model.json',import.meta.url),'utf8');
test('every accepted fetch returns the ball',{skip:!three},()=>{
  let started=0,returned=0;
  for(let seed=0;seed<90;seed++){
    const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed}),g=createDogPlay();
    b.setLivingRoom({hour:14,life:true,dogLife:true,dogPair:true});
    for(let i=0;i<(5+seed*7%60)*25;i++)b.update(.04);
    const owner={x:760+seed%6*18,y:180+seed%7*26,yaw:seed%8*Math.PI/4};
    if(!g.start(b,owner,'fetch'))continue;
    started++;let given=false;
    for(let t=0;t<1500&&g.phase;t++){
      if(g.phase==='give')given=true;
      b.update(.04);g.tick(.04,b,owner,true);
    }
    if(given)returned++;
  }
  assert.equal(started,82);
  assert.equal(returned,started);
});
