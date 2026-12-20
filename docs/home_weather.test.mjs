import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {observation,lunarPhase,districtFeed,conditions} from './home_weather.js';
const data={temperature_2m:18.7,cloud_cover:91,precipitation:0,weather_code:61};
test('district feed rejects malformed values and recognises fog / showers',()=>{
  assert.deepEqual(observation(data),{temp:19,cloud:.91,wet:true,mist:false});
  assert.equal(observation({...data,weather_code:45}).mist,true);
  assert.equal(observation({...data,cloud_cover:null}),null);
});
test('phase follows the synodic month on either side of the epoch',()=>{
  const epoch=Date.UTC(2000,0,6,18,14);
  assert.equal(lunarPhase(epoch),0);
  for(const sign of [-1,1])assert.ok(Math.abs(lunarPhase(epoch+sign*14.765*86400000)-.5)<.001);
});
test('30 minute cache, private request, immediate offline fallback',async t=>{
  let now=500,calls=0,value;
  const events=new EventTarget();
  for(const [key,v] of Object.entries({navigator:{onLine:true},document:events,addEventListener:events.addEventListener.bind(events),
    localStorage:{getItem:()=>null,setItem(){}},fetch:async(url,opts)=>{
      calls++;assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
      return {ok:true,json:async()=>({current:data})};
    }})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value:v,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  t.mock.method(Date,'now',()=>now);
  t.mock.method(globalThis,'setTimeout',()=>0);
  districtFeed(v=>value=v);
  const wake=async()=>{events.dispatchEvent(new Event('visibilitychange'));await new Promise(r=>setImmediate(r))};
  await wake();assert.equal(value.temp,19);
  now+=1799999;await wake();assert.equal(calls,1);
  now++;await wake();assert.equal(calls,2);
  navigator.onLine=false;events.dispatchEvent(new Event('offline'));assert.equal(value.wet,false);
});
function brain(){
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  return makeDogBrain(model,model.furniture);
}
test('rain, thunder shelter and busy preemption use normal dog routes',()=>{
  const b=brain(),owner={x:780,y:220,yaw:0};
  b.exploreLounge();
  const room={life:true,hour:10,raining:true,owner};
  b.setLivingRoom(room);
  const poses=b.update(.05);
  assert.equal(poses.find(p=>p.id==='狗-2').state,'down');
  assert.equal(poses.find(p=>p.id==='狗-1').activity,'window');
  room.thunder=1;
  let near=false;
  for(let i=0;i<320;i++){
    const p=b.update(.05).find(p=>p.id==='狗-2');
    if(p.activity==='shelter'&&p.state==='down'&&Math.hypot(p.x-owner.x,p.y-owner.y)<96){near=true;break}
  }
  assert.ok(near);
  room.busy=true;
  assert.ok(b.update(.05).every(p=>!p.activity));
});

test('automatic solar clock preserves district weather and manual simulation owns its rain',()=>{
  const rain=observation(data),clock={live:true,wet:false};
  assert.equal(conditions('real',rain,clock).wet,true);
  assert.ok(conditions('real',rain,clock).cloud>.8);
  assert.equal(conditions('real',rain,{...clock,live:false}).wet,false);
  assert.equal(conditions('clear',rain,clock).wet,false);
  assert.equal(conditions('typhoon',rain,clock).storm,true);
  assert.equal(conditions('fog',rain,clock).mist,true);
});
