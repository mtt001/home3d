import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../docs/'+file,import.meta.url),'utf8');
test('Pages worker only caches models keyed by full build SHA',async()=>{
  assert.match(read('index.html'),/homeAssetSHA=sha/);
  assert.match(read('asset_stream.js'),/set\('build',globalThis.homeAssetSHA\)/);
  const scope='https://example.test/home3d/',handlers={},stores=new Map();
  let loads=0;
  const caches={async open(k){
    if(!stores.has(k))stores.set(k,new Map());
    const m=stores.get(k);
    return {match:r=>m.get(r.url),put:(r,v)=>m.set(r.url,v)};
  },keys:()=>[...stores.keys()],delete:k=>stores.delete(k)};
  vm.runInNewContext(read('asset_sw.js'),{URL,caches,self:{registration:{scope},addEventListener:(k,v)=>handlers[k]=v},
    fetch:async()=>new Response(String(++loads))});
  function request(path){
    let response;
    handlers.fetch({request:new Request(new URL(path,scope)),respondWith:p=>response=p});
    return response;
  }
  const name='assets/avatar.opt.glb';
  for(const path of ['','build.json','index.html','fpv.js',name,'../'+name+'?build='+'a'.repeat(40)])assert.equal(request(path),undefined);
  for(const letter of ['a','a','b'])await request(name+'?build='+letter.repeat(40));
  assert.equal(loads,2);
  assert.equal(stores.size,1);
});
