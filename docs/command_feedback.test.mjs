import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createBus,distance} from './command_feedback.js';

test('synchronous receipt, progress, suppression, success and replay',()=>{
  const events=[];
  const send=createBus(event=>events.push(event));
  let calls=0;
  const run=()=>send('window','窗邊',t=>{calls++;t.progress(distance({x:0,y:0},{x:320,y:0}));});
  const t=run();
  assert.equal(t.detail,'3.2 m');
  assert.equal(run(),t);
  t.done();
  assert.deepEqual(events,['received','start','progress','highlight','done']);
  assert.equal(calls,1);
  t.replay();
  assert.equal(calls,2);
});
test('cancel only once, ignore stale completion and keep failure reason',()=>{
  let stops=0;
  const send=createBus();
  const a=send('pet','瑪吉',t=>t.stop=()=>stops++,'dog');
  const b=send('meal','莎拉',t=>t.fail('沒有空地'),'dog');
  a.cancel();a.done();
  assert.equal(stops,1);
  assert.equal(a.state,'cancel');
  assert.equal(b.state,'fail');
  assert.equal(b.detail,'沒有空地');
});

import {readFileSync} from 'node:fs';
import {groups,shortcuts} from './home_controls.js';
import {tvLeg} from './command_feedback.js';
const source=file=>readFileSync(new URL(file,import.meta.url),'utf8');

test('every original HUD action appears once, including the workout list',()=>{
  const original=['avatar','dog','exit','footstep','life','posture','toon','tv','workout','workoutGo'];
  const hud=source('fpv_hud.js');
  const markup=[...hud.match(/const quickLabels = \{([^}]+)\}/)[1].matchAll(/(\w+):/g)].map(m=>m[1]);
  markup.push(hud.match(/row.dataset.action = '(\w+)'/)[1]);
  assert.deepEqual(markup.sort(),original);
  assert.deepEqual(Object.values(groups).flat().sort(),original);
  for(const key of Object.keys(groups))assert.ok(source('home_controls.js').includes('data-group="'+key+'"'));
});
test('keyboard actions and existing movement handlers agree',()=>{
  assert.deepEqual([shortcuts.f,shortcuts.o,shortcuts[' '],shortcuts['?']],['follow','overview','workout','help']);
  for(const key of ['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']){
    assert.equal(shortcuts[key],'move');
    assert.ok(source('fpv_input.js').includes("'"+key+"'"));
  }
});
test('toggle colours exceed AA text contrast and target size',()=>{
  const css=source('home_controls.css');
  const lum=hex=>hex.match(/../g).map(pair=>parseInt(pair,16)/255)
    .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    .reduce((n,c,i)=>n+c*[.2126,.7152,.0722][i],0);
  for(const [bg,fg] of [['eef5f5','193b44'],['08645d','ffffff'],['e5ecee','40565f']]){
    for(const color of [bg,fg])assert.ok(css.includes('#'+color));
    const [a,b]=[lum(bg),lum(fg)].sort((a,b)=>b-a);
    assert.ok((a+.05)/(b+.05)>=4.5);
  }
  assert.match(css,/min-height:44px;min-width:44px/);
});
test('TV approach skips obstacles, unreachable and snapped out-of-range destinations',()=>{
  const tv={x:0,y:0,nx:1,ny:0};
  let calls=0;
  const leg=tvLeg(tv,(x,y)=>y!==0,p=>{
    calls++;
    return [null,{goal:{x:250,y:0}},{goal:{x:-50,y:0}},{goal:p}][calls-1];
  });
  assert.equal(calls,4);
  assert.ok(Math.hypot(leg.goal.x,leg.goal.y)<240);
  assert.equal(tvLeg(tv,()=>false,()=>assert.fail()),null);
  assert.equal(tvLeg(null),null);
});

import {afterReceipt} from './command_feedback.js';
test('window planning yields a frame and cannot start after early cancellation',()=>{
  let frame,later,starts=0;
  const send=createBus();
  const open=()=>send('open','主人 → 窗邊',t=>afterReceipt(t,()=>starts++,f=>frame=f,f=>later=f));
  const first=open();
  frame();
  first.cancel();
  later();
  assert.equal(starts,0);
  open();frame();later();
  assert.equal(starts,1);
});
