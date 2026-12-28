// The four faults of the B4 review: the whole morning on the normal page, drinking the brewed mug,
// the parked pieces after leaving for the overview, and stopping early.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {station,fadeOut,createLife,storyAt} from './owner_life.js';
import {BREW_STOW as STOW} from './life_brew_schedule.js';
import {createWander} from './owner_wander.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {finishCoffee,exitPace,exitSeconds} from './life_saucer.js';
import {coffeeCorner} from './kitchen_coffee.js';
import {setKitchenActivity,setBrewOnPlate,setBrewServed} from './kitchen_static.js';
import {createHomePerformance} from './world/home_performance.js';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const at=Date.parse('2026-12-27T06:14:00+08:00');

// The page as it opens: wander on, the real timetable, one stored memory across reloads.
function page(store,from){
  const on={};
  globalThis.window={addEventListener:(k,f)=>on[k]=f,localStorage:store};
  globalThis.document={createElement:()=>({style:{}})};
  let now=from;
  const wander=createWander({select:storyAt,clock:()=>now,random:()=>0});
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>now,wander,stop(){},
    begin:(id,options)=>({id,...options,...(id==='brew'?{lasts:44}:{})})});
  const seen=[];
  life.open();
  return {on,seen,life,wander,run(seconds){
    for(let i=0;i<seconds*10;i++){
      now+=100;life.tick(.1,true,false);wander.tick(.1,{ready:false,doing:!!life.activity});
      const a=life.activity;
      if(a&&(seen.at(-1)?.id!==a.id||!!seen.at(-1).fromBrew!==!!a.fromBrew))seen.push({id:a.id,fromBrew:a.fromBrew,at:now});
    }
  }};
}
const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};

test('normal page: brew, straight into that mug, wander goes on, once a day even after a reload',()=>{
  const store=memory(),first=page(store,at);
  first.run(420);
  const i=first.seen.findIndex(s=>s.id==='brew');
  assert.ok(i>=0,JSON.stringify(first.seen));
  const [brew,drink]=first.seen.slice(i);
  assert.deepEqual([drink?.id,drink?.fromBrew],['coffee',true],JSON.stringify(first.seen));
  assert.ok(drink.at-brew.at<50000,'drinking starts '+(drink.at-brew.at)/1000+' s after the brew began');
  assert.ok(first.wander.on);
  assert.ok(first.seen.length>i+2,'wander goes on: '+JSON.stringify(first.seen));
  const again=page(store,at+6*60000);
  again.run(600);
  assert.ok(again.seen.every(s=>s.id!=='brew'),JSON.stringify(again.seen));
});

test('normal page: an interrupted brew is not started again, also after a reload',()=>{
  const store=memory(),first=page(store,at);
  for(let i=0;i<300&&first.life.activity?.id!=='brew';i++)first.run(1);
  first.run(10);
  first.on.pointerdown({type:'pointerdown',target:{closest:()=>null}});
  first.run(300);
  assert.equal(first.seen.filter(s=>s.id==='brew').length,1,JSON.stringify(first.seen));
  const again=page(store,at+5*60000);
  again.run(600);
  assert.ok(again.seen.every(s=>s.id!=='brew'),JSON.stringify(again.seen));
});

test('parked pieces that change stay out of the static batches',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  setKitchenActivity(null);
  const scene=new T.Scene(),furniture=new T.Group(),empty=new T.Group();
  furniture.add(coffeeCorner(T));scene.add(furniture,empty);
  // As the morning leaves it: the used filter out, coffee in the beaker and in the mug.
  setBrewOnPlate(true);setBrewServed(1);setKitchenActivity('coffee');
  createHomePerformance({THREE:T,scene,homeObjects:[furniture],openRoot:empty,lowerFloors:new T.Group(),furnitureRoot:furniture}).setWorld(true);
  const baked=new Set();
  scene.getObjectByName('Home render batches').children.forEach(b=>b.userData.members.forEach(m=>{
    for(let o=m;o;o=o.parent)if(/^(parked-|brew-)/.test(o.name))baked.add(o.name);
  }));
  assert.deepEqual([...baked],[]);
  setKitchenActivity('brew');
  for(const name of ['parked-wet-filter','parked-beaker-coffee','parked-brew-cup-fill']){
    const o=furniture.getObjectByName(name);
    let shown=true;for(let p=o;p;p=p.parent)shown&&=p.visible;
    assert.equal(shown,false,name);
  }
  setKitchenActivity(null);
});

