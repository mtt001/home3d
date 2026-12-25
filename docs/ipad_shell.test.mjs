import test from 'node:test';
import assert from 'node:assert/strict';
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
