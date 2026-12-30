// 四季生活: simulated days in rain, cold, heat, sun and with no weather, in all four seasons.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

let sky={};   // {wet, temp, cloud}; {} is no weather at all
const element=id=>id==='homeWeather'?{dataset:sky.temp===undefined?{}:{temp:String(sky.temp)}}
  :id==='weatherRain'?{dataset:{cloud:String(sky.cloud??0)}}:null;
globalThis.window={addEventListener(){}};
globalThis.document={createElement:()=>({style:{}}),getElementById:element};
globalThis.__homeRain=()=>!!sky.wet;

const {createLife,storyAt}=await import('./owner_life.js');
const {createWander,choices}=await import('./owner_wander.js');
const {allowed}=await import('./life_house.js');
const {autoOutfit,createOutfitChoice,journeyOutfit}=await import('./outfit_choice.js');
const {createSeasonLife,weather}=await import('./season_life.js');
const installed=globalThis.__season;
assert.ok(installed,'loading the module installs it');

const SKIES={none:{},rain:{wet:true,temp:22,cloud:.94},cold:{temp:11,cloud:.7},hot:{temp:34,cloud:.6},sunny:{temp:24,cloud:.1}};
const SEASONS=['2026-04-14','2026-07-15','2026-10-13','2027-01-12'];
const at=(day,hour)=>Date.parse(day+'T00:00:00+08:00')+hour*3600000;

// 05:30 to the next 05:30, as fpv.js drives him; `rules` off is the page without this change.
function liveDay(day,condition,rules,{from=5.5,hours=24,ask}={}){
  sky=SKIES[condition];
  globalThis.__season=rules?createSeasonLife():undefined;
  let now=at(day,from),seed=7,running=false;
  const random=()=>(seed=seed*48271%2147483647)/2147483647;
  const job={start:()=>running=true,busy:()=>running,stop(){running=false;}};
  const clock=()=>now,wander=createWander({select:storyAt,clock,random,run:{workout:job,taichi:job,play:job}});
  const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){},clock,select:storyAt,wander});
  const log=[];
  life.toggle();
  if(ask)assert.equal(life.ask(ask),true,ask);
  for(let i=0;i<hours*1800;i++){
    now+=2000;
    wander.tick(2,{ready:!life.active,doing:!!life.activity});
    life.tick(2,true,false);
    const doing=life.scene??(running?wander.item?.id:null);
    if(doing&&doing!==log.at(-1)?.id)log.push({id:doing,hour:((now+8*3600000)%86400000)/3600000,asked:life.requested});
  }
  globalThis.__season=installed;
  return log;
}
const distinct=log=>new Set(log.map(e=>e.id)).size;

for(const [name] of Object.entries(SKIES))test('a whole day, '+name+', in each season',()=>{
  for(const day of SEASONS){
    const log=liveDay(day,name,true),base=liveDay(day,name,false),where=day+' '+name;
    assert.ok(log.length>20,where+' '+log.length);
    // As many different things as before. Rain takes one away by design: the plants are not watered.
    const could=SKIES[name].wet?base.filter(e=>e.id!=='balcony'):base;
    assert.ok(distinct(log)>=distinct(could),where+' variety '+distinct(log)+' < '+distinct(could));
    for(const {id,hour,asked} of log){
      if(!asked)assert.ok(allowed(id,hour,!!SKIES[name].wet),where+' '+id+' at '+hour);
      // In bed 22:00 to 05:30, and no nap by day.
      if(hour>=22.05||hour<5.49)assert.equal(id,'sleep',where+' '+hour);
      else if(hour>5.51&&hour<21.99)assert.notEqual(id,'sleep',where+' '+hour);
    }
  }
});

