import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { houseStation, allowed } from './life_house.js';
import { createNav } from './fpv_nav.js';
import { understand } from './companion.js';
import { createLife } from './owner_life.js';
import { houseLife } from './life_house_fx.js';
import { furnitureActions } from './home_menu.js';
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);

test('wiping is understood in Chinese and English and offered on the living table',()=>{
  for(const text of ['擦桌子','擦一下桌子','把桌子擦乾淨','擦客廳桌','wipe the table'])
    assert.deepEqual(understand(text).steps?.map(s=>s.kind),['wipe'],text);
  assert.ok(furnitureActions('客廳桌').includes('wipe'));
  assert.equal(understand('暫停').steps[0].kind,'stop');
  for(const h of [0,6,12,18,23])assert.ok(allowed('wipe',h));
});

test('two clear stations are reachable from the sofa, desk, bed, kitchen and living room',()=>{
  for(const [x,y] of [[896,163],[350,420],[250,300],[314,653],[700,300]]) {
    const from=nav.nearestFree({x,y}), s=houseStation('wipe',M.furniture,nav,from);
    assert.ok(s,JSON.stringify(from));assert.equal(s.stops.length,2);
    for(const stop of s.stops){assert.ok(nav.free(stop.end.x,stop.end.y));
      for(const p of stop.path)assert.ok(nav.free(p.x,p.y));}
  }
});

test('stop retains the pose for the straightening and stowing interval, then ends',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try {
    const s=houseStation('wipe',M.furniture,nav,{x:700,y:300});
    const life=createLife({host:{append(){},dataset:{}},begin:()=>structuredClone(s),stop(){}});
    for(const time of [0.1,.5,1.2,2,3,4,5,7,8.5,10]) {
      assert.ok(life.ask('wipe'));
      for(let f=0;f<Math.ceil(time*60);f++)life.tick(1/60,true,false);
      life.cancel();
      for(let f=0;f<300;f++)life.tick(1/60,true,false);
      assert.equal(life.scene,null);assert.equal(life.pose,null);
    }
  } finally {[globalThis.window,globalThis.document]=saved;}
});

test('both dogs are sent clear once and released when wiping stops',()=>{
  const s=houseStation('wipe',M.furniture,nav,{x:700,y:300});
  const moved=[],ended=[],owned=new Set();
  const brain={poses:[{id:'狗-1',x:700,y:300},{id:'狗-2',x:750,y:300}],guiding:false,
    isPlaying:()=>false,ownsMove:t=>owned.has(t),playMove(id,p,speed,t){owned.add(t);moved.push({id,p});return true;},
    playEnd:t=>ended.push(t)};
  const fx=houseLife({sound:{stop(){},motor(){}}});
  for(let i=0;i<30;i++)fx.tick(1/60,{...s,id:'wipe',weight:1},brain);
  assert.equal(moved.length,2);
  for(const {p} of moved)for(const stop of s.stops)assert.ok(Math.hypot(p.x-stop.end.x,p.y-stop.end.y)>100);
  fx.tick(1/60,null,brain);assert.equal(ended.length,2);
});

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the live rig and sculpted hands meet the wipe contact and clearance limits',{skip},()=>{
  const out=execFileSync(process.execPath,[fileURLToPath(new URL('../tools/life_wipe_probe.mjs',import.meta.url))],{encoding:'utf8'});
  const {ranges:r,maxima:m,counts:c}=JSON.parse(out.trim().split('\n').at(-1));
  assert.ok(c.contactFrames>0&&c.drawnVertices>0);assert.equal(c.stopCases,10);
  assert.ok(c.tipFrames>0&&c.allTipsCovered/c.tipFrames>=.95);
  const station=houseStation('wipe',M.furniture,nav,{x:700,y:300});
  const [a,b]=station.stops;
  assert.ok(Math.hypot(a.end.x-b.end.x,a.end.y-b.end.y)>=38);
  assert.ok(Math.abs(a.yaw-b.yaw)<Math.PI/6);
  assert.ok(m.contactSpeed<=60);
  for(const key of ['rightPalmGapToCloth','leftPalmAboveTable'])assert.ok(r[key][0]>=0&&r[key][1]<=1.5,key);
  assert.ok(r.drawnHandAboveTable[0]>=-.5);
  assert.ok(r.palmsApart[0]>=14,'the wiping hand reaches the hand he leans on');
  for(const key of ['rFlex','lFlex'])assert.ok(r[key][0]>=-75&&r[key][1]<=75,key);
  for(const key of ['rSide','lSide'])assert.ok(Math.max(...r[key].map(Math.abs))<=30,key);
  assert.ok(r.backDegrees[1]<=70);
  for(const [key,value] of Object.entries(m))if(key!=='contactSpeed')assert.ok(value<=8,key+' '+value);
  for(const key of ['forearmHits','drawnHandObstacleHits','clothObstacleHits','handTablePenetrations','bodyTableHits','bodyChairHits'])assert.equal(c[key],0,key);
});
