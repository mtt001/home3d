import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {placeMic,tabs,dogWords,dogText,guardClicks,furnitureActions,links,ownerDoing,TOYS} from './home_menu.js';
import {isTap,installGestures} from './indoor_gestures.js';
import {looking} from './owner_life.js';
import {understand} from './companion.js';
import {activities} from './activity_panel.js';
import {groups} from './home_controls.js';
import {CHOICES} from './camera_choice.js';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('all dog targets share the typed intent and preserve the chosen dog',()=>{
  for(const key in dogWords)for(const dog of [0,1,2]){
    const {steps}=understand(dogText(key,dog));
    assert.deepEqual(steps?.map(s=>[s.kind,s.dog]),[[key,dog]]);
  }
});
test('the dogs page has 換水 and 上沙發, for the chosen dog',()=>{
  const menu=read('./home_menu.js');
  assert.ok(menu.includes("row('換水',()=>send('換水'))"));
  assert.ok(menu.includes("row('上沙發',()=>send((dog===2?'兩隻狗':dogs[dog])+'上沙發'))"));
  assert.deepEqual(understand('換水').steps?.map(s=>s.kind),['dogwater']);
  for(const [who,dog] of [['瑪吉',0],['莎拉',1],['兩隻狗',2]])
    assert.deepEqual(understand(who+'上沙發').steps?.map(s=>[s.kind,s.dog]),[['sofa',dog]]);
});
test('the daybed offers sitting and TV, not sleep or editing through a tap',()=>{
  assert.deepEqual(furnitureActions('沙發床'),['seat','tv','pad','read']);
  assert.deepEqual(furnitureActions('冰箱'),['fridge']);
  assert.deepEqual(furnitureActions('高櫃'),[]);
  assert.ok(looking({closest:s=>s.split(',').includes('.six')}));
});
test('a lift just past the hold threshold or beyond the movement threshold cannot tap',()=>{
  const p={x:2,y:3,start:500},e={type:'pointerup',timeStamp:1049,clientX:9,clientY:3};
  assert.ok(isTap(p,e,true));assert.ok(!isTap(p,e,false));
  assert.ok(!isTap(p,{...e,timeStamp:1050},true));
  assert.ok(!isTap(p,{...e,type:'pointercancel'},true));
  assert.ok(!isTap({...p,drag:true},e,true));
});
test('pointer clicks reject drag back, long press, pinch and cancel, then allow the next tap and keyboard',()=>{
  const root=new EventTarget();root.contains=t=>t===root;
  guardClicks(root,root);
  function fire(type,timeStamp,id=1,x=0,detail=1){
    const e=Object.assign(new Event(type,{cancelable:true}),{clientX:x,clientY:0,pointerId:id,detail});
    Object.defineProperty(e,'timeStamp',{value:timeStamp});return root.dispatchEvent(e);
  }
  for(const path of [
    [['pointermove',5,1,10],['pointermove',6]],
    [['pointerdown',10,2],['pointerup',20,2]],
    [['pointercancel',40]],
    [['pointerup',600]]
  ]){
    fire('pointerdown',0);for(const step of path)fire(...step);
    if(!path.at(-1)[0].startsWith('pointercancel')&&path.at(-1)[1]<550)fire('pointerup',100);
    assert.equal(fire('click',610),false);
  }
  fire('pointerdown',700);fire('pointerup',770);assert.ok(fire('click',771));
  assert.ok(fire('click',800,1,0,0));
});
test('a sleeping canvas accepts the first tap and cancels movement, but never claims a pinch as a tap',t=>{
  const events=new EventTarget(),canvas=new EventTarget(),seen=[];
  const saved={window:globalThis.window,document:globalThis.document,PointerEvent:globalThis.PointerEvent};
  Object.assign(globalThis,{window:events,document:{createElement:()=>({setAttribute(){}})},PointerEvent:Event});
  t.after(()=>Object.assign(globalThis,saved));
  const tap=d=>{seen.push(d.id);return true;};
  canvas.parentElement={classList:{contains:()=>true},homeTap:tap,querySelector:()=>({append(){}})};
  installGestures(canvas,{tap,pick:()=>({id:'狗-2'}),active:()=>true,move(){}});
  function fire(type,pointerId){
    const e=Object.assign(new Event('pointer'+type,{cancelable:true}),{pointerId,button:0,clientX:0,clientY:0,pointerType:'touch'});
    Object.defineProperty(e,'target',{value:canvas});events.dispatchEvent(e);return e.defaultPrevented;
  }
  fire('down',1);assert.ok(fire('up',1));
  fire('down',2);fire('down',3);fire('up',2);fire('up',3);
  assert.deepEqual(seen,['狗-2']);
});
test('every old control has a documented destination, including dynamic groups',()=>{
  const doc=read('../plans/P1-03-controls.md'),html=read('index.html');
  const keys=[...html.slice(html.indexOf('id="stage"'),html.indexOf('id="tdata"')).matchAll(/<(?:button|input|select|a) [^>]*?\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(keys.length>=50);
  for(const k of [...keys,...Object.values(groups).flat(),...activities.map(a=>a.key),...CHOICES.map(c=>c[0])])
    assert.ok(doc.includes('`'+k+'`'),k);
  assert.deepEqual(tabs.map(t=>t[1]),['生活','狗狗','運動','散步','鏡頭','更多']);
  assert.ok(!links.more.some(([,selector])=>selector==='.mic-toggle'));
  const shortcuts=new Set(Object.values(links).flat().map(x=>x[1]));
  for(const s of ['#siteReload','#bfs','#layoutLock','#layoutUndo','#layoutReset','.fpv-events .dog-view','.fpv-orbit button:last-child','#bar','.settings-key'])
    assert.ok(shortcuts.has(s),s);
  assert.match(read('home_menu.js'),/get\('menu'\)==='classic'/);
});

test('the one-tap mic is the live speech control even when installed late',()=>{
  let button,attached,clicks=0;
  const dock={querySelector:s=>s==='.mic-toggle'?button:null};
  const stage={append:b=>{attached=b;}};
  assert.equal(placeMic(stage,dock),false);
  button={dataset:{},setAttribute(k,v){this[k]=v;},click(){clicks++;this['aria-pressed']='true';}};
  assert.ok(placeMic(stage,dock));
  assert.equal(attached,button);
  assert.equal(attached['aria-label'],'語音');
  attached.click();
  assert.equal(clicks,1);
  assert.equal(button['aria-pressed'],'true');
});

test('a panel opened from its tab takes the focus, and closing gives it back',()=>{
  const src=readFileSync(new URL('./home_menu.js',import.meta.url),'utf8');
  assert.match(src,/panel\.hidden=false;[^\n]*\n[^\n]*\n\s*if\(nav\.contains\(document\.activeElement\)\)panel\.querySelector\('button'\)\.focus/);
  assert.match(src,/if\(panel\.contains\(document\.activeElement\)\)opener\?\.focus/);
});
test('an open menu keeps its side: only opening it chooses left or right',()=>{
  const code=readFileSync(new URL('./home_menu.js',import.meta.url),'utf8');
  assert.equal(code.split("panel.classList.toggle('left'").length-1,1);
  assert.match(code,/panel\.hidden=false;panel\.classList\.toggle\('left',project\(\)>0\);/);
});
test('暫停 and 結束 stay while he walks to an activity or between two spots of it',()=>{
  for(const id of ['laundry','takein','bed','tidy','read','vacuum','meal','phone']){
    assert.equal(ownerDoing({ownerActivity:null,ownerScene:id}),id);
    assert.equal(ownerDoing({ownerActivity:{id},ownerScene:id}),id);
  }
  assert.equal(ownerDoing({ownerActivity:{id:'tv'},ownerScene:null}),'tv');
  assert.equal(ownerDoing({ownerActivity:null,ownerScene:null}),null);
  assert.match(read('home_menu.js'),/const scene=ownerDoing\(fpv\);[\s\S]*pause\.hidden=end\.hidden=!doing;/);
});

test('玩具與聲音 is a page of the dock: no row opens the old panel',()=>{
  const menu=read('./home_menu.js'),play=read('./dog_play.js')+read('./jrt_voice.js');
  assert.ok(menu.includes("row('玩具與聲音',()=>toys())"));
  assert.ok(!menu.includes('[aria-controls=dogActions]'));
  // Every row names a button the play panel really has.
  for(const [,key] of TOYS){
    const data=key.match(/data-play=(\w+)/),cls=key.match(/^\.([\w-]+)/);
    if(data)assert.ok(play.includes('data-play="'+data[1]+'"'),key);
    else if(cls)assert.ok(play.includes("className='"+cls[1]+"'")||play.includes("className = '"+cls[1]+"'"),key);
    else assert.ok(play.includes('狗叫聲'),key);
  }
});

test('voice proxy follows asynchronous status without rebuilding the active row', () => {
  const menu=read('./home_menu.js'), voice=read('./jrt_voice.js');
  assert.match(menu,/home3d:voice-status/);
  assert.match(menu,/syncVoiceRows/);
  assert.match(menu,/b.textContent=target.textContent/);
  assert.match(menu,/b.dataset.voiceTarget=key/);
  assert.match(voice,/test.textContent = detail.result.played/);
});
