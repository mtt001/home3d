import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createNav, TRASH_BIN } from './fpv_nav.js';
import { houseStation, allowed } from './life_house.js';
import { createLife, storyAt, direct, station } from './owner_life.js';
import { createWander } from './owner_wander.js';
import { applyKitchenPhoto } from './kitchen_photo.js';
import { createPartitions } from './camera_occlusion.js';
import { counterShot, createOperator, prepareFilm } from './life_camera.js';
import { match } from './voice_match.js';
import { understand } from './companion.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(model,()=>model.furniture);
const starts=[[896,163],[776,600],[400,320],[314,653]];

test('trash commands, reports and refusals',()=>{
  for(const text of ['倒垃圾','去倒垃圾','幫我倒一下垃圾','把垃圾拿去','把垃圾拿去倒掉','把垃圾拿去丟','垃圾拿去倒','把垃圾倒掉','丟垃圾','take out the trash','take the rubbish out'])
    assert.deepEqual(understand(text).steps?.map(s=>s.kind),['trash'],text);
  for(const text of ['垃圾倒好了','倒垃圾了','垃圾丟掉了','倒完垃圾了','不要倒垃圾','別倒垃圾'])
    assert.ok(!understand(text).steps?.some(s=>s.kind==='trash'),text);
  assert.deepEqual(understand('垃圾倒好了，然後喝水').steps?.map(s=>s.kind),['drink']);
  const voice=text=>match([text],understand).result?.steps?.map(step=>step.kind);
  for(const text of ['幫我倒一下垃圾','該倒垃圾了','把垃圾拿去丟掉'])assert.deepEqual(voice(text),['trash']);
  for(const text of ['我倒垃圾了','不要倒垃圾','垃圾倒好了'])assert.ok(!voice(text)?.includes('trash'));
  for(const text of ['停止','暫停'])assert.deepEqual(voice(text),['stop']);
  for(const h of [0,6,18,20,23])assert.equal(allowed('trash',h),h>=18&&h<21);
});

test('bin and entry are reachable on the actual floor from four starts',()=>{
  assert.equal(nav.free(TRASH_BIN.x,TRASH_BIN.y),false);
  for(const [x,y] of starts){
    const from=nav.nearestFree({x,y}), s=houseStation('trash',model.furniture,nav,from);
    assert.ok(s,JSON.stringify(from));assert.deepEqual(s.stops.map(s=>s.kind),['lift','deposit','line']);
    assert.deepEqual(s.stops.map(s=>s.at),[0,8,11]);
    let p=from;
    for(const stop of s.stops){
      for(const q of stop.path){assert.ok(nav.free(q.x,q.y));p=q;}
      assert.ok(nav.free(stop.end.x,stop.end.y));
    }
  }
  const dog={x:500,y:400,state:'down',activity:'sleep'};
  const s=houseStation('trash',model.furniture,nav,{x:700,y:300},{dogs:[dog]});
  assert.ok(s);for(const stop of s.stops)for(const p of stop.path)assert.ok(Math.hypot(p.x-dog.x,p.y-dog.y)>=42);
});

test('furnished kitchen routes and entry camera keep the cabinet out of the foreground',()=>{
  const home=structuredClone(model);
  applyKitchenPhoto(home.furniture);
  const map=createNav(home,()=>home.furniture);
  const bed=home.furniture.find(i=>i.id==='和室-4');
  const points=['tv','desk','cook'].map(id=>station(id,home.furniture,map,map.spawn()).end);
  points.push(map.nearestFree({x:bed.x+bed.w/2+20,y:bed.y}));
  for(const point of points)assert.equal(station('trash',home.furniture,map,point).stops.length,3);
  const scene=station('trash',home.furniture,map,points[0]), entry=scene.stops[1];
  const view={dx:0,dz:140,y:150,targetY:85};
  const shot=t=>direct(view,entry.end,home.walls,{...scene,yaw:entry.yaw,leg:1,t,weight:1});
  const lens=shot(9);
  assert.deepEqual(lens,shot(10));
  const cabinet=home.furniture.find(i=>i.id==='玄關-4');
  assert.ok(entry.end.x+lens.dx>cabinet.x+cabinet.d/2);
  assert.ok(lens.dz<-130);
});

