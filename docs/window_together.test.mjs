import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWindowTogether,PLACES,STROKE} from './window_together.js';
import {windowGeometry,WINDOW_SPECS} from './window_lean.js';
import {makeDogBrain} from './dog_brain.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const spec=WINDOW_SPECS['客廳臨街窗'],g=windowGeometry(model.openings.find(o=>o.name==='客廳臨街窗'),spec);
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const ID=['狗-1','狗-2'];
async function world(){
  const T=await import('file://'+process.env.HOME3D_THREE_MODULE);
  const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));brain.setLivingRoom({hour:10});
  const groups=new Map(ID.map(id=>[id,new T.Group()]));
  const view=createWindowTogether({T,g,brain:()=>brain,groups,cx:0,cy:0});
  const him=g.plan(spec.lean.along,spec.lean.inset),gesture={reaches:[],lean:0};
  const tick=(phase,dt=1/30)=>{
    brain.update(dt);
    for(const p of brain.poses)groups.get(p.id).position.set(p.x,0,p.y);
    gesture.reaches.length=0;view.tick(dt);view.update(dt,{phase},gesture,him);
  };
  tick('walk');
  return {brain,view,him,gesture,tick};
}
const run=(w,phase,s,each)=>{for(let i=0;i<s*30;i++){w.tick(phase);each?.();}};
const dog=(w,id)=>w.brain.poses.find(p=>p.id===id);

test('both dogs sit at his sides looking out, and he strokes each in turn',{skip},async()=>{
  const w=await world();
  assert.equal(w.view.begin(),true);assert.equal(w.view.count,2);
  run(w,'walk',8);
  run(w,'look',1);
  for(const p of PLACES){
    const d=dog(w,p.id),to=g.plan(p.along,p.inset);
    assert.ok(Math.hypot(d.x-to.x,d.y-to.y)<12,p.id+' at '+Math.round(d.x)+','+Math.round(d.y));
    assert.equal(d.state,'sit');
    const out=Math.atan2(-g.ny,-g.nx);
    assert.ok(Math.abs(Math.atan2(Math.sin(d.heading-out),Math.cos(d.heading-out)))<.2,'looks out of the window');
    assert.ok(Math.hypot(d.x-w.him.x,d.y-w.him.y)<50,'at his side');
  }
  const stroked=new Set();let last=w.gesture.bend||0,jump=0;
  run(w,'look',(STROKE.every+STROKE.time)*2+2,()=>{
    if(w.view.stroking)stroked.add(w.view.stroking);
    const b=w.gesture.bend||0;jump=Math.max(jump,Math.abs(b-last));last=b;
  });
  assert.deepEqual([...stroked].sort(),ID);
  assert.ok(jump<.11,'no jump in the crouch: '+jump);
});

test('cancel at five moments hands both dogs back on open floor',{skip},async()=>{
  for(const [phase,s,now] of [['walk',.2,true],['walk',2,false],['walk',8,true],['look',1,false],['look',5,false],['look',5,true]]){
    const w=await world();w.view.begin();run(w,phase,s);
    w.view.end(now);run(w,'idle',9);
    assert.equal(w.view.count+w.view.leaving,0);
    for(const id of ID){
      const d=dog(w,id),q=w.brain.playPoint(d);
      assert.ok(!w.brain.isPlaying(id),id+' still held after '+phase+' '+s);
      assert.ok(Math.hypot(d.x-q.x,d.y-q.y)<30,id+' off the floor at '+Math.round(d.x)+','+Math.round(d.y));
    }
  }
});
