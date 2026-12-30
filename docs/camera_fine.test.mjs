import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import * as glide from './camera_glide.js';
import {createSightline} from './camera_occlusion.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
for(const fps of [30,60]){
  test(`grazing a third wall holds the clear state at ${fps} fps`,{skip:!three},async()=>{
    const T=await import(pathToFileURL(three).href);
    const camera=new T.PerspectiveCamera();camera.position.set(0,150,200);
    const feet=new T.Vector3(0,0,-200);
    const walls=[100,0,-100].map(z=>{
      const m=new T.Mesh(new T.BoxGeometry(200,260,8),new T.MeshBasicMaterial());
      m.position.set(0,130,z);m.userData.h=260;m.updateMatrixWorld();return m;
    });
    const sight=createSightline(T,camera);
    let reversals=0,previous=false;
    for(let i=0;i<7*fps;i++){
      const third=i%(fps*.7)<fps*.35;
      sight.update(third?walls:walls.slice(0,2),feet,{dt:1/fps,refresh:true});
      const clear=walls[0].material.opacity<.12;
      if(i&&clear!==previous)reversals++;
      previous=clear;
    }
    sight.restore();assert.ok(reversals<=2,String(reversals));
  });
  test(`close head bob is damped at ${fps} fps`,()=>{
    const k=glide.createHeadKeeper(),eye={x:0,y:150,z:0};
    let low=Infinity,high=-Infinity;
    for(let i=0;i<5*fps;i++){
      const aim={x:0,y:100,z:100},crown={x:0,y:180+Math.sin(i/fps*4*Math.PI),z:100};
      k.keep(1/fps,eye,aim,crown,Math.tan(73*Math.PI/360),4/3);
      const p=Math.atan2(aim.y-eye.y,100)*180/Math.PI;
      if(i>=3*fps){low=Math.min(low,p);high=Math.max(high,p);}
    }
    assert.ok(high-low<.5,String(high-low));
  });
}
test('manual handover retains the displayed correction',()=>{
  const h=glide.createViewHandoff(),e={x:0,y:0,z:0},base={x:0,y:0,z:100};
  h.apply(1/30,e,base,{x:0,y:10,z:100},false);
  const draw={...base};h.apply(1/30,e,base,draw,true);
  assert.ok(Math.abs(Math.atan2(draw.y,draw.z)-Math.atan2(10,100))<1e-8);
});

test('only the family view is held by the wall-aware limiter: the follow boom may cross inner walls',()=>{
  const page=readFileSync(new URL('./fpv.js',import.meta.url),'utf8');
  const calls=page.split('\n').filter(line=>line.includes('familySubjects?.limit('));
  assert.equal(calls.length,1);
  assert.match(calls[0],/if\(family\.on&&!shot&&!opens&&!lensState\.cut&&!steering&&!hold\)/);
});
