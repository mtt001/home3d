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
  for(const text of ['擦桌子','擦一下桌子','把桌子擦乾淨','擦客廳桌','wipe the table','把桌子擦一擦','桌子擦乾淨','桌子擦一下','桌子擦一擦','抹桌子','抹一下桌子','wipe table','wipe the table down'])
    assert.deepEqual(understand(text).steps?.map(s=>s.kind),['wipe'],text);
  assert.ok(furnitureActions('客廳桌').includes('wipe'));
  for(const [text,kind] of [['洗碗','wash'],['擦腳','wipe'],['擦汗','towel'],['整理客廳','tidy'],
    ['瑪吉','call'],['莎拉','call'],['停止','stop'],['pause','stop']])
    assert.equal(understand(text).steps?.[0]?.kind,kind,text);
  for(const text of ['擦餐桌','擦書桌','不要擦桌子'])assert.notEqual(understand(text).steps?.[0]?.kind,'wipe',text);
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

test('a wipe leaves a sleeping dog alone while sending the awake dog clear on departure',()=>{
  const moved=[];
  const brain={poses:[{id:'狗-1',state:'down',sofa:'sleep'},{id:'狗-2',state:'stand'}],guiding:false,
    isPlaying:()=>false,ownsMove:()=>true,playMove(id){moved.push(id);return true;},playEnd(){}};
  const fx=houseLife({sound:{stop(){},motor(){}}});
  fx.tick(1/60,null,brain,houseStation('wipe',M.furniture,nav,{x:700,y:300}));
  assert.deepEqual(moved,['狗-2']);
  fx.tick(1/60,null,brain,null);
});

test('on his way to the table the dogs are already sent clear of both places',()=>{
  const s=houseStation('wipe',M.furniture,nav,{x:700,y:300}),sent=[];
  const brain={poses:[{id:'狗-1',x:700,y:300},{id:'狗-2',x:750,y:300}],guiding:false,
    isPlaying:()=>false,ownsMove:()=>true,playMove(id,p){sent.push(p);return true;},playEnd(){}};
  const fx=houseLife({sound:{stop(){},motor(){}}});
  for(let i=0;i<30;i++)fx.tick(1/60,null,brain,s);
  for(let i=0;i<30;i++)fx.tick(1/60,{...s,id:'wipe',weight:1},brain,s);
  assert.equal(sent.length,2);
  for(const p of sent)for(const stop of s.stops)assert.ok(Math.hypot(p.x-stop.end.x,p.y-stop.end.y)>200,JSON.stringify(p));
});

test('asked for while he vacuums, the motor stops as he leaves for the table',()=>{
  const s=houseStation('wipe',M.furniture,nav,{x:700,y:300}),v=houseStation('vacuum',M.furniture,nav,{x:700,y:300});
  assert.ok(v);
  const brain={poses:[],guiding:false,isPlaying:()=>false,ownsMove:()=>false,playMove:()=>false,playEnd(){}};
  let on=false;const fx=houseLife({sound:{stop(){on=false;},motor(x){on=x;}}});
  const at=v.stops[1].at;
  for(let t=0;t<6&&!on;t+=.1)fx.tick(.1,{...v,id:'vacuum',weight:1,leg:1,t:at+t},brain);
  assert.ok(on,'the motor runs');
  fx.tick(.1,{...v,id:'vacuum',weight:.9,leg:1,t:at+3},brain,s);assert.equal(on,false);
  fx.tick(.1,null,brain,null);assert.equal(on,false);
});

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the live rig and sculpted hands meet the wipe contact and clearance limits',{skip},()=>{
  const out=execFileSync(process.execPath,[fileURLToPath(new URL('../tools/life_wipe_probe.mjs',import.meta.url))],{encoding:'utf8'});
  const {ranges:r,maxima:m,counts:c}=JSON.parse(out.trim().split('\n').at(-1));
  assert.ok(c.contactFrames>0&&c.drawnVertices>0);assert.equal(c.stopCases,20);assert.equal(c.sideStopCases,1);
  assert.ok(c.tipFrames>0&&c.allTipsCovered/c.tipFrames>=.95);
  const station=houseStation('wipe',M.furniture,nav,{x:700,y:300});
  const [a,b]=station.stops;
  assert.ok(Math.hypot(a.end.x-b.end.x,a.end.y-b.end.y)>=38);
  assert.ok(Math.abs(a.yaw-b.yaw)<Math.PI/6);
  assert.ok(m.contactSpeed<=60);
  for(const key of ['rightPalmGapToCloth','leftPalmAboveTable'])assert.ok(r[key][0]>=0&&r[key][1]<=1.5,key);
  assert.ok(r.drawnHandAboveTable[0]>=-.5);
  for(const key of ['wholerFlex','wholelFlex'])assert.ok(Math.max(...r[key].map(Math.abs))<=75,key);
  for(const key of ['wholerSide','wholelSide'])assert.ok(Math.max(...r[key].map(Math.abs))<=30,key);
  assert.ok(r.wholeBackDegrees[1]<=70);
  assert.ok(m.sideTurnDegrees<=30&&m.sideHeadingError<=.01);
  assert.ok(m.naturalWait<=.8);
  assert.ok(r.footRotationFromStanding[1]<=5);
  for(const key of ['wholeTableHits','wholeObstacleHits','wholeForearmHits','wholeClothHits',
    'wholeChairHits','wholeBodyHits','leftClothVertices','handInsideVertices'])assert.equal(c[key],0,key);
  assert.ok(r.palmsApart[0]>=14,'the wiping hand reaches the hand he leans on');
  for(const key of ['rFlex','lFlex'])assert.ok(r[key][0]>=-75&&r[key][1]<=75,key);
  for(const key of ['rSide','lSide'])assert.ok(Math.max(...r[key].map(Math.abs))<=30,key);
  assert.ok(r.backDegrees[1]<=70);
  for(const [key,value] of Object.entries(m))if(key!=='contactSpeed')assert.ok(value<=8,key+' '+value);
  for(const key of ['forearmHits','drawnHandObstacleHits','clothObstacleHits','handTablePenetrations','bodyTableHits','bodyChairHits'])assert.equal(c[key],0,key);
});

