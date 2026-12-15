import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {partitionWorld,globalWorld,tileKey} from '../docs/walk3d/world-stream-format.js';
import {loadStreamWorld} from '../docs/walk3d/world-stream-loader.js';
import {WorldStreamCache} from '../docs/walk3d/world-stream-cache.js';
import {createWalkSpace,repairWalkPath} from '../docs/walk3d/dog_walk.js';
import {createOutdoorRoute} from '../docs/walk3d/outdoor.js';

const dir=new URL('../docs/walk3d/',import.meta.url);
const source=await readFile(new URL('world.json',dir));
// JSON assets normalize negative zero when serialized.
const original=JSON.parse(JSON.stringify(JSON.parse(source)));
const base=JSON.parse(await readFile(new URL('stream250/base.json',dir)));
const tiles=partitionWorld(original);
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('generated index preserves all scenery and global collision/route data',async()=>{
  assert.equal(base.stream.sourceHash,createHash('sha256').update(source).digest('hex'));
  assert.equal(base.stream.size,250);
  assert.equal(tileKey(-.01,250),'-1,1');
  assert.equal(base.stream.tiles.length,tiles.size);
  assert.deepEqual(base.buildings,original.buildings.map(({p})=>({p})));
  assert.deepEqual(base.grid,original.grid);
  assert.deepEqual(base.routes.map(r=>r.p),original.routes.map(r=>r.p));
  assert.deepEqual(base.roads.map(r=>r.p),original.roads.map(r=>r.p));
  const {stream,...global}=base;
  assert.deepEqual(global,JSON.parse(JSON.stringify(globalWorld(original))));
  for(const entry of stream.tiles){
    const expected=tiles.get(entry.key);
    assert.deepEqual(entry.bounds,expected.bounds);
    const bytes=await readFile(new URL('stream250/'+entry.file,dir));
    assert.ok(entry.file.includes(createHash('sha256').update(bytes).digest('hex').slice(0,16)));
    assert.deepEqual(JSON.parse(bytes),expected.data);
    const names=new Map([...expected.data.details.points,...expected.data.refs].map(p=>[p.id,p]));
    for(const p of expected.data.details.derived)if(p.class==='storefront')assert.ok(names.has(p.ref));
  }
  // Collision remains available before any scenery request.
  const a=createWalkSpace(original),b=createWalkSpace(base);
  for(const building of original.buildings){
    const [x,z]=building.p[0];
    assert.equal(b.safe(x,z),a.safe(x,z));
  }
});

test('global base preserves repaired paths and outdoor route selection',()=>{
  const a=createWalkSpace(original),b=createWalkSpace(base);
  for(let i=0;i<original.routes.length;i++){
    assert.deepEqual(repairWalkPath(base.routes[i].p,base,b),
      repairWalkPath(original.routes[i].p,original,a));
  }
  for(let i=0;i<2;i++){
    const x=createOutdoorRoute(original,i),y=createOutdoorRoute(base,i);
    assert.deepEqual(y.points,x.points);
    assert.deepEqual(y.wps,x.wps);
  }
});

