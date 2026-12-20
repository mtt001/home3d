import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url));
test('install metadata keeps the Pages subdirectory and real maskable and touch icons',()=>{
  const manifest=JSON.parse(read('manifest.webmanifest'));
  for(const key of ['start_url','scope','id'])assert.equal(manifest[key],'./');
  assert.equal(manifest.display,'standalone');
  assert.ok(manifest.icons.some(i=>i.purpose==='maskable'));
  for(const {src,sizes} of [...manifest.icons,{src:'apple-touch-icon.png',sizes:'180x180'}]){
    const data=read(src);
    if(src.endsWith('.png'))assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),sizes);
  }
});
test('offline document only takes over failed home navigations and never stores the app',async()=>{
  const scope='https://example.test/home3d/',handlers={};
  let online=false;
  vm.runInNewContext(String(read('asset_sw.js')),{URL,Response,self:{registration:{scope},addEventListener:(k,v)=>handlers[k]=v},
    fetch:async()=>{if(!online)throw Error('offline');return new Response('live');}});
  function get(path,mode='navigate'){
    let result;
    handlers.fetch({request:{url:new URL(path,scope).href,method:'GET',mode,headers:new Headers()},respondWith:r=>result=r});
    return result;
  }
  for(const url of ['','index.html?device=ipad13']){
    const r=await get(url);
    assert.equal(r.headers.get('cache-control'),'no-store');
    assert.match(await r.text(),/重新連線/);
  }
  for(const url of ['walk3d/','../','build.json','fpv.js'])assert.equal(get(url),undefined);
  assert.equal(get('','cors'),undefined);
  online=true;assert.equal(await (await get('')).text(),'live');
});

import {limitTier,tiers} from './render_quality.js';
test('quality limits never raise an adaptive or device cap',()=>{
  for(const tier of tiers){
    assert.equal(limitTier(tier,NaN,false),tier);
    assert.equal(limitTier(tier,3,false),tier);
    assert.equal(limitTier(tier,0,false),tiers[0]);
    assert.ok(limitTier(tier,3,true).dpr<=1);
  }
  assert.equal(limitTier(tiers[3],2,false),tiers[2]);
});