test('200 days offer one wipe only after a completed meal',async t=>{
  const {createWander}=await import('./owner_wander.js');
  const source=readFileSync(new URL('./owner_wander.js',import.meta.url),'utf8');
  const without=source.replace(/^  \{id:'wipe',.*\n/m,'');
  assert.notEqual(source,without);
  const {createWander:baseline}=await import('data:text/javascript;base64,'+Buffer.from(without).toString('base64'));
  function simulate(make){
    let seed=17,now=Date.UTC(2026,0,1,-8),day=0,mealDay=-1,wipes=0,previous=null,since=0;
    const seen=new Map(), wiped=new Set();
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const w=make({select:()=>[0,'read','Reading'],clock:()=>now,random});
    w.begin();
    for(let d=0;d<200;d++){
      day=d;
      for(let seconds=0;seconds<86400;seconds+=20){
        const item=w.item;
        if(item!==previous){
          previous=item;since=now;
          seen.set(item.id,(seen.get(item.id)??0)+1);
          if(item.id==='wipe'){
            assert.equal(mealDay,day,'wipe before meal');assert.ok(!wiped.has(day),'second wipe');
            wiped.add(day);wipes++;
          }
        }
        if(item.id==='eat'&&now-since+20000>=item.time*1000){
          now+=20000;mealDay=day;w.done('eat');continue;
        }
        w.tick(20,{ready:true,doing:true});now+=20000;
      }
    }
    return {seen,wipes};
  }
  const actual=simulate(createWander),old=simulate(baseline);
  assert.ok(actual.wipes>0&&actual.wipes<=200);
  const total=m=>[...m.values()].reduce((a,b)=>a+b,0);
  const differences={};
  for(const [id,n] of old.seen){
    const diff=Math.abs(n/total(old.seen)-((actual.seen.get(id)??0)/(total(actual.seen)-actual.wipes)));
    differences[id]=+diff.toFixed(3);assert.ok(diff<.03,id+' frequency difference '+diff);
  }
  t.diagnostic(JSON.stringify({wipes:actual.wipes,days:200,frequencyDifferences:differences}));
});

test('completed wipes are omitted while requests remain actionable',()=>{
  for(const text of ['先擦桌子了再看電視','幫我擦桌子了然後看電視','請擦桌子了再看電視',
    '桌子擦乾淨了 then watch tv','桌子擦乾淨了耶，看電視'])
    assert.deepEqual(understand(text).steps?.map(s=>s.kind),['tv'],text);
  for(const text of ['桌子擦乾淨了吧','客廳桌擦乾淨了'])
    assert.ok(!understand(text).steps?.some(s=>s.kind==='wipe'),text);
  assert.equal(understand('先擦桌子再看電視').steps?.[0]?.kind,'wipe');
  assert.ok(!understand('不要擦桌子').steps?.some(s=>s.kind==='wipe'));
});
