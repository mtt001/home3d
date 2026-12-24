import test from 'node:test';
import assert from 'node:assert/strict';
import {walkWord,onWalk,followWord,follow,alternatives} from './say_more.js';
import {understand} from './companion.js';
import {createPlans} from './activity_plan.js';
import {createJourney} from './world/journey.js';
import {createWalkControl} from './world/journey_control.js';

// A walk as the player presents it, on a real journey.
const walk=()=>{
  const journey=createJourney({route:{p:[[0,0],[1,0]],total:1},toScene:(x,y,z)=>[x,y,z],ground:()=>0});
  journey.play();journey.seek(3);
  const at={active:true,journey,speed:'5',camera:'follow',landmark:''};
  const control=createWalkControl({state:()=>at,toggle:()=>journey.playing?journey.pause():journey.play(),
    goHome:()=>journey.returnHome(),setSpeed:v=>{at.speed=v;},setCamera:v=>{at.camera=v;}});
  return {at,journey,control};
};

test('walk words',()=>{
  for(const [text,word] of [['走慢一點','slower'],['走太快了啦','slower'],['快一點','faster'],['停一下','pause'],
    ['繼續走','resume'],['回家','home'],['我們回家吧','home'],['換一條路','route'],['看風景','view'],['看主人','follow'],
    ['這裡是哪裡','where'],['到哪裡了','where'],['還有多遠','far'],['快到了嗎','far']])assert.equal(walkWord(text),word,text);
  for(const text of ['瑪吉過來','停','回家以後餵狗','看電視','走快一點的人很多','瑪吉在哪裡'])assert.equal(walkWord(text),null,text);
});

test('walk words are asked of the walk player',()=>{
  const {at,journey,control:w}=walk();
  onWalk('slower',w);assert.equal(at.speed,'1');
  assert.equal(onWalk('slower',w),'已經是最慢了');
  onWalk('faster',w);assert.equal(at.speed,'5');
  assert.match(onWalk('pause',w),/停一下/);assert.equal(journey.playing,false);
  assert.equal(onWalk('pause',w),'已經停著了');
  assert.equal(onWalk('resume',w),'繼續走');assert.equal(journey.playing,true);
  assert.equal(onWalk('resume',w),'正在走');
  onWalk('view',w);assert.equal(at.camera,'first');
  assert.equal(onWalk('where',w),'現在：'+journey.sample().label);
  at.landmark='錦帶橋';assert.match(onWalk('where',w),/（錦帶橋）$/);
  assert.match(onWalk('far',w),/^還有 .+（共 .+）(，大約 \d+ 分鐘)?$/);
  assert.equal(onWalk('home',w),'掉頭回家');
  assert.equal(onWalk('home',w),'已經在回家的路上');
});

test('status() tells the walk, and nothing when nobody is out',()=>{
  const {at,journey,control:w}=walk();
  const now=w.status();
  assert.deepEqual(Object.keys(now),['stage','landmark','walkedMetres','leftMetres','paused','leftSeconds','speed','camera']);
  assert.equal(now.paused,false);
  assert.ok(Math.abs(now.walkedMetres+now.leftMetres-journey.metres)<1e-9);
  assert.equal(w.setSpeed(3),false);assert.equal(w.setCamera('wide'),false);
  at.active=false;
  assert.equal(w.status(),null);
  for(const call of [w.pause,w.resume,w.goHome])assert.equal(call(),false);
  assert.equal(onWalk('slower',w),'現在不能改速度');
  assert.equal(onWalk('pause',null),'已經停著了');
});

test('follow-up words and alternatives',()=>{
  assert.equal(followWord('換一個'),'swap');
  assert.equal(followWord('不要了啦'),'drop');
  assert.equal(followWord('等一下再做'),'later');
  assert.equal(followWord('換瑪吉'),null);
  const step=understand('泡咖啡').steps[0];
  assert.deepEqual(alternatives(step,t=>understand(t)),['開冰箱','喝水']);
  const sit=understand('莎拉坐下').steps[0];
  assert.deepEqual(alternatives(sit,t=>understand(t)),['莎拉趴下','莎拉轉圈']);
});

test('不要了 stops what is going on, or says it is done',()=>{
  let stopped=0,cancelled=0;
  const ctx={fpv:{ownerScene:'coffee',stopOwner(){stopped++;}},stage:{dataset:{}}};
  const last=understand('泡咖啡').steps;
  ctx.fpv.ownerScene=last[0].kind;
  const cancel=Object.assign(()=>cancelled++,{ticket:{state:'running'}});
  assert.match(follow('drop',{last,ctx,cancel,plans:{}}).line,/不做了/);
  assert.deepEqual([stopped,cancelled],[1,1]);
  ctx.fpv.ownerScene=null;
  assert.match(follow('drop',{last,ctx,cancel:null,plans:{}}).line,/做完了/);
  assert.equal(follow('drop',{last:understand('開燈').steps,ctx,plans:{}}).run,'關燈');
});

test('等一下再做 puts it in the list and waits',()=>{
  const ctx={fpv:{holdLife(){}},stage:{dataset:{}}};let shown;
  const plans=createPlans(ctx,{every:()=>1,stopEvery(){},card:p=>shown=p});
  plans.later(understand('泡咖啡').steps);
  assert.equal(plans.paused,true);
  assert.deepEqual(plans.items.map(i=>i.state),['wait']);
  assert.equal(shown?.paused,true,'the list is on screen');
  plans.cancel();
});

test('不要了 gets him up from a dish asked for by name',()=>{
  let stopped=0;
  const ctx={fpv:{ownerScene:'eat',stopOwner(){stopped++;}},stage:{dataset:{}}};
  assert.match(follow('drop',{last:understand('吃水果').steps,ctx,plans:{}}).line,/不做了/);
  assert.equal(stopped,1);
});
test('where and how far, the ways they are asked on a walk',()=>{
  for(const text of ['現在到哪了','我們在哪','我們走到哪了','現在在哪裡','這是哪裡','到哪了','這裡是什麼地方','我們現在在哪裡'])
    assert.equal(walkWord(text),'where',text);
  for(const text of ['還有多遠','還要多久','還有多久','還要走多遠','多久到家','還要多久才到家','快到了嗎','到家了沒','還有幾公里','走多遠了','離家多遠'])
    assert.equal(walkWord(text),'far',text);
  for(const text of ['哪裡有咖啡','狗狗在哪','瑪吉在哪裡','多久餵一次','還有牛奶嗎'])assert.equal(walkWord(text),null,text);
  const {control}=walk();
  assert.match(onWalk('far',control),/大約 \d+ 分鐘$/);
});
test('the minutes left are the minutes on the clock at the walking speed',()=>{
  const at=speed=>onWalk('far',{status:()=>({walkedMetres:100,leftMetres:900,leftSeconds:1200,speed})});
  for(const [speed,minutes] of [['1',20],['2',10],['8',3],[.5,40]])assert.match(at(speed),new RegExp('大約 '+minutes+' 分鐘$'),String(speed));
});
