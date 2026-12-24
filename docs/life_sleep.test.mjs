import {dogTrick} from './nl_actions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,createLife,storyAt,scheduled} from './owner_life.js';
import {createWander,choices} from './owner_wander.js';
import {createNav} from './fpv_nav.js';
import {makeDogBrain} from './dog_brain.js';
import {dim,heldAtEdge} from './life_night.js';
import {quietHours} from './jrt_voice.js';

const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const at=(h,min=0)=>Date.UTC(2026,11,24,h-8,min);   // Taipei wall clock
const EDGES=[[20,59,'tv'],[21,0,'tv'],[21,45,'brush'],[21,59,'brush'],[22,0,'sleep'],[23,59,'sleep'],[24,0,'sleep'],
  [29,29,'sleep'],[29,30,'wake'],[29,59,'desk'],[30,0,'wake']];
function dom(){
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
}

test('the timetable at every edge of the owner’s night (12/24)',()=>{
  for(const [h,min,id] of EDGES)assert.equal(storyAt(at(h,min))[1],id,h+':'+min);
  assert.equal(scheduled(at(21,59))[1],'tv');
  assert.equal(scheduled(at(22))[1],'sleep');
  assert.equal(scheduled(at(5,29))[1],'sleep');
  assert.equal(scheduled(at(5,30))[1],'read');
  assert.ok(storyAt(at(5,30))[3].alone);
  assert.equal(storyAt(at(6))[3].from,5);
});
test('running across the night, loading at each time and starting from idle agree',()=>{
  dom();
  let now=at(20,50);
  const make=()=>{
    const w=createWander({select:storyAt,clock:()=>now,random:()=>0});
    const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>now,wander:w,begin:id=>({id,path:[]}),stop(){}});
    return {w,life};
  };
  const running=make();running.life.toggle();
  const want=new Map(EDGES.map(([h,min,id])=>[at(h,min),id]));
  for(;now<=at(30,0);now+=1000){
    running.w.tick(1,{ready:true,doing:true});running.life.tick(1,true,false);
    if(now>=at(21,45))assert.ok(!['workout','play'].includes(running.w.item?.id));
    if(want.has(now)&&now>=at(21,45))assert.equal(running.life.scene,want.get(now),new Date(now+288e5).toISOString());
  }
  for(const [h,min,id] of EDGES){
    now=at(h,min);
    const loaded=make();loaded.life.toggle();assert.equal(loaded.life.scene,id,'loaded '+h+':'+min);
    const idle=make();for(let i=0;i<180;i++)idle.life.tick(1,true,false);
    assert.equal(idle.life.scene,id,'idle '+h+':'+min);
  }
});
test('a night order gets him up and he goes back to bed',()=>{
  dom();
  let now=at(26);
  const w=createWander({select:storyAt,clock:()=>now});
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,clock:()=>now,wander:w,begin:id=>({id,path:[]}),stop(){}});
  life.toggle();assert.equal(life.scene,'sleep');
  assert.ok(life.ask('fridge'));assert.equal(life.scene,'fridge');
  for(let i=0;i<190;i++){w.tick(1,{ready:false,doing:true});life.tick(1,true,false);}
  for(let i=0;i<190;i++){w.tick(1,{ready:true,doing:false});life.tick(1,true,false);}
  assert.equal(life.scene,'sleep');
});
test('nothing lively starts or keeps running at 21:00',()=>{
  assert.ok(choices(20).some(c=>c.kind));
  assert.ok(!choices(21).some(c=>c.kind));
  let now=at(20,59),stopped=false;
  const job={start:()=>true,busy:()=>!stopped,stop:()=>{stopped=true;}};
  const w=createWander({select:()=>[20,'tv','TV'],clock:()=>now,random:()=>.99,run:{workout:job,play:job}});
  w.begin();w.tick(999,{ready:true,doing:true});assert.ok(w.item.kind);
  w.tick(1,{ready:true,doing:true});assert.ok(!stopped);
  now=at(21);w.tick(1,{ready:true,doing:true});assert.ok(stopped);
});
test('the light stays low before six and the dogs may not bark',()=>{
  assert.ok(dim({id:'wake',alone:true,dawn:true,t:30,weight:1})>.4);
  assert.ok(dim({id:'desk',dawn:true,t:30,weight:1})>.4);
  assert.equal(dim({id:'wake',t:8,weight:1}),0);
  for(const h of [21,23,0,5])assert.ok(quietHours(new Date(at(h,59))),h);
  assert.ok(!quietHours(new Date(at(6))));
});

