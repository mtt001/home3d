import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDogBrain} from './dog_brain.js';
import {advanceToy,obstacles,tension,game} from './dog_toys.js';
import {keepChance} from './dog_traits.js';

const points=[[0,0],[600,0],[600,600],[0,600]];
const walls=points.map(([x0,y0],i)=>({x0,y0,x1:points[(i+1)%4][0],y1:points[(i+1)%4][1],t:4}));
const owner={x:300,y:460,yaw:0};
function simulate(kind,roll){
  const dogs=[{id:'狗-1',category:'dog',x:210,y:270},{id:'狗-2',category:'dog',x:480,y:390}];
  const brain=makeDogBrain({walls,rooms:[{name:'客廳',points}]},dogs);
  const g=game(brain,()=>roll);
  const frames=[];
  g.start(kind,owner);
  for(let i=0;i<600&&g.phase;i++){
    const poses=brain.update(1/30);
    g.tick(1/30,owner,{x:325,y:450,h:90},id=>{
      const p=poses.find(p=>p.id===id);
      return {x:p.x+27*Math.cos(p.heading),y:p.y+27*Math.sin(p.heading),h:28};
    },.9);
    frames.push({phase:g.phase,force:g.force,carrier:g.carrier,poses:structuredClone(poses),toy:{...g.toy}});
  }
  return {frames,g};
}
test('ball and rope dissipate energy without tunnelling through thin walls',()=>{
  for(const kind of ['rope','ball']){
    const boxes=obstacles({walls});
    const p={kind,x:40,y:33,h:100,vx:950,vy:803,vh:90};
    const energy=()=>981*p.h+(p.vx**2+p.vy**2+p.vh**2)/2;
    const initial=energy();
    for(let i=0;i<120;i++){
      advanceToy(p,boxes,.1);
      assert.ok(p.x>5&&p.y>5&&p.x<595&&p.y<595&&p.h>=3.4);
      assert.ok(energy()<initial);
    }
    assert.ok(energy()<4100);
  }
});
test('rotated cabinet deflects a low ball',()=>{
  const p={x:70,y:100,h:8,vx:190,vy:0,vh:0};
  advanceToy(p,obstacles({active:[{x:100,y:100,w:6,d:100,h:40,angle:.45}]}),.2);
  assert.ok(p.vx<0&&p.vy<0);
});
test('fetch returns, keep-away ends, a close rival can steal',()=>{
  const normal=simulate('ball',.99);
  assert.ok(normal.g.fetched&&!normal.g.phase);
  assert.ok(!normal.frames.some(f=>f.phase==='keep'));
  const playful=simulate('ball',0);
  assert.ok(playful.frames.some(f=>f.phase==='keep'));
  assert.ok(playful.g.fetched);
  assert.equal(new Set(playful.frames.map(f=>f.carrier).filter(Boolean)).size,2);
});
test('personality rates are distinct and bounded',()=>{
  assert.ok(Math.abs(keepChance('狗-1')-.34)<.01);
  assert.ok(Math.abs(keepChance('狗-2')-.146)<.01);
});
test('tug stays bounded even on a sudden yank and releases',()=>{
  assert.equal(tension(1200,2000),26);assert.equal(tension(0,-2000),0);
  const {g,frames}=simulate('rope',.9);
  assert.ok(!g.phase&&frames.some(f=>f.force>0));
  assert.ok(frames.every(f=>f.force>=0&&f.force<=26));
});

test('actual furnished lounge returns throws aimed in four directions',async()=>{
  const {readFileSync}=await import('node:fs');
  for(const yaw of [0,1.57,3.14,-1.57]){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const brain=makeDogBrain(m,m.furniture),home={x:800,y:325,yaw};
    brain.setLivingRoom({life:true,hour:14,owner:home});
    const g=game(brain,()=>.99);
    assert.ok(g.start('ball',home));
    for(let i=0;i<400&&!g.fetched;i++){
      brain.update(.033);
      g.tick(.033,home,home,id=>({...brain.poses.find(d=>d.id===id),h:25}));
    }
    assert.ok(g.fetched,'return from heading '+yaw);
  }
});

test('a throw interrupted by a workout clears toy commands before the first exercise step',()=>{
  const dogs=[{id:'狗-1',category:'dog',x:160,y:360},{id:'狗-2',category:'dog',x:440,y:360}];
  const brain=makeDogBrain({walls,rooms:[{name:'客廳',points}]},dogs);
  const g=game(brain);
  g.start('ball',owner);
  brain.update(.05);
  g.stop();
  brain.setLivingRoom({life:true,needs:true,workout:()=>({...owner,active:true,move:'pushup'})});
  for(let i=0;i<100;i++)for(const d of brain.update(.05)){
    assert.ok(d.workout&&!brain.isPlaying(d.id));
    assert.ok(Math.abs(d.x-300)>65||d.y<260||d.y>510);
  }
});
