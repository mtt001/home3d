import test from 'node:test';
import assert from 'node:assert/strict';
import {priority,idleAllowed,loadText} from './indoor_ui.js';
test('dock sleeps only when idle and outside a panel or operation',()=>{
  assert.ok(idleAllowed({}));
  for(const key of ['panel','dialog','tour','held','editing','keyboard'])assert.equal(idleAllowed({[key]:true}),false);
});
test('one status slot retains cancellation over loading and restores lower priorities',()=>{
  const live={active:true,loading:true,notice:true,command:true,hint:true};
  for(const [key,result] of [['active','command'],['notice','notice'],['loading','loading'],['command','command'],['hint','hint']]){
    assert.equal(priority(live),result);
    delete live[key];
  }
  assert.equal(priority(live),'');
});
test('a slow layer shows time without advancing the percentage',()=>{
  assert.equal(loadText('1%',0),'1%');
  assert.match(loadText('1%',21),/^1%.*21 秒.*等待/);
});

import {localLabel} from './indoor_settings.js';
import {transformPair} from './indoor_gestures.js';
test('dock language always has a local fallback',()=>{
  assert.deepEqual(['zh','en','both'].map(lang=>localLabel('鏡頭','Camera',lang)),['鏡頭','Camera','鏡頭 / Camera']);
});
test('two contacts separate orbit displacement from pinch and bound discontinuities',()=>{
  const a=[{x:0,y:0},{x:100,y:0}];
  assert.deepEqual(transformPair(a,[{x:15,y:7},{x:115,y:7}]),{dx:15,dy:7,scale:1});
  assert.deepEqual(transformPair(a,[{x:-10,y:0},{x:110,y:0}]),{dx:0,dy:0,scale:1.2});
  assert.equal(transformPair(a,a.slice(0,1).concat(a[0])).scale,.8);
  assert.equal(transformPair([a[0],a[0]],a).scale,1);
});

import {installGestures} from './indoor_gestures.js';
test('a second touch cancels the original tap, moves both axes and releases cleanly',t=>{
  const events=new EventTarget(),moves=[],cancelled=[];
  const canvas=new EventTarget();
  canvas.parentElement={classList:{contains:c=>c==='grouped'},querySelector:()=>({append(){}})};
  const old={window:globalThis.window,document:globalThis.document,PointerEvent:globalThis.PointerEvent};
  Object.assign(globalThis,{window:events,document:{createElement:()=>({setAttribute(){}})},PointerEvent:class extends Event{
    constructor(type,options){super(type,{cancelable:true});this.pointerId=options.pointerId;}
  }});
  t.after(()=>Object.assign(globalThis,old));
  canvas.addEventListener('pointercancel',e=>cancelled.push(e.pointerId));
  installGestures(canvas,{pick:()=>null,move:m=>moves.push(m)});
  function touch(type,id,x,y){
    const e=Object.assign(new Event(type,{cancelable:true}),{pointerId:id,clientX:x,clientY:y,pointerType:'touch',button:0});
    Object.defineProperty(e,'target',{value:canvas});
    events.dispatchEvent(e);
    return e.defaultPrevented;
  }
  assert.equal(touch('pointerdown',1,0,0),false);
  assert.equal(touch('pointerdown',2,100,0),true);
  assert.deepEqual(cancelled,[1,2]);
  touch('pointermove',2,120,10);
  assert.equal(moves[0].dy,5);
  assert.equal(moves[0].dx,10);
  assert.ok(moves[0].scale>1);
  assert.equal(touch('pointercancel',2,120,10),true);
  assert.equal(touch('pointerup',1,0,0),true);
  assert.equal(touch('pointerdown',3,0,0),false);
  assert.equal(touch('pointerup',3,0,0),false);
});
test('a moving dog is resolved before the hold threshold and keeps its identity',t=>{
  const events=new EventTarget(),canvas=new EventTarget(),timers=[];
  let dog={name:'瑪吉',category:'dog',id:'狗-1'},opened=false;
  function node(){
    return {children:[],append(n){this.children.push(n);},replaceChildren(...a){this.children=a;},
      setAttribute(){},showModal(){opened=true;}};
  }
  const dock=node();
  canvas.parentElement={classList:{contains:c=>c==='grouped'},querySelector:()=>dock};
  const old={window:globalThis.window,document:globalThis.document,PointerEvent:globalThis.PointerEvent,setTimeout,clearTimeout};
  Object.assign(globalThis,{window:events,document:{createElement:node,querySelector:()=>null},PointerEvent:Event,
    setTimeout:(fn,ms)=>{timers.push({fn,ms});return timers.length;},clearTimeout:()=>{}});
  t.after(()=>Object.assign(globalThis,old));
  installGestures(canvas,{pick:()=>dog});
  const down=Object.assign(new Event('pointerdown'),{pointerId:1,clientX:15,clientY:33,button:0});
  Object.defineProperty(down,'target',{value:canvas});
  events.dispatchEvent(down);
  timers.shift().fn();
  dog=null;
  assert.equal(opened,false);
  assert.ok(timers[0].ms>0);
  timers.shift().fn();
  assert.equal(opened,true);
  assert.equal(dock.children[0].children[0].textContent,'瑪吉');
});
