import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handwashBeat} from './life_handwash.js';
import {useStorage} from './day_edits.js';
import {match} from './voice_match.js';
import {understand} from './companion.js';
import {parse} from './nl_grammar.js';
import {book} from './nl_timed.js';
import {station,createLife,storyAt,storyDay} from './owner_life.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {createNav} from './fpv_nav.js';
import {createPartitions} from './camera_occlusion.js';
import {counterShot} from './life_camera.js';

const STARTS=['洗手','洗個手','去洗手','把手洗一洗','洗洗手'];
const NOTHING=['手洗好了','洗手了','洗過手了','不要洗手','要不要洗手','洗手了嗎'];
test('typed: washing hands starts it; reports, questions and refusals start nothing',()=>{
  for(const text of STARTS)assert.equal(parse(text).steps?.[0]?.kind,'handwash',text);
  assert.deepEqual(parse('洗手然後吃飯').steps.map(s=>s.kind),['handwash','eat']);
  for(const text of NOTHING)assert.ok(!parse(text).steps?.some(s=>s.kind==='handwash'),text);
  for(const text of ['去洗手間','洗手台在哪裡'])assert.ok(!parse(text).steps?.some(s=>s.kind==='handwash'),text);
});
test('voice: the same sentences',()=>{
  const said=text=>match([text],understand).result?.steps?.map(s=>s.kind);
  for(const text of STARTS)assert.deepEqual(said(text),['handwash'],text);
  assert.deepEqual(said('洗手然後吃飯'),['handwash','eat']);
  for(const text of NOTHING)assert.ok(!said(text)?.includes('handwash'),text);
});

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav=createNav(M,()=>M.furniture);
function browser(run){
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{return run();}finally{[globalThis.window,globalThis.document]=saved;}
}
test('a time: booked for the list and done once at that time',()=>{
  const m=new Map();useStorage(()=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}));
  browser(()=>{
    const at=t=>Date.parse('2027-01-05T'+t+':00+08:00');
    let now=at('14:58');
    const clock=Date.now;Date.now=()=>now;
    try{
      assert.ok(book(understand('三點洗手').steps[0],now).say);
      const begun=[],life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
        begin:id=>{begun.push([id,now]);return {id,path:[],lasts:id==='handwash'?20:undefined};},stop(){}});
      life.open();
      for(;now<at('15:05');now+=250)life.tick(.25,true,false);
      const washes=begun.filter(([id])=>id==='handwash');
      assert.equal(washes.length,1,JSON.stringify(begun));
      assert.ok(washes[0][1]>=at('15:00'));
      assert.notEqual(begun.at(-1)[0],'handwash');
    }finally{Date.now=clock;}
  });
  assert.ok(!storyDay.some(r=>r[1]==='handwash'),'no row of its own in the daily plan');
});

test('the basin is reached from sofa, desk, bed and kitchen',()=>{
  const bed=M.furniture.find(i=>i.id==='和室-4');
  for(const id of ['tv','desk','bed','cook']){
    const from=id==='bed'?nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y}):station(id,M.furniture,nav,nav.spawn()).end;
    const s=station('handwash',M.furniture,nav,from);
    assert.ok(s,id);assert.equal(s.itemId,'浴廁-1');assert.equal(s.lasts,20);
  }
});

test('停止 at any time: he cleans up, then is released',()=>browser(()=>{
  const s=station('handwash',M.furniture,nav,nav.spawn());
  const life=createLife({select:storyAt,host:{append(){},dataset:{}},begin:()=>structuredClone(s),stop(){}});
  for(const t of [.1,1,2,4,5.5,7,8.5,10,12,13.5,15,17,19]){
    assert.ok(life.ask('handwash'));life.settle();
    for(let f=0;f<Math.ceil(t*60);f++)life.tick(1/60,true,false);
    assert.equal(life.pose.id,'handwash');
    life.cancel();
    assert.equal(life.pose.stow,0);
    for(let f=0;f<360;f++)life.tick(1/60,true,false);
    assert.equal(life.pose,null);
  }
  for(let t=0;t<=20;t+=1/60){
    const end=handwashBeat(t,3.4);
    assert.deepEqual([end.lever,end.press,end.foam,end.held,end.bend],[0,0,0,0,0],'t '+t);
  }
}));

test('the camera holds one side view with nothing in between',()=>{
  const s=station('handwash',M.furniture,nav,nav.spawn());
  const a=counterShot({...s,t:5,id:'handwash'});
  assert.deepEqual(a,counterShot({...s,t:17,id:'handwash'}));assert.ok(a.urgent);
  assert.equal(createPartitions(M,0,0)(a.eye.x,a.eye.y,a.eye.z,s.end.x,s.end.y),0);
  const room=M.rooms.find(r=>r.name==='浴廁').points;
  assert.ok(a.eye.x>room[0][0]&&a.eye.x<room[2][0]&&a.eye.z>room[0][1]&&a.eye.z<room[2][1]);
});

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('drawn hands meet, stay clear and clean up at 60 fps',{skip:!three},async()=>{
  const {probe,verifyHandwash}=await import('../tools/life_handwash_probe.mjs');
  verifyHandwash(await probe());
});