function diskFetch(calls,fail=()=>false){
  return async(url,options={})=>{
    calls.push(url);
    if(options.signal?.aborted)throw new DOMException('Aborted','AbortError');
    if(fail(url))return new Response('',{status:503});
    const file=url.replace(/^\.\//,'');
    try{return new Response(await readFile(new URL(file,dir)));}catch{return new Response('',{status:404});}
  };
}
test('startup fetches only the base and fetches individual tiles on demand',async()=>{
  const calls=[];
  const {world,loadTile}=await loadStreamWorld({fetchImpl:diskFetch(calls)});
  assert.deepEqual(calls,['./stream250/base.json']);
  const tile=world.stream.tiles[0];
  assert.deepEqual(await loadTile(tile.key),tiles.get(tile.key).data);
  assert.deepEqual(calls,['./stream250/base.json','./stream250/'+tile.file]);
  await assert.rejects(loadTile('unknown'),/Unknown/);
});
test('tile failure shares one full-world recovery and supports later tiles',async()=>{
  const calls=[];
  const {world,loadTile}=await loadStreamWorld({retryDelays:[0,0,0],fetchImpl:diskFetch(calls,u=>u.includes('/tile-'))});
  const [a,b,c]=world.stream.tiles;
  const [one,two]=await Promise.all([loadTile(a.key),loadTile(b.key)]);
  assert.deepEqual(JSON.parse(JSON.stringify(one)),tiles.get(a.key).data);
  assert.deepEqual(JSON.parse(JSON.stringify(two)),tiles.get(b.key).data);
  assert.deepEqual(JSON.parse(JSON.stringify(await loadTile(c.key))),tiles.get(c.key).data);
  assert.equal(calls.filter(u=>u==='./world.json').length,1);
});
test('base failure uses legacy world and abort does not trigger recovery',async()=>{
  const calls=[];
  const {world,loadTile}=await loadStreamWorld({retryDelays:[0,0,0],fetchImpl:diskFetch(calls,u=>u.includes('base.json')),
    fullLoader:async()=>original});
  assert.equal(world.stream.tiles.length,tiles.size);
  const controller=new AbortController();controller.abort();
  await assert.rejects(loadTile(world.stream.tiles[0].key,controller.signal),{name:'AbortError'});
  assert.equal(calls.length,4); // base.json 503 retried 3 times, nothing after the abort
  const calls2=[];
  const stream=await loadStreamWorld({fetchImpl:diskFetch(calls2)});
  await assert.rejects(stream.loadTile(stream.world.stream.tiles[0].key,controller.signal),{name:'AbortError'});
  assert.equal(calls2.length,1);
});
test('scheduler bounds requests and cache, disposes on jumps and route/air switches',async()=>{
  const list=Array.from({length:12},(_,i)=>({key:String(i),bounds:[i*250,0,(i+1)*250,250]}));
  const pending=[],disposed=[],built=[];
  const cache=new WorldStreamCache({tiles:list,limit:3,airLimit:5,concurrency:2,
    load:(key,signal)=>new Promise(resolve=>pending.push({key,signal,resolve})),
    build:(data,key)=>{built.push(key);return key;},dispose:obj=>disposed.push(obj)});
  const flush=async()=>{for(let i=0;i<12;i++){
    await tick();
    for(const p of pending.splice(0))p.resolve(p.key);
    await tick();cache.pump();
  }};
  cache.update([{x:20,z:20}],false,0);
  await tick();
  assert.equal(pending.length,2);
  const old=pending.slice();
  cache.update([{x:2750,z:20}],false,1);
  assert.ok(old.every(p=>p.signal.aborted));
  await flush();
  assert.ok(cache.objects.has('11'));
  assert.ok(cache.data.size<=3);
  assert.ok(cache.objects.size<=3);
  cache.update([{x:1400,z:20}],true,1,{x:2000,z:20});
  await flush();
  assert.ok(cache.objects.size<=5);
  assert.ok(disposed.includes('11'));
  assert.ok(built.includes('11'));
  cache.close();
  assert.equal(cache.objects.size,0);
  assert.equal(cache.pending.size,0);
});
test('failed loads retry after cooldown without blocking other tiles',async()=>{
  let time=0,attempts=0;
  const cache=new WorldStreamCache({tiles:[{key:'a',bounds:[0,0,250,250]}],
    load:async()=>{if(++attempts===1)throw Error('offline');return 'ok';},
    build:data=>data,dispose:()=>{},now:()=>time,retryMs:100});
  cache.update([{x:1,z:1}]);await tick();
  cache.pump();await tick();assert.equal(attempts,1);
  time=100;cache.pump();await tick();cache.pump();
  assert.equal(attempts,2);assert.equal(cache.objects.get('a'),'ok');
  cache.close();
});