test('with no weather the day is exactly what it was',()=>{
  for(const day of SEASONS)assert.deepEqual(liveDay(day,'none',true),liveDay(day,'none',false));
  sky={};
  const rules=createSeasonLife(),list=choices(9);
  assert.deepEqual(rules.free(list,9),list);
  assert.equal(rules.beside,.45);assert.equal(rules.sofa,1);assert.equal(rules.hot(),false);
  assert.equal(autoOutfit({ms:at(SEASONS[3],14)}),'day');
});

test('rain: no watering by the timetable, and more reading and music in his own time',()=>{
  const near=log=>log.filter(e=>e.hour>=14&&e.hour<15).map(e=>e.id);
  assert.ok(near(liveDay(SEASONS[0],'sunny',true)).includes('balcony'),'dry: he waters at 14:00');
  assert.ok(!liveDay(SEASONS[0],'rain',true).some(e=>e.id==='balcony'),'rain: not at all');
  sky=SKIES.rain;
  const out=createSeasonLife().free(choices(15),15);
  for(const id of ['read','music'])assert.equal(out.filter(c=>c.id===id).length,2,id);
});

test('rain that begins while he waters does not cut him off',()=>{
  sky=SKIES.sunny;
  const rules=createSeasonLife(),row=[14,'balcony','後陽台澆花'];
  assert.equal(rules.row(row,at(SEASONS[0],14))[1],'balcony');
  sky=SKIES.rain;
  assert.equal(rules.row(row,at(SEASONS[0],14.1))[1],'balcony');
  assert.equal(rules.row(row,at(SEASONS[1],14))[1],'read','the next day is decided anew');
});

test('what is asked for runs in any weather, at any hour',()=>{
  for(const condition of ['rain','cold','hot'])for(const from of [14,23]){
    const log=liveDay(SEASONS[0],condition,true,{from,hours:.02,ask:'balcony'});
    assert.equal(log[0].id,'balcony',condition+' '+from);
  }
  sky=SKIES.rain;
  const asked=[14,'balcony','澆花'];asked.asked=true;
  assert.equal(createSeasonLife().row(asked,at(SEASONS[0],14)),asked);
});

test('cold: a jacket indoors and more coffee; exercise, apron and pyjamas stay',()=>{
  const ms=at(SEASONS[3],14);
  assert.equal(autoOutfit({ms,temp:11}),'jacket');
  assert.equal(autoOutfit({ms,temp:11,scene:'home'}),'jacket');
  assert.equal(autoOutfit({ms,temp:16}),'day');
  assert.equal(autoOutfit({ms,temp:11,scene:'cook'}),'apron');
  assert.equal(autoOutfit({ms,temp:11,exercising:true}),'sport');
  assert.equal(autoOutfit({ms:at(SEASONS[3],22),temp:11}),'sleep');
  sky=SKIES.cold;
  assert.equal(createSeasonLife().free(choices(15),15).filter(c=>c.id==='coffee').length,2);
});

test('heat: water twice as often; the dogs stay on the floor and apart, in the cold close together',()=>{
  const rules=createSeasonLife();
  sky=SKIES.hot;
  assert.equal(rules.free(choices(15),15).filter(c=>c.id==='drink').length,2);
  assert.ok(rules.sofa<1&&rules.beside<.45);
  sky=SKIES.cold;assert.ok(rules.beside>.45);
  sky=SKIES.rain;assert.ok(rules.sofa>1);
});

test('the extra tickets are the same objects each time, so the shuffle bag can tell them apart',()=>{
  sky=SKIES.rain;
  const rules=createSeasonLife(),a=rules.free(choices(15),15),b=rules.free(choices(15),15);
  assert.ok(a.every((c,i)=>c===b[i]));
});

test('a fine morning adds the balcony to what he may choose; not at night, in rain or in the cold',()=>{
  const has=(name,hour)=>{sky=SKIES[name];return createSeasonLife().free(choices(hour),hour).some(c=>c.id==='balcony');};
  assert.equal(has('sunny',9),true);
  for(const [name,hour] of [['sunny',15],['sunny',23],['rain',9],['cold',9],['none',9]])assert.equal(has(name,hour),false,name+hour);
  sky={temp:24,cloud:.9};assert.equal(weather().sunny,false);
});