function home(hour){
  const furniture=structuredClone(m.furniture),nav=createNav(m,()=>furniture);
  const sofa=station('sleep',furniture,nav,nav.spawn());
  const brain=makeDogBrain(m,furniture);
  const s={brain,hour,activity:null,owner:sofa.seat,t:0};
  s.scene=(id,extra)=>{s.activity=id&&{...sofa.seat,id,itemId:sofa.itemId,...extra};s.t=0;};
  s.run=(seconds,each)=>{
    for(let i=0;i<seconds*10;i++){
      s.t=s.activity?.id==='sleep'?heldAtEdge(s.t,.1):s.t+.1;   // as owner_life does
      brain.setLivingRoom({life:true,dogLife:true,tuckIn:s.tuckIn,needs:true,hour:s.hour,owner:s.owner,ownerActivity:s.activity&&{...s.activity,t:s.t}});
      brain.update(.1);
      each?.(brain.poses);
    }
  };
  return s;
}
const onBed=s=>s.brain.poses.filter(p=>p.sofa==='sleep'&&p.elevation>20).length;

test('he gets up alone at 05:30, the dogs sleep on until 06:00 (12/24)',()=>{
  // The page was opened by day, so they walk and jump up at bedtime.
  const s=home(20);s.tuckIn=true;s.run(1);s.hour=23;s.scene('sleep');s.run(60);
  assert.equal(onBed(s),2);
  s.hour=5;
  for(const [id,extra,seconds] of [['wake',{alone:true},40],[null,null,20],['brush',{x:500,y:100,itemId:'浴廁-1'},30],
    [null,null,10],['desk',{x:600,y:100,itemId:'書桌-1'},30],[null,null,10]]){
    s.scene(id,extra);
    s.run(seconds,()=>assert.equal(onBed(s),2,String(id)));
  }
  s.hour=6;s.scene('wake');s.run(20);
  assert.equal(onBed(s),0,'down to greet him');
  assert.ok(s.brain.poses.every(p=>Math.hypot(p.x-s.activity.x,p.y-s.activity.y)<130),'beside him');
});
test('a dog called at night leaves the bed, the other sleeps on',()=>{
  const s=home(23);s.scene('sleep');s.run(60);
  s.scene(null);s.run(2);
  assert.ok(s.brain.playMove('狗-1',{x:700,y:300},95));
  s.run(20);
  assert.ok(s.brain.poses[0].elevation<5);
});
test('a dog that cannot answer says why at once, and never a word about barking',()=>{
  const s=home(23);s.scene('sleep');s.run(60);
  assert.ok(!s.brain.playMove('狗-2',{x:700,y:300},95));
  assert.equal(s.brain.refusal('狗-2'),'莎拉睡著了，早上六點後再叫牠');
  assert.equal(s.brain.refusal('狗-1','sofa'),'瑪吉睡著了，早上六點後再叫牠');
  // 坐下 from the menu gives the same reason, not 「狗狗正在忙」 (owner's menu, 12/25).
  let said='';
  dogTrick({kind:'sit',dog:1,label:'坐下'},{brain:()=>s.brain},{fail:t=>said=t});
  assert.equal(said,'莎拉睡著了，早上六點後再叫牠');
  s.scene(null);s.run(2);
  assert.equal(s.brain.refusal('狗-1'),null);
});
test('by day a dog now and then naps by itself, never both, and wakes by itself or on a call',()=>{
  const s=home(10);
  let naps=0,was=[false,false],woke=0;
  s.run(1800,poses=>{
    const now=poses.map(p=>p.activity==='nest'&&p.actionTime>6.4);
    assert.ok(!poses.every(p=>p.activity==='nest'&&p.actionTime>20),'not both at once');   // a quiet nest lasts 15 s
    now.forEach((v,i)=>{if(v&&!was[i])naps++;if(!v&&was[i])woke++;was[i]=v;});
  });
  assert.ok(naps>=2,'naps '+naps);
  assert.ok(woke>=1);
  let dozing;
  for(let i=0;i<9000&&!dozing;i++){s.run(.1);dozing=s.brain.poses.find(p=>p.activity==='nest'&&p.actionTime>7);}
  assert.ok(dozing);
  assert.ok(s.brain.playHold(dozing.id,0,'sit'));s.run(.5);
  assert.notEqual(s.brain.poses.find(p=>p.id===dozing.id).activity,'nest');
});
test('a dog keeping him company at the desk may nap there',()=>{
  const s=home(10);s.scene('desk');
  let naps=0,was=false;
  s.run(900,poses=>{const v=poses.some(p=>p.activity==='nest'&&p.actionTime>20);if(v&&!was)naps++;was=v;});
  assert.ok(naps>=1,'naps '+naps);
});
test('no daytime nap is started at night',()=>{
  const s=home(23);
  s.run(900,poses=>poses.forEach(p=>assert.ok(!(p.activity==='nest'&&p.actionTime>40))));
});

