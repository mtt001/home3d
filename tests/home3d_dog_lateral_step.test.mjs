import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
let three=false;
try { if(process.env.THREE_MODULE) {await import(process.env.THREE_MODULE);three=true;} } catch {}
const raw=readFileSync(new URL('../docs/model.json',import.meta.url),'utf8');
test('lateral travel is accompanied by steps',{skip:!three},t=>{
  let slide=0,step=0,exampleSlide=0,exampleStep=0;
  for(let seed=0;seed<40;seed++)for(const hour of [8,14,19]){
    const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed});
    b.setLivingRoom({hour,life:true,dogLife:true,dogPair:true,needs:true,owner:{x:700,y:340,yaw:0}});
    const old=b.poses.map(p=>({...p}));
    for(let tick=0;tick<2400;tick++){
      const ps=b.update(.1);
      for(let i=0;i<2;i++){
        const p=ps[i],q=old[i],dx=p.x-q.x,dy=p.y-q.y,d=Math.hypot(dx,dy);
        const lateral=d>0?Math.abs(-dx*Math.sin(p.heading)+dy*Math.cos(p.heading))/d:0;
        if(d>0&&d<30&&!p.sofa&&!q.sofa&&lateral>.7){
          if(p.speed<1)slide+=.1;else step+=.1;
          if(seed===7&&hour===14&&i===1){if(p.speed<1)exampleSlide+=.1;else exampleStep+=.1;}
        }
        Object.assign(q,p);
      }
    }
  }
  t.diagnostic(`lateral zero-speed ${slide.toFixed(1)} s, stepping ${step.toFixed(1)} s; seed 7 hour 14 dog 1 zero-speed ${exampleSlide.toFixed(1)} s, stepping ${exampleStep.toFixed(1)} s`);
  assert.ok(slide<30);
});