test('a hot day starts the standing fan in any season, and it stops when it cools',
  {skip:process.env.HOME3D_THREE_MODULE?false:'needs HOME3D_THREE_MODULE'},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const {installSeasons,SPOTS}=await import('./seasons_home.js');
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=model.furniture.map(f=>({...f}));
  if(!items.some(f=>f.id===SPOTS.fan.on))items.push({id:SPOTS.fan.on,x:0,y:0,w:40,d:40,h:100,angle:0});
  const groups=new Map(items.map(f=>[f.id,new T.Group()]));
  sky={};
  const s=installSeasons({T,scene:new T.Scene(),groups,getItems:()=>items,cx:0,cy:0,storage:null,select:null,
    now:()=>new Date('2026-10-13T12:00:00+08:00')});
  assert.ok(!s.wanted.includes('fan'));
  sky=SKIES.hot;s.tick(1);assert.ok(s.wanted.includes('fan'));
  s.set('spring');assert.ok(!s.wanted.includes('fan'),'a season picked by hand is left as picked');
  s.set('auto');sky={temp:25};s.tick(1);assert.ok(!s.wanted.includes('fan'));
  s.dispose();
});

test('back from a cold walk he keeps the jacket on while he sees to the dogs',()=>{
  const choice=createOutfitChoice(()=>({getItem:()=>null,setItem(){}})),ms=at(SEASONS[3],14);
  globalThis.__season=createSeasonLife();sky=SKIES.cold;
  const worn=[journeyOutfit([{}],{segment:0,t:.5,time:5},choice)];
  choice.cameIn(true);
  worn.push(choice.wanted({ms,temp:11}),journeyOutfit([{leaveHome:true}],{segment:0,t:1,time:5},choice));
  assert.deepEqual(worn,['jacket','jacket','jacket']);
  sky=SKIES.sunny;assert.equal(choice.wanted({ms,temp:24}),'day');
  globalThis.__season=installed;
});

test('a season picked from the 季節 list on a hot day gets no fan',
  {skip:process.env.HOME3D_THREE_MODULE?false:'needs HOME3D_THREE_MODULE'},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const {installSeasons}=await import('./seasons_home.js');
  const {createWeather}=await import('./weather.js');
  const weatherView=createWeather(T,{}),select={value:'original',dispatchEvent(){weatherView.setSeason(this.value);}};
  sky=SKIES.hot;globalThis.__season=createSeasonLife();
  const s=installSeasons({T,scene:new T.Scene(),groups:new Map(),getItems:()=>[],cx:0,cy:0,storage:null,select,
    now:()=>new Date('2026-10-13T12:00:00+08:00')});
  s.tick(1);assert.ok(s.wanted.includes('fan'),'自動: the fan runs');
  for(const season of ['winter','original']){
    weatherView.setSeason(season);s.tick(1);
    assert.ok(!s.wanted.includes('fan'),season);
  }
  s.dispose();globalThis.__season=installed;
});

// He lives from `from`; `meet` looks at every step.
function drive(day,from,hours,meet){
  let now=at(day,from);
  const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){},clock:()=>now,select:storyAt});
  life.toggle();
  for(let i=0;i<hours*1800;i++){now+=2000;life.tick(2,true,false);if(!life.active)life.toggle();meet(life,(now+8*3600000)%86400000/3600000);}
}

test('the rules arriving while he waters in the rain do not cut him off',()=>{
  sky=SKIES.rain;globalThis.__season=undefined;
  const seen=[];
  drive(SEASONS[0],13.9,.4,(life,hour)=>{
    if(!globalThis.__season&&life.activity?.id==='balcony')globalThis.__season=createSeasonLife();
    if(globalThis.__season&&hour<14.25)seen.push(life.scene);
  });
  assert.ok(seen.length>10);
  assert.deepEqual([...new Set(seen)],['balcony']);
  globalThis.__season=installed;
});