// The page's own flag: asleep on the sofa bed from the first picture, and back there after a call.
function page(hour,scene){
  const s=home(hour);
  const brain=s.brain,set=brain.setLivingRoom;
  s.brain.setLivingRoom=room=>set({...room,tuckIn:true});
  if(scene)s.scene(...scene);
  return s;
}
test('a page opened at night shows both dogs asleep on the sofa from the first frame',()=>{
  for(const [hour,scene] of [[21,['tv']],[23,['sleep']],[5,['wake',{alone:true}]],[5,['desk',{x:600,y:100,itemId:'書桌-1'}]],[2,null]]){
    const s=page(hour,scene);s.run(.1);
    assert.equal(onBed(s),2,hour+' '+scene?.[0]);
    s.run(8,()=>assert.equal(onBed(s),2,hour+' stays '+scene?.[0]));
  }
  const day=page(10);day.run(.1);assert.equal(onBed(day),0);
});
test('called at night, a dog goes back to bed about a minute later and by herself',()=>{
  const s=page(2,['desk',{x:600,y:100,itemId:'書桌-1'}]);s.run(2);
  assert.ok(s.brain.playMove('狗-1',{x:700,y:300},95));
  s.run(30);assert.equal(onBed(s),1,'still up');
  s.run(60);assert.equal(onBed(s),2,'back asleep');
  assert.ok(!s.brain.isPlaying('狗-1'));
});
test('the morning ends a walk back to bed that is still under way',()=>{
  const s=page(5,['desk',{x:600,y:100,itemId:'書桌-1'}]);s.run(2);
  s.brain.playTrick('狗-1','sit');s.run(5);
  s.brain.playMove('狗-1',{x:700,y:300},95);
  s.run(12);
  const there={x:s.brain.poses[0].x,y:s.brain.poses[0].y};
  const away=()=>Math.hypot(s.brain.poses[0].x-there.x,s.brain.poses[0].y-there.y);
  for(let i=0;i<900&&away()<15;i++)s.run(.1);   // released and on her way back
  assert.ok(away()>=15&&s.brain.poses[0].elevation<1&&s.brain.isPlaying('狗-1'));
  s.hour=6;s.run(20);
  assert.equal(onBed(s),0);assert.ok(!s.brain.isPlaying('狗-1'));
});
