import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {parse} from './nl_grammar.js';
import {station,createLife,storyAt} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {readFileSync} from 'node:fs';
import {teaBeat} from './life_tea.js';

test('tea commands, completed statements and negatives',()=>{
  for(const text of ['泡茶','我想喝茶','泡杯茶','熱茶','請泡一杯茶','來杯茶','來一杯熱茶','泡一杯熱茶','泡熱茶'])
    for(const interpret of [parse,understand])assert.equal(interpret(text).steps?.[0]?.kind,'tea',text);
  for(const text of ['泡茶了','泡熱茶了','來杯茶了','泡杯茶了','茶泡好了','不要泡茶','泡茶了嗎','已經泡茶了','我泡完茶了','茶已經泡好了','喝茶了','我喝茶了','主人喝一杯熱茶了'])
    for(const interpret of [parse,understand])assert.ok(!interpret(text).steps?.some(s=>s.kind==='tea'),text);
});
test('drinking reported before something else starts only that; asking for tea still starts it',()=>{
  for(const interpret of [parse,understand]){
    for(const text of ['喝茶了，去看電視','我喝茶了然後看電視'])assert.deepEqual(interpret(text).steps?.map(s=>s.kind),['tv'],text);
    for(const text of ['去喝茶','泡茶','我想喝茶了','想喝茶了','該喝茶了'])assert.equal(interpret(text).steps?.[0]?.kind,'tea',text);
  }
});
test('tea follows the brew station from four starts',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));applyKitchenPhoto(m.furniture);
  const nav=createNav(m,()=>m.furniture),bed=m.furniture.find(i=>i.id==='和室-4');
  for(const id of ['tv','desk','bed','cook']){
    const start=id==='bed'?nav.nearestFree({x:bed.x+bed.w/2+20,y:bed.y}):station(id,m.furniture,nav,nav.spawn())?.end;
    const s=station('tea',m.furniture,nav,start);
    assert.ok(s&&nav.free(s.end.x,s.end.y),id);
    assert.equal(s.lasts,36);assert.ok(s.kettleAnchor);
  }
});
test('tea beats and stop return to support',()=>{
  assert.equal(teaBeat(0).level,0);assert.equal(teaBeat(14).level,1);
  assert.ok(teaBeat(10).pour>0);assert.ok(teaBeat(28).sip>0);
  for(let t=0;t<=36;t++)assert.equal(teaBeat(t,3.4).out,1);
});
test('requested tea counts for the afternoon only on completion',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    let now=Date.parse('2027-01-02T15:17:50+08:00');const calls=[];
    const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
      begin:id=>{calls.push(id);return {id,path:[],lasts:id==='tea'?36:undefined};},stop(){}});
    life.open();assert.ok(life.ask('tea'));life.settle();
    for(let i=0;i<480;i++){now+=250;life.tick(.25,true,false);}
    assert.equal(calls.filter(id=>id==='tea').length,1);
  }finally{[globalThis.window,globalThis.document]=saved;}
});
for(const request of [false,true])test(request?'morning request satisfies afternoon tea':'scheduled tea finishes once and leaves juice on time',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    const at=t=>Date.parse('2027-01-04T'+t+':00+08:00');
    let now=at(request?'09:00':'15:18');
    const calls=[];
    const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
      begin:id=>{calls.push(id);return {id,path:[],lasts:id==='tea'?36:undefined};},stop(){}});
    const run=()=>{life.settle();for(let i=0;i<480;i++){now+=250;life.tick(.25,true,false);}};
    life.open();
    if(request){assert.ok(life.ask('tea'));run();now=at('15:18');}
    run();
    assert.equal(calls.filter(id=>id==='tea').length,1);
    assert.notEqual(calls.at(-1),'tea');
    now=at('15:30');run();assert.ok(calls.includes('juice'));
    now=at('15:18')+86400000;run();
    assert.equal(calls.filter(id=>id==='tea').length,2);
  }finally{[globalThis.window,globalThis.document]=saved;}
});
test('tea stopped at tea time stays stopped that day; tea asked for still starts',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    const at=t=>Date.parse('2027-01-04T'+t+':00+08:00');
    let now=at('15:18');const calls=[];
    const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
      begin:id=>{calls.push(id);return {id,path:[],lasts:id==='tea'?36:undefined};},stop(){}});
    const run=(n=480)=>{for(let i=0;i<n;i++){now+=250;life.tick(.25,true,false);}};
    const teas=()=>calls.filter(id=>id==='tea').length;
    life.open();run(20);assert.equal(teas(),1);assert.equal(life.scene,'tea');
    life.cancel();run(900);assert.equal(teas(),1);
    assert.ok(life.ask('tea'));assert.equal(teas(),2);life.cancel();run(900);assert.equal(teas(),2);
    now=at('15:18')+86400000;run(20);assert.equal(teas(),3);
    // A morning cup he breaks off leaves the afternoon one.
    now=at('09:00')+2*86400000;life.reset();assert.ok(life.ask('tea'));run(20);life.cancel();
    const before=teas();now=at('15:18')+2*86400000;run(900);assert.equal(teas(),before+1);
  }finally{[globalThis.window,globalThis.document]=saved;}
});
test('a stopped tea leaves the one he puts in at another hour later that day',async()=>{
  const {add}=await import('./day_edits.js');
  const saved=[globalThis.window,globalThis.document,globalThis.localStorage];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    for(const added of [18.5,10]){
      const kept={};globalThis.localStorage={getItem:k=>kept[k]??null,setItem(k,v){kept[k]=String(v);},removeItem(k){delete kept[k];}};
      const base=Date.parse('2027-01-04T00:00:00+08:00'),at=h=>base+h*3600000,[first,second]=[added,15.3].sort((a,b)=>a-b);
      let now=at(9);const calls=[];
      if(added<15)add('tea','泡茶',added,now);
      const life=createLife({select:storyAt,host:{append(){},dataset:{}},clock:()=>now,
        begin:id=>{calls.push(id);return {id,path:[],lasts:id==='tea'?36:undefined};},stop(){}});
      const run=(n=480)=>{for(let i=0;i<n;i++){now+=250;life.tick(.25,true,false);}},teas=()=>calls.filter(id=>id==='tea').length;
      now=at(first)+60000;life.open();run(20);assert.equal(teas(),1,'first '+first);life.cancel();run(900);assert.equal(teas(),1,'not again');
      if(added>15)add('tea','泡茶',added,now);
      now=at(second)+60000;run(900);assert.equal(teas(),2,`${first} stopped, ${second} brews`);
    }
  }finally{[globalThis.window,globalThis.document,globalThis.localStorage]=saved;}
});
test('stopping tea returns the pose before another activity begins',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
    const nav=createNav(m,()=>m.furniture);
    for(const t of [.5,1.5,3,4.5,6.5,8.5,10.5,13,15.5,17.5,19.5,22.5,24.5,28,31,34]){
      const life=createLife({select:storyAt,host:{append(){},dataset:{}},
        clock:()=>Date.parse('2027-01-02T23:00:00+08:00'),
        begin:id=>id==='tea'?station(id,m.furniture,nav,nav.spawn()):null,stop(){}});
      assert.ok(life.ask('tea'));life.settle();
      for(let f=0;f<Math.ceil(t*60);f++)life.tick(1/60,true,false);
      life.cancel();assert.equal(life.pose.stow,0);
      for(let f=0;f<480;f++)life.tick(1/60,true,false);
      assert.equal(life.pose,null);
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
});
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('drawn tea rig motion and contact measurements',{skip:!three},async()=>{
  const {probe,verifyTea}=await import('../tools/life_tea_probe.mjs');
  const r=await probe({quick:true});
  verifyTea(r);
  assert.equal(r.routes.length,4);assert.equal(r.stopCases,4);assert.ok(r.hidden);
  assert.ok(r.counts.cup&&r.counts.kettle&&r.counts.tag);
});