test('rig: drinking the brewed mug touches nothing, and stopping at any time never jumps',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {sculptedHands}=await import('../tools/hands_fixture.mjs');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(model.furniture);
  const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
  const coffee=station('coffee',model.furniture,nav,spot.end,{fromBrew:true});
  const {avatar,THREE:T,bone}=await load(),root=avatar.root;
  const hands=await sculptedHands(T,root);
  const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  const meshes=[];
  root.traverse(m=>{
   if(!m.isSkinnedMesh)return;
   const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight,idx=[];
   for(let i=0;i<si.count;i++){
    let b=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,b))b=j;
    const name=m.skeleton.bones[si.getComponent(i,b)].name;
    if(!/thumb|index|middle|ring|pinky|finger|fseg|palm|wrist|hand|forearm|lowerarm|sleeve-elbow/i.test(name))continue;
    idx.push([i,/(?:l$|-l(?:-|$))/i.test(name)?'L':'R']);
   }
   if(idx.length)meshes.push({m,idx});
  });
  const BONES=['upperarml','upperarmr','lowerarml','lowerarmr','palml','palmr'];
  const v=new T.Vector3();
  function run(life,dt){avatar.update({x:life.end.x,z:life.end.y,yaw:life.yaw,visible:true,dt,life});hands.update(life,dt,life.t===0);root.updateMatrixWorld(true);}
  function rest(){for(let f=0;f<30;f++){avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/30,life:null});}root.updateMatrixWorld(true);}
  const points=()=>Object.fromEntries(BONES.map(n=>[n,bone(n).getWorldPosition(new T.Vector3())]));
  // biggest jump of a shoulder/elbow/wrist per 1/60 s from the stop to the released pose
  function release(id,stop){
   const life={...(id==='brew'?spot:coffee),id,fromBrew:id==='coffee',choreography:true};
   rest();
   const dt=1/30;
   for(let f=0;f<=Math.round(stop*30);f++){life.t=f/30;life.weight=ease(1.6*life.t);run(life,dt);}
   let prev=points(),peak={d:0},k=0;
   const step=(label)=>{const now=points();for(const n of BONES){const d=now[n].distanceTo(prev[n]);if(d>peak.d)peak={d:+d.toFixed(2),n,at:label,k};}prev=now;k++;};
   if(id==='coffee'){
    const x=life.coffeeExit=finishCoffee(life);
    assert.ok(exitSeconds(life)<3.6,'he keeps a new request waiting '+exitSeconds(life)+' s');
    while(x.remaining>0){x.remaining=Math.max(0,x.remaining-exitPace(life)/60);life.t=x.end-x.direction*x.remaining;run(life,1/60);step('sip');}
   }
   if(id==='brew'&&stop<44){
    // What he holds stays at his palm until it stands in its place again.
    const things=['jar','dose','cone','beaker'].map(n=>root.getObjectByName('life-brew-'+n)).concat(root.getObjectByName('life-kettle'));
    const near=()=>things.map(o=>{const p=o.getWorldPosition(new T.Vector3());return {p,d:Math.min(...['palml','palmr'].map(n=>bone(n).getWorldPosition(new T.Vector3()).distanceTo(p)))};});
    let was=near();
    for(life.stow=0;life.stow<STOW;){
     life.stow=Math.min(STOW,life.stow+1/60);run(life,1/60);step('stow '+life.stow.toFixed(2));
     const is=near();
     is.forEach((o,n)=>{if(o.p.distanceTo(was[n].p)>.12)assert.ok(o.d<23,things[n].name+' moves '+o.d.toFixed(1)+' cm from his palms, stopped at '+stop);});
     was=is;
    }
   }
   let fade=Math.min(1,1.6*stop);
   while(fade>0){fade=Math.max(0,fade-fadeOut(life)/60);life.weight=ease(fade);
    if(fade>0){run(life,1/60);step('fade '+life.weight.toFixed(3));}}
   // the pose is gone: the next frame is the idle one
   avatar.update({x:life.end.x,z:life.end.y,yaw:life.yaw,visible:true,dt:1/60,life:null});hands.update(null,1/60,false);root.updateMatrixWorld(true);step('gone');
   return peak;
  }
  const a=spot.anchor.angle||0,c=Math.cos(a),s=Math.sin(a);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const solids={
   cone:q=>{const y=q.y-.6;return Math.min(2+3.7*clamp((y-1.15)/9.5)-Math.hypot(q.x,q.z+22),10.65-y,y)},
   jar:q=>Math.min(3-Math.hypot(q.x-6,q.z+14),11-q.y,q.y),
   beaker:q=>Math.min(4.2-Math.hypot(q.x+12,q.z+3),13-q.y,q.y),
   counter:q=>Math.min(-q.y,30-Math.abs(q.z),19-Math.abs(q.x)),
  };
  // deepest hand/forearm vertex inside each thing while he drinks the brewed mug
  function drinkDepth(seconds=20,fps=30){
   const life={...coffee,id:'coffee',fromBrew:true,choreography:true},peak={};
   rest();
   for(let f=0;f<=seconds*fps;f++){
    life.t=f/fps;life.weight=ease(1.6*life.t);run(life,1/fps);
    for(const {m,idx} of meshes)for(const [i,side] of idx){
     m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
     const dx=v.x-spot.anchor.x,dz=v.z-spot.anchor.y;
     const q={x:dx*c-dz*s,z:dx*s+dz*c,y:v.y-spot.height};
     for(const [name,fn] of Object.entries(solids)){const d=fn(q),key=side+'>'+name;if(d>0&&(!peak[key]||d>peak[key].d))peak[key]={d:+d.toFixed(2),t:+life.t.toFixed(2)};}
    }
   }
   return peak;
  }
  assert.deepEqual(Object.fromEntries(Object.entries(drinkDepth()).filter(([,p])=>p.d>1)),{},'deeper than 1 cm while drinking');
  for(const [id,stops] of [['brew',[.3,1,2.9,5,7.3,10,12.5,13.2,16,18.2,21,24,27.5,30.1,33,36.7,39,41.5,43,44]],['coffee',[.3,1.6,2.4,2.75,3.5,5,6.2,9,12.75,15]]])
    for(const stop of stops){const p=release(id,stop);assert.ok(p.d<=2.5,id+' stopped at '+stop+' '+JSON.stringify(p));}
});