test('trash holds a clear fixed shot from arrival through each visit',()=>{
  const home=structuredClone(model);applyKitchenPhoto(home.furniture);
  const map=createNav(home,()=>home.furniture), between=createPartitions(home);
  const scene=station('trash',home.furniture,map,map.nearestFree({x:314,y:653}));
  const op=createOperator({boxes:()=>[],between}), frame={others:[]};
  const camera={position:{x:0,y:150,z:0},fov:73,zoom:1,aspect:1.39};
  for(let leg=0;leg<3;leg++){
    const stop=scene.stops[leg], pose={...scene,id:'trash',leg,yaw:stop.yaw};
    const fixed=counterShot(pose), e=fixed.eye, a=fixed.aim;
    assert.ok(Math.abs(Math.hypot(e.x-stop.end.x,e.z-stop.end.y)-170)<1e-6);
    assert.equal(between(e.x,e.y,e.z,stop.end.x,stop.end.y),0);
    assert.equal(between.contains(e.x,e.y,e.z),false);
    const eye=[e.x,e.y,e.z], aim=[a.x,a.y,a.z];
    const forward=aim.map((x,i)=>x-eye[i]), len=Math.hypot(...forward);
    const f=forward.map(x=>x/len), up=[-f[0]*f[1],1-f[1]*f[1],-f[2]*f[1]];
    const dot=(x,y)=>x.reduce((n,v,i)=>n+v*y[i],0);
    for(const point of [[stop.spot.x,0,stop.spot.y],[stop.end.x,160,stop.end.y]]){
      const d=point.map((x,i)=>x-eye[i]);
      const y=dot(d,up)/Math.hypot(up[0],up[1],up[2])/(dot(d,f)*Math.tan(73*Math.PI/360));
      assert.ok(y>=-.5&&y<=.95,JSON.stringify({leg,y}));
    }
    for(let i=0;i<30;i++){
      pose.t=(stop.at||0)+i/30;
      prepareFilm(frame,1/60,{x:stop.end.x,z:stop.end.y},false,false,pose,stop.yaw,[],0,0,camera,
        {x:0,y:100,z:0},{matches:false},true,false,false);
      op.tick(frame);
      for(const k of ['x','y','z']){
        assert.ok(Math.abs(op.shot.eye[k]-e[k])<1e-6);
        assert.ok(Math.abs(op.shot.aim[k]-a[k])<1e-6);
      }
    }
  }
});

test('manual completion prevents the scheduled trip that evening',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    let now=Date.UTC(2027,0,2,11,50), starts=0;
    const life=createLife({host:{append(){},dataset:{}},clock:()=>now,select:storyAt,
      begin(id){if(id==='trash')starts++;return {id,lasts:16,path:[],end:{x:0,y:0},yaw:0,stops:[]};},stop(){}});
    assert.ok(life.ask('trash'));
    for(let i=0;i<1200;i++){life.tick(1/60,true,false);now+=1000/60;}
    assert.equal(starts,1);
    now=Date.UTC(2027,0,2,11,55);
    assert.equal(storyAt(now)[1],'trash');
    for(let i=0;i<1200;i++){life.tick(1/60,true,false);now+=1000/60;}
    assert.equal(starts,1,'scheduled scene must not repeat after manual completion');
    now=Date.UTC(2027,0,3,11,54);
    for(let i=0;i<1200;i++)life.tick(1/60,true,false);
    for(let i=0;i<2400;i++)life.tick(1/60,true,false);
    assert.equal(starts,2,'next day runs exactly once');
    assert.equal(storyAt(Date.UTC(2027,0,3,12))[1],'tv');
    assert.ok(life.ask('tv'));
  }finally{[globalThis.window,globalThis.document]=saved;}
});

test('the evening wander offers trash only after a completed meal and once per day',()=>{
  let now=Date.UTC(2027,0,2,12,10), seed=8;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const w=createWander({select:()=>[0,'read','Reading'],clock:()=>now,random});
  w.begin();w.done('eat');
  let n=0,prev=w.item;
  for(let i=0;i<600;i++){
    w.tick(20,{ready:true,doing:true});now+=20000;
    if(w.item!==prev&&w.item?.id==='trash'){n++;w.done('trash');}
    prev=w.item;
  }
  assert.equal(n,1);
});

test('real rig, sculpted hands and interruption probe',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},()=>{
  const out=execFileSync(process.execPath,[fileURLToPath(new URL('../tools/life_trash_probe.mjs',import.meta.url))],{encoding:'utf8'});
  const r=JSON.parse(out.trim().split('\n').at(-1));
  assert.equal(r.starts,4);assert.equal(r.arrivals,4);assert.equal(r.stops,12);assert.ok(r.frames>0);
  assert.equal(r.furnishedArrivals,4);
  assert.ok(r.maxHandStep<=8,JSON.stringify(r));
  assert.ok(r.maxFlex<=75.01&&r.maxSide<=30.01,JSON.stringify(r));
  assert.ok(r.contactFrames>0&&r.maxGap<=1.5&&r.minGap>=-.5,JSON.stringify(r));
  assert.ok(r.lidFrames>0&&r.lidMaxGap<=1.5&&r.lidMinGap>=-.5,JSON.stringify(r));
  assert.ok(r.closeFrames>0&&r.closeMaxGap<=1.5&&r.closeMinGap>=-.5,JSON.stringify(r));
  assert.equal(r.binBodyHits+r.binHandShellHits+r.bagBodyHits,0,JSON.stringify(r));
  assert.ok(r.plantedFrames>0&&r.plantedStep<.2,JSON.stringify(r));
  assert.equal(r.bagAfterStop,0);
  assert.equal(r.rimViolations,0);
  assert.ok(r.minExitBottom>=44&&r.walkSwing>0,JSON.stringify(r));
  assert.ok(Number.isFinite(r.settledFootDrift)&&r.settledFootDrift<=r.maxFootDrift,JSON.stringify(r));
  assert.ok(r.trunkArmMax<=20&&r.carryArmMax<=20&&r.fistBendMin>=110&&r.palmAngleMax<=50,JSON.stringify(r));
  assert.ok(r.knotFrames>0&&r.knotTipMax<=2&&r.knotOpposed===r.knotFrames,JSON.stringify(r));
  assert.ok(r.carryStopStep<=r.normalStopStep,JSON.stringify(r));
});
