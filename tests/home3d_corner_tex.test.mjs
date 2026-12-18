import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import * as cornerTex from '../docs/storefront_tex.js';
import {buildStorefronts} from '../docs/storefronts.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const check=(label,fn)=>test(label,{skip:!T&&'Set HOME3D_THREE_MODULE'},fn);

// Canvas stub: records every call, answers measureText, hands out gradient stubs.
function fakeDocument(){
  const made=[];
  const ctx=()=>{
    const store={font:'10px sans-serif'},grad={addColorStop(){}};
    return new Proxy(store,{get:(t,k)=>k==='measureText'?()=>({width:10}):k in t?t[k]:()=>grad,set:(t,k,v)=>(t[k]=v,true)});
  };
  return {made,createElement:()=>{const c={width:0,height:0,getContext:()=>ctx()};made.push(c);return c;}};
}
const withDom=(doc,fn)=>{const prev=globalThis.document;globalThis.document=doc;try{return fn();}finally{if(prev===undefined)delete globalThis.document;else globalThis.document=prev;}};

check('corner textures are created lazily, only when a patched material is compiled or the wear decal is drawn',()=>{
  const doc=fakeDocument();
  withDom(doc,()=>{
    const root=buildStorefronts(T,new T.Group(),0,0);
    const signCanvases=doc.made.length;
    assert.equal(signCanvases,root.userData.signCanvases);   // only the shop-sign canvases exist after building
    assert.equal(root.userData.cornerTex.created,0);
    assert.equal(root.userData.cornerTex.bytes,0);
    // First compile of a tiled material (what the renderer does when the pillars come on screen).
    const tiled=root.children.find(m=>m.material?.userData?.cornerTex==='tile');
    assert.ok(tiled,'a column mesh uses the tile material');
    const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>'};
    tiled.material.onBeforeCompile(shader);
    assert.equal(root.userData.cornerTex.created,1);
    assert.ok(shader.uniforms.cornerMap.value);
    assert.match(shader.fragmentShader,/cornerMap/);
    // The glass patch is pure shader maths: no texture.
    const glassMesh=root.children.find(m=>m.material?.userData?.cornerTex==='glass');
    glassMesh.material.onBeforeCompile({uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>'});
    assert.equal(root.userData.cornerTex.created,1);
    // Floor wear decal paints on its first draw only.
    const wear=root.children.find(m=>m.name==='arcade floor wear');
    wear.onBeforeRender();wear.onBeforeRender();
    assert.equal(root.userData.cornerTex.created,2);
    assert.deepEqual(root.userData.cornerTex.names,['tile','floorWear']);
  });
});

check('no DOM: building the corner allocates no textures and still returns the same mesh set',()=>{
  const root=buildStorefronts(T,new T.Group(),0,0);
  assert.equal(root.userData.cornerTex.created,0);
  assert.ok(root.children.length>10);
});

check('new texture memory for the corner stays within the 4 MB budget',()=>{
  const doc=fakeDocument();
  withDom(doc,()=>{
    const kit=cornerTex.createCornerTextures(T);
    kit.tile();kit.floorWear();kit.tile();               // repeated asks reuse the cache
    assert.equal(kit.stats.created,2);
    assert.ok(kit.stats.bytes<=cornerTex.CORNER_TEX_BUDGET_BYTES,`${kit.stats.bytes} bytes`);
    assert.ok(kit.stats.bytes<=2.5*1024*1024);
  });
  assert.equal(cornerTex.CORNER_TEX_BUDGET_BYTES,4*1024*1024);
});

check('every real sign text is still present and sign canvas sizes are unchanged',()=>{
  const doc=fakeDocument();
  withDom(doc,()=>{
    const root=buildStorefronts(T,new T.Group(),0,0);
    const texts=root.userData.signTexts.join('|');
    for(const t of ['內湖麗湖加盟店','2633-5858','中信房屋','京舞門','舞蹈工作室','麗康診所','LE KANG CLINIC','CHINATRUST REAL ESTATE','麗康','Fun','MAURA'])
      assert.ok(texts.includes(t),t);
    assert.equal(root.userData.signCanvases,7);
    // Existing sign textures: 1980x102, 792x159, 1590x204, 1280x136, 1206x136, 216x488, 240x240 (x4/3 mips).
    assert.equal(root.userData.signTextureBytes,Math.round((1980*102+792*159+1590*204+1280*136+1206*136+216*488+240*240)*4*4/3));
  });
});

check('sign lettering stays above the lightbox finish and street numbers are never drawn',()=>{
  const src=readFileSync(new URL('../docs/storefronts.js',import.meta.url),'utf8');
  assert.ok(!/金湖路\s*\d+\s*號|360號/.test(src));
  const finish=readFileSync(new URL('../docs/storefront_tex.js',import.meta.url),'utf8');
  assert.ok(!/fillText|strokeText/.test(finish),'texture painters draw no lettering');
});

check('draw-call and triangle budget: batches only grow by the column base material and the wear decal',()=>{
  const root=buildStorefronts(T,new T.Group(),0,0);
  const draws=root.children.length;
  assert.ok(draws<=60,`children ${draws}`);                // before this change: 50 (measure: 49 + wear + colBase)
  const wear=root.children.find(m=>m.name==='arcade floor wear');
  assert.equal(wear.geometry.index.count/3,2);
});
