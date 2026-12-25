// Owner 12/25: 「如果是user點擊要求做的， 不受時間約束， 任何時間都可以」. Hours only decide what is done unasked.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLife,storyDay,storyAt} from './owner_life.js';
import {HOUSE,allowed,refused} from './life_house.js';
import {episodes,add,edited,reset} from './day_edits.js';

const at=hour=>Date.UTC(2026,11,25)+(hour-8)*3600000;
globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
const make=clock=>createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){},clock,select:storyAt});
const IDS=[...new Set([...storyDay.map(r=>r[1]),...Object.keys(HOUSE),'water','towel','drink'])];

test('every scene he can be asked for starts at 22:30 and 02:00',()=>{
  for(const hour of [22.5,2])for(const id of IDS){
    const life=make(()=>at(hour));
    assert.equal(life.ask(id),!refused(id,false),id+' at '+hour);
  }
});

test('only rain still stops a job that is asked for, whatever the hour',()=>{
  for(const id of Object.keys(HOUSE)){
    assert.equal(refused(id,false),false,id);
    assert.equal(refused(id,true),!!HOUSE[id].dry,id);
  }
});

test('of his own accord nothing has changed: no vacuuming or washing out at night',()=>{
  for(const hour of [22,2]){
    assert.equal(allowed('vacuum',hour,false),false);
    assert.equal(allowed('laundry',hour,false),false);
    assert.equal(allowed('takein',hour,false),false);
  }
});

test('a row the owner timed himself is marked asked; the timetable is not',()=>{
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  try{
    add('vacuum','吸地板',2,at(1));
    const rows=edited(storyDay,at(1));
    assert.deepEqual(rows.filter(r=>r.asked).map(r=>[r[0],r[1]]),[[2,'vacuum']]);
    assert.equal(episodes(storyDay,at(1)).filter(e=>e.set).length,1);
  }finally{delete globalThis.localStorage;}
});

test('a job timed for the night is done once, then he goes back to bed',()=>{
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  try{
    add('vacuum','吸地板',2,at(2));
    let now=at(2.01);
    const life=make(()=>now),seen=[];
    for(let i=0;i<9000;i++){now+=100;life.tick(.1,true,false);if(seen.at(-1)!==life.scene)seen.push(life.scene);}
    assert.ok(seen.includes('vacuum'),seen.join());
    assert.equal(seen.at(-1),'sleep',seen.join());
    assert.equal(seen.filter(id=>id==='vacuum').length,1,seen.join());
  }finally{delete globalThis.localStorage;}
});

test('煮飯 and 洗碗 he timed for the night end once done and he goes back to bed; a book by day stays',()=>{
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const run=(id,hour)=>{
    reset(at(12));add(id,id,hour,at(hour));
    let now=at(hour+.01);
    const life=make(()=>now),seen=[];
    for(let i=0;i<9000;i++){now+=100;life.tick(.1,true,false);if(seen.at(-1)!==life.scene)seen.push(life.scene);}
    return seen;
  };
  try{
    for(const id of ['cook','wash'])for(const hour of [2,22,23]){   // 22:00 is 熄燈 itself
      const seen=run(id,hour);
      assert.ok(seen.includes(id),seen.join());
      assert.equal(seen.at(-1),'sleep',id+' at '+hour+': '+seen.join());
      assert.equal(seen.filter(s=>s===id).length,1,seen.join());
    }
    assert.equal(run('tv',23).at(-1),'tv','a programme has no end');
    assert.equal(run('cook',11).at(-1),'cook','by day it runs to the next row, as before');
  }finally{delete globalThis.localStorage;}
});

test('吃飯 he timed for the night is eaten although he had dinner, then he goes back to bed',()=>{
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  try{
    for(const hour of [22,23]){
      reset(at(12));add('eat','吃飯',hour,at(19));
      let now=at(18.99),bed=0;
      const life=make(()=>now),seen=[];
      while(now<at(hour+1)){now+=1000;life.tick(1,true,false);if(now>=at(hour)&&seen.at(-1)!==life.scene)seen.push(life.scene);if(seen.includes('eat')&&life.scene==='sleep')bed||=now;}
      assert.ok(seen.includes('eat'),hour+': '+seen.join());
      assert.equal(seen.at(-1),'sleep',hour+': '+seen.join());
      assert.ok(bed,'eaten and back in bed within the hour, not at 00:00');
    }
  }finally{delete globalThis.localStorage;}
});

test('洗碗 done just before midnight is not begun again at 00:00',async()=>{
  const {createWander}=await import('./owner_wander.js');
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  try{
    add('wash','洗碗',23.5,at(18));
    let now=at(22.9);
    const clock=()=>now,wander=createWander({select:storyAt,clock,random:()=>.4});
    const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){},clock,select:storyAt,wander});
    life.toggle();
    const seen=[];
    for(let i=0;i<72000;i++){now+=100;life.tick(.1,true,false);wander.tick(.1,{ready:true,doing:!!life.activity});if(now>=at(23.5)&&seen.at(-1)!==life.scene)seen.push(life.scene);}
    assert.equal(seen.filter(s=>s==='wash').length,1,seen.join());
    assert.equal(seen.at(-1),'sleep',seen.join());
  }finally{delete globalThis.localStorage;}
});