test('tea that arrives late eases into his hands, and hiding him takes its things along',{skip:!three},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {THREE:T,avatar,bone}=await load();
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));applyKitchenPhoto(m.furniture);
  const nav=createNav(m,()=>m.furniture),s=station('tea',m.furniture,nav,nav.spawn());
  const scene=avatar.root.parent;let was=null,step=0;
  const frame=t=>{
    avatar.update({visible:true,dt:1/60,x:s.end.x,z:s.end.y,yaw:s.yaw,automatic:true,
      life:t==null?null:{...s,choreography:true,weight:1,t}});
    scene.updateMatrixWorld(true);
    const now=['palml','palmr'].map(n=>bone(n).localToWorld(new T.Vector3(0,.1,0)));
    if(was)now.forEach((p,i)=>{step=Math.max(step,p.distanceTo(was[i]));});
    was=now;
  };
  for(let i=0;i<30;i++)frame(null);
  // He is already 28 s into the act when the file is there.
  let t=28;frame(t);
  for(let i=0;i<200&&!scene.getObjectByName('life-tea');i++)await new Promise(r=>setTimeout(r,20));
  const start=was.map(p=>p.clone());step=0;
  for(let i=0;i<90;i++)frame(t+=1/60);
  assert.ok(scene.getObjectByName('life-tea').visible);
  assert.ok(step<5,'hand step '+step);
  assert.ok(Math.max(...was.map((p,i)=>p.distanceTo(start[i])))>20,'the hand does reach the cup');
  avatar.hide();
  assert.equal(scene.getObjectByName('life-tea').visible,false);
});

test('a night request leaves both resting dogs asleep on the way to tea and at the counter',async()=>{
  const {makeDogBrain}=await import('./dog_brain.js');
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  applyKitchenPhoto(m.furniture);
  const brain=makeDogBrain(m,m.furniture,{seed:1});
  const room={hour:23,tuckIn:true,life:true,dogLife:true,dogPair:true,needs:brain.needs,tv:false,awake:false};
  brain.setLivingRoom(room);
  for(let i=0;i<180;i++)brain.update(1/30);
  assert.equal(brain.poses.length,2);
  const nav=createNav(m,()=>m.furniture),start=station('desk',m.furniture,nav,nav.spawn()).end;
  const tea=station('tea',m.furniture,nav,start);
  for(let i=0;i<tea.path.length+36*30;i++){
    const owner=tea.path[i]??tea.end;
    brain.setLivingRoom({...room,owner,ownerActivity:{...owner,id:'tea',itemId:tea.itemId,yaw:tea.yaw,
      t:Math.max(0,i-tea.path.length)/30,weight:i<tea.path.length?0:1}});
    for(const dog of brain.update(1/30)){
      assert.equal(dog.sofa,'sleep',dog.id+' at '+i);
      assert.ok(Math.hypot(dog.x-owner.x,dog.y-owner.y)>40,dog.id+' at '+i);
    }
  }
});
test('a tea report is dropped and what follows it still runs',()=>{
  for(const text of ['泡杯茶了然後看電視','茶泡好了，看電視','泡茶了，接著看電視'])assert.deepEqual(understand(text).steps?.map(s=>s.kind),['tv'],text);
  assert.equal(understand('泡茶然後看電視').steps.length,2);
});
