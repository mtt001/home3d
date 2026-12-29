import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from '../docs/dog_brain.js';
let three=false;
try { if(process.env.THREE_MODULE) {await import(process.env.THREE_MODULE);three=true;} } catch {}
const raw=readFileSync(new URL('../docs/model.json',import.meta.url),'utf8');
test('idle dogs share short, separate looks at the owner',{skip:!three},t=>{
  let eligible=0,looking=0,together=0;
  for(let seed=0;seed<40;seed++)for(const hour of [8,14,19]){
    const m=JSON.parse(raw),b=makeDogBrain(m,m.furniture,{seed});
    const owner={x:700+seed%5*12,y:280+seed%4*12,yaw:Math.PI/2};
    b.setLivingRoom({hour,life:true,dogLife:true,dogPair:false,owner});
    for(let t=0;t<1200;t++){
      const ps=b.update(.1);let n=0;
      for(const p of ps){
        if(!['stand','sit','idle'].includes(p.state)||p.speed>1||p.sofa||p.playMood||
          p.activity&&p.activity!=='gaze'||Math.hypot(p.x-owner.x,p.y-owner.y)>250)continue;
        eligible++;
        const f=p.focus,angle=Math.atan2(Math.sin(Math.atan2(owner.y-p.y,owner.x-p.x)-p.heading),
          Math.cos(Math.atan2(owner.y-p.y,owner.x-p.x)-p.heading));
        if(f&&f.height>=130&&Math.hypot(f.x-owner.x,f.y-owner.y)<1&&Math.abs(angle)<=Math.PI/3){
          looking++;n++;
        }
      }
      if(n>1)together++;
    }
  }
  t.diagnostic(`looking ${looking}/${eligible} samples, share ${(100*looking/eligible).toFixed(2)}%, simultaneous ${together}`);
  assert.ok(eligible>0);
  assert.ok(looking/eligible>=.25&&looking/eligible<=.45,`look share ${looking/eligible}`);
  assert.equal(together,0);
});
