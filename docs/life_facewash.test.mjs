import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {facewashBeat} from './life_facewash.js';
import {parse} from './nl_grammar.js';
import {station,createLife} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {counterShot} from './life_camera.js';

test('face washing is a command, finished sentences are not, and hand washing stays honest',()=>{
  for(const text of ['洗臉','洗一下臉','洗洗臉','去洗臉','把臉洗一下'])
    assert.equal(parse(text).steps?.[0]?.kind,'facewash',text);
  for(const text of ['臉洗好了','洗臉好了','我洗臉了'])
    assert.notEqual(parse(text).steps?.[0]?.kind,'facewash',text);
  assert.match(parse('洗手').error,/洗手還不會/);
});
test('two lifts, towel return and interruption close the tap',()=>{
  assert.equal(facewashBeat(5.5).lift,1);
  assert.equal(facewashBeat(10.5).lift,1);
  assert.equal(facewashBeat(8.1).lift,0);
  assert.equal(facewashBeat(17).towel,1);
  assert.equal(facewashBeat(22).towel,0);
  for(let t=0;t<=24;t+=1/60){
    for(const n of Object.values(facewashBeat(t)))assert.ok(n>=0&&n<=1);
    assert.equal(facewashBeat(t,3.4).tap,0);
    assert.equal(facewashBeat(t,3.4).bend,0);
  }
});
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);
test('the basin is reachable from four household locations',()=>{
  for(const id of ['tv','desk','sleep','cook']){
    const from=station(id,M.furniture,nav,nav.spawn());
    assert.ok(from,id);
    const s=station('facewash',M.furniture,nav,from.end);
    assert.ok(s,id);assert.equal(s.itemId,'浴廁-1');assert.equal(s.lasts,24);
    assert.ok(nav.free(s.end.x,s.end.y));
  }
});
test('asking and stopping retain cleanup before release',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    const s=station('facewash',M.furniture,nav,nav.nearestFree({x:700,y:300}));
    const life=createLife({host:{append(){},dataset:{}},begin:()=>structuredClone(s),stop(){}});
    for(const t of [.1,1,2,4,5.5,7,8.5,10,12,13.5,15,18,20,22]){
      assert.ok(life.ask('facewash'));
      for(let f=0;f<Math.ceil(t*60);f++)life.tick(1/60,true,false);
      life.cancel();
      for(let f=0;f<360;f++)life.tick(1/60,true,false);
      assert.equal(life.scene,null);assert.equal(life.pose,null);
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
});

test('an owner wash counts for the morning or evening row',()=>{
  const saved=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};globalThis.document={createElement:()=>({style:{}})};
  try{
    for(const hour of ['05:37','21:51']){
      const calls=[];
      const life=createLife({host:{append(){},dataset:{}},clock:()=>Date.parse('2027-01-01T'+hour+':00+08:00'),
        begin:id=>{calls.push(id);return station(id,M.furniture,nav,nav.spawn());},stop(){}});
      assert.ok(life.ask('facewash'));life.settle();
      for(let f=0;f<27*60;f++)life.tick(1/60,true,false);
      assert.equal(calls.filter(id=>id==='facewash').length,1,hour);
    }
  }finally{[globalThis.window,globalThis.document]=saved;}
});

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('sculpted palms and towel meet the fitted face',{skip:!three},async()=>{
  const {probe,verifyFacewash}=await import('../tools/life_facewash_probe.mjs');
  verifyFacewash(await probe({quick:true}),{quick:true});
});

test('the basin camera stays on the same side throughout the action',()=>{
  const s=station('facewash',M.furniture,nav,nav.spawn());
  const a=counterShot({...s,t:5,id:'facewash'}),b=counterShot({...s,t:18,id:'facewash'});
  assert.deepEqual(a,b);assert.ok(a.urgent);assert.ok(a.eye.y> a.aim.y);
});