test('a job of his own in the middle of the watering hour does not send him out into the rain',async()=>{
  const {add}=await import('./day_edits.js');
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  try{
    sky=SKIES.rain;globalThis.__season=createSeasonLife();
    add('juice','打果汁',14+2/60,at(SEASONS[0],8));
    const seen=[];
    drive(SEASONS[0],13.95,.5,life=>{if(life.scene&&life.scene!==seen.at(-1))seen.push(life.scene);});
    assert.ok(seen.includes('juice'),seen.join());
    assert.ok(!seen.includes('balcony'),seen.join());
  }finally{delete globalThis.localStorage;globalThis.__season=installed;}
});

test('an empty temperature is no reading, not 0 degrees',()=>{
  const ms=at(SEASONS[3],14);
  sky={temp:'',cloud:0};
  assert.ok(Number.isNaN(weather().temp));
  assert.equal(createSeasonLife().beside,.45);
  assert.equal(autoOutfit({ms,temp:Number('')}),'day');
  assert.equal(autoOutfit({ms,temp:Number(''),scene:'balcony'}),'day');
  sky={temp:0};assert.equal(autoOutfit({ms,temp:0}),'jacket');
});

test('a margin: cold until above 17, hot until below 29',()=>{
  const rules=createSeasonLife(),run=(list,see)=>list.map(temp=>{sky={temp};return see();});
  assert.deepEqual(run([16,15,16,17,18,16],()=>rules.beside>.45),[false,true,true,true,false,false]);
  assert.deepEqual(run([29,30,29,28,29],()=>rules.hot()),[false,true,true,false,false]);
});

test('the clothes wait for the next scene when the cold comes or goes',()=>{
  globalThis.__season=createSeasonLife();
  const choice=createOutfitChoice(()=>({getItem:()=>null,setItem(){}})),ms=at(SEASONS[3],14);
  const wear=(temp,scene)=>{sky={temp};return choice.wanted({ms,temp,scene});};
  assert.deepEqual([wear(20,'tv'),wear(12,'tv'),wear(12,null),wear(20,'read'),wear(20,'read'),wear(20,null),wear(12,'tv'),wear(20,'tv')],
    ['day','day','jacket','day','day','day','jacket','jacket']);
  globalThis.__season=installed;
});

test('dog_life.js: the odds of lying down against each other are the day\'s',async()=>{
  const {household}=await import('./dog_life.js');
  const pairs=beside=>{
    globalThis.__season=beside===undefined?undefined:{beside};
    let n=0;
    for(let seed=0;seed<200;seed++){
      const dogs=['狗-1','狗-2'].map((id,i)=>({index:i,item:{id,x:i*100,y:0,angle:0},clock:100,state:'idle',path:[],random:()=>.9}));
      household({},dogs,p=>p,()=>true,null,()=>true,seed).tick({life:true,hour:14},false,'active');
      if(dogs.some(a=>a.life?.kind==='beside'))n++;
    }
    globalThis.__season=installed;
    return n;
  };
  const never=pairs(0),usual=pairs(undefined),cold=pairs(.85),always=pairs(1);
  assert.equal(never,0);
  assert.ok(usual>0&&usual<cold&&cold<=always,[usual,cold,always].join());
});

test('dog_brain.js: how readily they get up on the sofa by day is the day\'s',async()=>{
  const {makeDogBrain}=await import('./dog_brain.js');
  const up=sofa=>{
    globalThis.__season={sofa,beside:.45};
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const brain=makeDogBrain(m,m.furniture);
    brain.setLivingRoom({hour:14});
    let found=false;
    for(let i=0;i<480*20&&!found;i++)found=brain.update(.05).some(p=>p.sofa);
    globalThis.__season=installed;
    return found;
  };
  assert.equal(up(0),false);
  assert.equal(up(1),true);
});
