import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWindowTogether,PLACES,STROKE} from './window_together.js';
import {windowGeometry,WINDOW_SPECS,windowMoves,approachPath} from './window_lean.js';
import {createNav} from './fpv_nav.js';
import {seatPose} from './fpv_seats.js';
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

test('New Year wakes unclaimed production daybed sleepers and walks them to the window',{skip},async()=>{
  const w=await world();
  w.brain.setLivingRoom({hour:23,tuckIn:true,life:true,dogLife:true,needs:true});
  run(w,'walk',1);
  assert.equal(ID.filter(id=>dog(w,id).sofa==='sleep').length,2);
  assert.equal(w.view.begin({newYearGather:true}),true);
  run(w,'look',45);
  for(const p of PLACES){
    const d=dog(w,p.id),to=g.plan(p.along,p.inset);
    assert.ok(Math.hypot(d.x-to.x,d.y-to.y)<12,p.id+' reached window');
  }
});

test('a command during daybed descent retains the dog',{skip},async()=>{
  const w=await world();
  w.brain.setLivingRoom({hour:23,tuckIn:true,life:true,dogLife:true,needs:true});
  run(w,'walk',1);
  w.view.begin({newYearGather:true});
  run(w,'look',.2);
  const command={};
  assert.equal(w.brain.playHold(ID[0],0,'stand',false,command),true);
  run(w,'look',20);
  assert.equal(w.brain.ownsMove(command),true);
});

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

test('the window is reachable from every seat, just up from it, and from the floor',()=>{
  const items=model.furniture.map(f=>({...f}));
  const aside=windowMoves(items,spec,g,()=>false);
  const moved=f=>{const m=aside.get(f.id);return m?{...f,angle:m.angle??f.angle,x:f.x+(m.dx||0),y:f.y+(m.dy||0)}:f;};
  const movedNav=createNav(model,()=>items.map(moved)),homeNav=createNav(model,()=>items);
  movedNav.refresh();homeNav.refresh();
  const goal=g.plan(spec.approach.along,spec.approach.inset);
  const seat=id=>seatPose(items.find(f=>f.id===id),0,0,{x:760,y:330});
  // 827,163 is where he stands up beside the daybed: pushing the armchair aside shuts him in there.
  const starts={'by the daybed':{x:827,y:163},daybed:seat('客廳-2'),armchair:seat('客廳-1'),
    'folding chair':seat('客廳-3'),floor:{x:760,y:330},dining:{x:700,y:520}};
  for(const [name,start] of Object.entries(starts)){
    const path=approachPath(movedNav,homeNav,start,goal,model);
    assert.ok(path,'no way from '+name);
    assert.ok(Math.hypot(path.at(-1).x-goal.x,path.at(-1).y-goal.y)<=45,name+' stops short');
  }
});

test('a dog put down in the nook by the daybed still comes to the window',{skip},async()=>{
  const w=await world();
  for(const [id,x,y] of [['狗-1',827,190],['狗-2',835,300]]){
    const t={};w.brain.playHold(id,0,'stand',false,t);w.brain.playCarry(t,{x,y});w.brain.playEnd(t);
  }
  w.view.begin();assert.equal(w.view.count,2);
  run(w,'walk',10);
  for(const p of PLACES){const d=dog(w,p.id),to=g.plan(p.along,p.inset);assert.ok(Math.hypot(d.x-to.x,d.y-to.y)<12,p.id+' at '+Math.round(d.x)+','+Math.round(d.y));}
});

test('a missing route never falls back to a straight walk through furniture',{skip},async()=>{
  const T=await import('file://'+process.env.HOME3D_THREE_MODULE);
  let straight=0;
  const brain={
    playPoint:p=>p,
    playEnter:()=>false,
    playGo:()=>{straight++;return true;}
  };
  const view=createWindowTogether({T,g,brain:()=>brain,groups:new Map(),cx:0,cy:0});
  assert.equal(view.begin(),false,'no dog has a safe route');
  assert.equal(straight,0,'no direct path through the chair');
});

test('composed window picture fits at 4:3 with clear dog sightlines',{skip},async()=>{
  const {CAMERA:c,OUT_OF_SHOT}=await import('./window_together.js');
  const T=await import('file://'+process.env.HOME3D_THREE_MODULE);
  const point=(a,i,h)=>{const p=g.plan(a,i);return new T.Vector3(p.x,h,p.y);};
  const cam=new T.PerspectiveCamera(45,4/3,1,5000);
  cam.position.copy(point(c.along,c.inset,c.height));
  cam.lookAt(point(c.target.along,c.target.inset,c.target.height));cam.updateMatrixWorld();
  const heads=PLACES.map(p=>point(p.along,p.inset,45));
  for(const p of [point(spec.lean.along,spec.lean.inset,155),...heads,point(146,0,135)]){
    const v=p.clone().project(cam);
    assert.ok(Math.abs(v.x)<=.84&&Math.abs(v.y)<=.84,'outside margin '+v.toArray());
  }
  function inside(p,f,margin=0){
    const a=f.angle||0,x=p.x-f.x,y=p.z-f.y;
    return Math.abs(x*Math.cos(a)+y*Math.sin(a))<f.w/2+margin&&
      Math.abs(-x*Math.sin(a)+y*Math.cos(a))<f.d/2+margin&&p.y<f.h;
  }
  // Beside him, not in his legs, and nothing in the shot between them and the camera.
  const him=point(spec.lean.along,spec.lean.inset,0);
  for(const head of heads){
    assert.ok(Math.hypot(head.x-him.x,head.z-him.z)>28,'dog in his legs');
    for(const f of model.furniture.filter(f=>f.visible!==false&&f.category!=='dog'&&f.h>0).filter(f=>!OUT_OF_SHOT.includes(f.id))){
      for(let i=0;i<=100;i++)assert.ok(!inside(cam.position.clone().lerp(head,i/100),f),'blocked by '+f.id);
      assert.ok(!inside(new T.Vector3(head.x,1,head.z),f,6),'dog place in '+f.id);
    }
  }
});

test('a game that lets go of the dogs just after the call does not lose them',{skip},async()=>{
  const w=await world();
  w.view.begin();run(w,'walk',.3);w.brain.playEnd();run(w,'walk',9);run(w,'look',4);
  for(const p of PLACES){const d=dog(w,p.id),at=g.plan(p.along,p.inset);assert.ok(Math.hypot(d.x-at.x,d.y-at.y)<15,p.id+' went elsewhere');}
});


test('standing gatherings seat both dogs without starting a stroke',{skip},async()=>{
  const w=await world();w.view.begin();
  for(let i=0;i<600;i++){
    const dt=1/30;w.tick('look',dt);
    w.gesture.reaches.length=0;
    w.view.update(0,{phase:'look'},w.gesture,w.him,{standOnly:true});
    assert.equal(w.gesture.bend,0);assert.equal(w.view.stroking,null);
  }
  for(const id of ID)assert.equal(dog(w,id).state,'sit');
});
