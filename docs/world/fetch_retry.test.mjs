import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchWithRetry,fetchJson,retryAsync} from './fetch_retry.js';
import {loadStreamWorld} from '../walk3d/world-stream-loader.js';

const res=(status,body={})=>({status,ok:status>=200&&status<300,json:async()=>body});
const seq=(...steps)=>{
  const calls=[];
  const fn=async(url,init)=>{
    calls.push(url);
    const step=steps[Math.min(calls.length-1,steps.length-1)];
    if(step instanceof Error)throw step;
    return step;
  };
  fn.calls=calls;return fn;
};
const opts=fetchImpl=>({fetchImpl,sleep:async()=>{},random:()=>0});

test('503, 503, 200 succeeds on the third attempt',async()=>{
  const f=seq(res(503),res(503),res(200,{a:1}));
  assert.deepEqual(await fetchJson('x',{},opts(f)),{a:1});
  assert.equal(f.calls.length,3);
});
test('backoff delays are 0.5 s, 1.5 s, 4 s plus jitter',async()=>{
  const waits=[],f=seq(res(503));
  const r=await fetchWithRetry('x',{},{fetchImpl:f,sleep:async ms=>{waits.push(ms);},random:()=>0});
  assert.equal(r.status,503);assert.equal(f.calls.length,4);
  assert.deepEqual(waits,[500,1500,4000]);
});
test('404 is never retried',async()=>{
  const f=seq(res(404));
  const r=await fetchWithRetry('x',{},opts(f));
  assert.equal(r.status,404);assert.equal(f.calls.length,1);
  await assert.rejects(fetchJson('x',{},opts(f)),/404/);
});
test('429 retried; network errors retried then thrown',async()=>{
  const f=seq(res(429),res(200,{ok:1}));
  assert.deepEqual(await fetchJson('x',{},opts(f)),{ok:1});
  const n=seq(new TypeError('net'),new TypeError('net'),res(200,{n:1}));
  assert.deepEqual(await fetchJson('x',{},opts(n)),{n:1});
  const bad=seq(new TypeError('down'));
  await assert.rejects(fetchWithRetry('x',{},opts(bad)),/down/);
  assert.equal(bad.calls.length,4);
});
test('abort stops retrying, also while waiting',async()=>{
  const c=new AbortController();
  const f=seq(res(503));
  const p=fetchWithRetry('x',{signal:c.signal},{fetchImpl:f,random:()=>0,
    sleep:(ms,signal)=>new Promise((_,rej)=>{c.abort();rej(new DOMException('Aborted','AbortError'));})});
  await assert.rejects(p,{name:'AbortError'});
  assert.equal(f.calls.length,1);
  const pre=new AbortController();pre.abort();
  await assert.rejects(fetchWithRetry('x',{signal:pre.signal},opts(seq(res(200)))),{name:'AbortError'});
  const f2=async()=>{throw new DOMException('Aborted','AbortError');};
  await assert.rejects(fetchWithRetry('x',{},opts(f2)),{name:'AbortError'});
});
test('retryAsync reruns a failed setup step once',async()=>{
  let n=0;
  assert.equal(await retryAsync(async()=>{if(++n<2)throw Error('import failed');return 'ok';},{sleep:async()=>{}}),'ok');
  n=0;
  await assert.rejects(retryAsync(async()=>{n++;throw Error('x');},{sleep:async()=>{}}),/x/);
  assert.equal(n,2);
});

const tile={buildings:[],trees:[],details:{points:[],lines:[],derived:[]},refs:[]};
const base={stream:{version:1,size:250,tiles:[{key:'0,0',file:'tile-0_0-0123456789abcdef.json',bounds:[0,0,250,250]}]},
  grid:{},buildings:[],routes:[]};
test('stream loader: transient tile 503 is retried without the world.json fallback',async()=>{
  const seen=[];let tileTries=0;
  const fetchImpl=async url=>{
    seen.push(url);
    if(url.endsWith('base.json'))return res(200,base);
    if(url.includes('tile-0_0')&&++tileTries<3)return res(503);
    if(url.includes('tile-0_0'))return res(200,tile);
    throw Error('unexpected '+url);
  };
  const {loadTile}=await loadStreamWorld({baseUrl:'./stream250/base.json',fetchImpl,retryDelays:[0,0,0]});
  assert.deepEqual(await loadTile('0,0'),tile);
  assert.equal(tileTries,3);
  assert.ok(!seen.some(u=>u.includes('world.json')));
});
test('stream loader: a tile that fails all retries is requested again later',async()=>{
  let fail=true,tileCalls=0;
  const fetchImpl=async url=>{
    if(url.endsWith('base.json'))return res(200,base);
    if(url.includes('tile-0_0')){tileCalls++;return fail?res(503):res(200,tile);}
    return res(503); // world.json recovery also down
  };
  const {loadTile}=await loadStreamWorld({baseUrl:'./stream250/base.json',fetchImpl,retryDelays:[0,0,0]});
  await assert.rejects(loadTile('0,0'));
  const first=tileCalls;assert.equal(first,4);
  fail=false;
  assert.deepEqual(await loadTile('0,0'),tile);
  assert.equal(tileCalls,first+1);
});
