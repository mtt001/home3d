import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createLayoutLock} from './layout_lock.js';
import {journeyHelpSeen,markJourneyHelpSeen} from './world/journey_preferences.js';

const src=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');

// Cookies blocked: reading the property itself throws, before any getItem.
test('with storage blocked, the defaults do not throw',()=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('SecurityError');}});
  try{
    const lock=createLayoutLock();
    assert.equal(lock.locked,true);assert.equal(lock.toggle(),false);
    assert.equal(journeyHelpSeen(),false);markJourneyHelpSeen();
  }finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;}
});

test('no module takes the bare property as a default argument',()=>{
  for(const name of ['layout_lock.js','living_curtain.js','living_tv.js','world/journey_map.js','world/journey_zoom.js','world/journey_preferences.js'])
    assert.doesNotMatch(src(name),/storage ?= ?globalThis\.localStorage/,name);
});

test('a full or damaged seen list leaves the saved layout alone',()=>{
  const page=src('index.html');
  assert.match(page,/try \{ known = JSON\.parse\(localStorage\.getItem\('home3d-seen'\)[^\n]*catch \{\}/);
  assert.match(page,/try \{ localStorage\.setItem\('home3d-seen'[^\n]*catch \{\}/);
});

test('a furniture edit that cannot be saved is said once; the first draw says nothing',()=>{
  const code=src('index.html').match(/let persisted = null[\s\S]*?\n};\n/)[0];
  const said=[];let fail=true;
  const run=new Function('localStorage','STORE','toast','let items=[1];'+code+'return next=>{items=next;save();};')
    ({setItem(){if(fail)throw new Error('QuotaExceededError');}},'k',m=>said.push(m));
  run([1]);run([1]);assert.deepEqual(said,[]);
  run([1,2]);run([1,2,3]);assert.equal(said.length,1);assert.match(said[0],/無法儲存配置/);
});
