// 雷雨夜: lightning that never strobes, thunder after a delay, and two dogs who take it differently.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createStorm,flashLights,flashWindows,thunderQuiet,GAP} from './thunderstorm.js';
import {observation,conditions} from './home_weather.js';
import {understand} from './companion.js';
import {makeDogBrain} from './dog_brain.js';
import {createDogPlay} from './dog_play.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
let seed=7;const random=()=>(seed=seed*48271%2147483647)/2147483647;
function run(storm,seconds,{on=true,ask=false,dt=1/60}={}){
  const flashes=[],thunder=[];let lit=false,count=0;
  for(let t=0;t<seconds;t+=dt){
    if(ask)storm.soon();
    storm.tick(dt,on);
    const now=storm.level>.3;if(now&&!lit)flashes.push(t);lit=now;
    if(storm.count!==count){count=storm.count;thunder.push(t)}
  }
  return {flashes,thunder};
}

test('never more than 3 flashes in any second, however often he asks',()=>{
  for(const ask of [false,true]){
    const {flashes,thunder}=run(createStorm({random}),600,{ask});
    assert.ok(flashes.length>10);
    for(const [i,t] of flashes.entries())assert.ok(flashes.filter((u,j)=>j>=i&&u-t<1).length<=2);
    for(const [i,t] of thunder.entries()){
      if(i)assert.ok(t-thunder[i-1]>GAP-3.5);
      const bolt=flashes.filter(u=>u<t).at(-1);
      assert.ok(t-bolt>1&&t-bolt<5.2,'thunder '+(t-bolt)+' s after its flash');
    }
  }
});

test('reduced motion has thunder but no flash; no storm does nothing',()=>{
  const still=run(createStorm({random,reduced:()=>true}),120);
  assert.equal(still.flashes.length,0);assert.ok(still.thunder.length>2);
  const calm=run(createStorm({random}),120,{on:false});
  assert.deepEqual(calm,{flashes:[],thunder:[]});
  let added=0;const lights=flashLights({T:null,scene:{add:()=>added++},openings:model.openings,cx:0,cy:0});
  lights(0);assert.equal(added,0,'nothing is built until a flash');
});

test('thunder is silent from 21:00 to 06:00 and whenever sound is off',()=>{
  assert.deepEqual([20,21,3,5,6].map(thunderQuiet),[false,true,true,true,false]);
  const heard=(hour,sound)=>{
    let n=0;run(createStorm({random,hour:()=>hour,audible:()=>sound,rumble:()=>n++}),120);return n;
  };
  assert.ok(heard(20,true)>2);
  assert.equal(heard(23,true),0);assert.equal(heard(5,true),0);assert.equal(heard(14,false),0);
});

test('the real weather code, the weather choice and his words all bring the storm',()=>{
  const reading=code=>observation({temperature_2m:25,cloud_cover:100,precipitation:2,weather_code:code});
  assert.equal(conditions('real',reading(95),{live:true}).thundery,true);
  assert.equal(conditions('real',reading(61),{live:true}).thundery,false);
  assert.equal(conditions('real',reading(95),{live:false,wet:false}).thundery,false);
  assert.equal(conditions('thunder',reading(0),null).thundery,true);
  assert.equal(conditions('typhoon',reading(0),null).thundery,true);
  for(const words of ['打雷','雷雨夜','打雷了'])assert.equal(understand(words).steps?.[0].kind,'storm',words);
  for(const words of ['雷停了','不要打雷'])assert.equal(understand(words).steps?.[0].kind,'calm',words);
  assert.equal(flashWindows(model.openings).length,4);
});

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function home(extra){
  const b=makeDogBrain(model,model.furniture);
  b.exploreLounge();
  const owner={x:780,y:180,yaw:Math.PI};
  const room={life:true,dogLife:true,hour:14,raining:true,owner,...extra};
  b.setLivingRoom(room);b.update(.05);
  return {b,room,owner};
}

test('瑪吉 comes and presses close, 莎拉 looks at the window first, both end as usual',()=>{
  const {b,room,owner}=home();
  room.thunder=1;
  const seen={'狗-1':new Set(),'狗-2':new Set()},close={};
  for(let i=0;i<400;i++)for(const p of b.update(.05)){
    if(p.activity)seen[p.id].add(p.activity);
    if(p.activity==='shelter'&&p.state==='down')close[p.id]=dist(p,owner);
  }
  assert.ok(!seen['狗-1'].has('hark'));
  assert.ok(seen['狗-2'].has('hark'));
  assert.ok(close['狗-1']<60,'瑪吉 '+close['狗-1']);
  assert.ok(close['狗-2']<120&&close['狗-2']>close['狗-1'],'莎拉 '+close['狗-2']);
  assert.equal(b.stormDog,'狗-1');
  const [one,two]=b.update(.05);assert.ok(dist(one,two)>=30,'not on top of each other');
  room.thunder=0;room.raining=false;
  for(let i=0;i<1200;i++)b.update(.05);
  assert.ok(b.update(.05).every(p=>p.activity!=='shelter'&&p.activity!=='hark'));
  assert.equal(b.storming,false);assert.equal(b.stormDog,null);
});

test('he strokes her once a storm when he is free',()=>{
  const {b,room,owner}=home();
  room.thunder=1;
  for(let i=0;i<400;i++)b.update(.05);
  const game=createDogPlay();
  assert.equal(game.start(b,owner,'touch',()=>true,b.stormDog),true,'within reach of his hand');
  for(let i=0;i<400&&game.phase;i++){b.update(.05);game.tick(.05,b,owner,true);}
  assert.equal(game.phase,'');
});

test('lying down, the storm sends no dog across him',()=>{
  const {b,room}=home({ownerActivity:{id:'sleep',itemId:'客廳-2',x:780,y:220,yaw:0},hour:23});
  for(let n=1;n<=4;n++){
    room.thunder=n;
    for(let i=0;i<200;i++)for(const p of b.update(.05))
      assert.ok(p.activity!=='shelter'&&p.activity!=='hark',p.activity);
  }
  assert.equal(b.stormDog,null);
});

const THREE_PATH=process.env.HOME3D_THREE_MODULE;
test('the flash lights the windows and then is gone',{skip:!THREE_PATH},async()=>{
  const T=await import(THREE_PATH),scene=new T.Scene();
  const gradient={addColorStop(){}};
  globalThis.document={createElement:()=>({getContext:()=>({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){}})})};
  try{
    const lights=flashLights({T,scene,openings:model.openings,cx:450,cy:300});
    lights(1);
    const [group]=scene.children;
    assert.equal(group.visible,true);assert.equal(group.children.length,8);
    lights(0);assert.equal(group.visible,false);
  }finally{delete globalThis.document}
});
