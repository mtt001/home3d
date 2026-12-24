import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openingShot} from './opening_shot.js';
test('the opening shot stays in the free middle of the living room and moves slowly',()=>{
  const items=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))).furniture.filter(f=>f.category!=='dog'&&(f.elev||0)<170);
  let last;
  for(let t=0;t<60;t+=.1){
    const {eye,aim}=openingShot(t,{eye:{},aim:{}});
    assert.ok(eye.z>120&&eye.z<160);
    for(const f of items){
      if((f.elev||0)+f.h<eye.z-12)continue;
      const a=f.angle||0,dx=eye.x-f.x,dy=eye.y-f.y,u=Math.abs(dx*Math.cos(a)+dy*Math.sin(a))-f.w/2,v=Math.abs(-dx*Math.sin(a)+dy*Math.cos(a))-f.d/2;
      assert.ok(Math.hypot(Math.max(0,u),Math.max(0,v))>10,`${t.toFixed(1)} s: ${f.name}`);
    }
    if(last)assert.ok(Math.hypot(eye.x-last.x,eye.y-last.y,eye.z-last.z)<1,'under 10 cm/s');
    last={...eye};
    assert.ok(Math.hypot(eye.x-aim.x,eye.y-aim.y)>170);
  }
});
