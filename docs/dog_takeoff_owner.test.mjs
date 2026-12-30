import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';

test('a released sofa reservation cannot launch from the waiting spot',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture,{seed:37});
  b.setLivingRoom({hour:14,life:true,needs:true,dogLife:true,owner:{x:740,y:240,yaw:0}});
  let launches=0;
  for(let i=0;i<3000;i++)for(const p of b.update(.1)){
    if(p.sofa==='jump'&&p.surface&&p.bound){
      launches++;
      assert.ok(Math.hypot(p.surface.x-p.bound.x,p.surface.y-p.bound.y)<=150,'takeoff is beside the seat');
    }
  }
  assert.ok(launches>0,'the dog actually launches');
});
