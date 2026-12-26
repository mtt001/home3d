import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {retrying,fetchData} from '../docs/asset_stream.js';

async function serve(t,answers){
  const real=globalThis.fetch,waits=[];let asked=0;
  t.after(()=>{globalThis.fetch=real;});
  globalThis.fetch=async()=>{
    const answer=answers[Math.min(asked++,answers.length-1)];
    if(answer==='drop')throw TypeError('Failed to fetch');
    if(answer==='cut')return new Response('{"a":',{status:200});
    return new Response(answer===200?'{"a":1}':'<h1>no</h1>',{status:answer});
  };
  let value,error;
  try{value=await fetchData('model.json',r=>r.json(),undefined,async ms=>{waits.push(ms);});}
  catch(e){error=e;}
  return {value,error,asked,waits};
}
for(const first of [503,429,'drop','cut'])test('one '+first+' then success',async t=>{
  const r=await serve(t,[first,200]);
  assert.deepEqual([r.value,r.asked,r.waits],[{a:1},2,[600]]);
});
test('no wait when all is well',async t=>{
  const r=await serve(t,[200]);assert.deepEqual([r.asked,r.waits],[1,[]]);
});
test('always 503: three tries, then the error',async t=>{
  const r=await serve(t,[503]);
  assert.equal(r.error.status,503);assert.deepEqual([r.asked,r.waits],[3,[600,1800]]);
});
test('a 404 is not asked for again',async t=>{
  const r=await serve(t,[404]);
  assert.equal(r.error.status,404);assert.deepEqual([r.asked,r.waits],[1,[]]);
});
test('a loader error carries its response: 404 final, 503 retried; a time limit is final',async()=>{
  for(const [error,tries] of [[{response:{status:404}},1],[{response:{status:503}},3],[{name:'TimeoutError'},1]]){
    let n=0;
    await assert.rejects(retrying(async()=>{n++;throw error;},async()=>{}));
    assert.equal(n,tries);
  }
});

const boot=readFileSync(new URL('../docs/boot_note.js',import.meta.url),'utf8');
/** One load of the page; `store` is the tab's sessionStorage, kept across reloads. */
function load(store){
  const note={textContent:'正在載入房間…',dataset:{}},root={dataset:{}},listeners={},timers=[];
  let changed,reloads=0;const window={};
  vm.runInNewContext(boot,{window,document:{documentElement:root,querySelector:()=>note},
    sessionStorage:store,location:{reload:()=>reloads++},
    MutationObserver:class{constructor(f){changed=f;}observe(){}},
    setTimeout:(f,ms)=>timers.push({f,ms}),clearTimeout(){},
    addEventListener:(type,f)=>{listeners[type]=f;}});
  return {note,root,reloads:()=>reloads,
    fail:()=>listeners.error({target:{tagName:'SCRIPT'}}),touch:()=>listeners.pointerdown({}),
    run:()=>timers.filter(x=>x.ms===1500).forEach(x=>x.f()),
    draw(){root.dataset.home3dDrawn='true';changed();}};
}
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};

test('the first failure reloads once, the second says so and stays',()=>{
  const store=storage(),a=load(store);
  a.fail();a.fail();
  assert.match(a.note.textContent,/再試一次/);assert.ok(!('failed' in a.note.dataset));
  a.run();assert.equal(a.reloads(),1);
  for(let i=0;i<3;i++){
    const b=load(store);b.fail();b.run();
    assert.match(b.note.textContent,/室內場景載入失敗/);assert.ok('failed' in b.note.dataset);
    assert.equal(b.reloads(),0);
  }
});
test('a picture clears the mark; after it nothing reloads',()=>{
  const store=storage(),a=load(store);a.fail();a.run();
  const b=load(store);b.draw();b.fail();b.run();assert.equal(b.reloads(),0);
  const c=load(store);c.fail();c.run();assert.equal(c.reloads(),1);
});
test('no reload while the page is in use',()=>{
  const a=load(storage());a.touch();a.fail();a.run();
  assert.equal(a.reloads(),0);assert.match(a.note.textContent,/載入失敗/);
  const b=load(storage());b.fail();b.touch();b.run();
  assert.equal(b.reloads(),0);assert.ok('failed' in b.note.dataset);
});
test('no storage, no reload',()=>{
  const broken={getItem(){throw Error('blocked');},setItem(){},removeItem(){}};
  for(const store of [broken,{getItem:()=>null,setItem(){},removeItem(){}}]){
    const a=load(store);a.fail();a.run();assert.equal(a.reloads(),0);assert.match(a.note.textContent,/載入失敗/);
  }
});
