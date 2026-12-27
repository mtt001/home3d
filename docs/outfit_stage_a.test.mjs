import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import { makeWardrobe, LOOKS } from './outfit_variants.js';

test('Stage A looks reuse the baked figure and restore every attribute', {skip:!process.env.HOME3D_THREE_MODULE}, async()=>{
  const url=pathToFileURL(process.env.HOME3D_THREE_MODULE);
  const THREE=await import(url.href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',url).href);
  const {attachAvatarOutfit}=await import('./avatar_outfit.js');
  const bytes=await readFile(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',ok,no));
  const root=new THREE.Group(),bones={};root.add(gltf.scene);
  gltf.scene.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  attachAvatarOutfit({THREE,normalized:root,bones,home:true});
  const mesh=root.getObjectByName('outfit-baked'),g=mesh.geometry,w=makeWardrobe(root);
  const names=['position','normal','color','bodyRegion'];
  const day=names.map(n=>g.attributes[n].array.slice());
  let draws=0;root.traverse(n=>{if(n.isMesh)draws++;});
  const count=g.index.count;
  for(const look of ['home','jacket','apron','christmas','sport','sleep']){
    assert.ok(look in LOOKS);
    const start=performance.now();
    assert.ok(w.wear(look));
    console.log(look, (performance.now()-start).toFixed(2)+' ms', count/3+' baked triangles');
    assert.equal(w.worn,look);
    assert.ok(names.every(n=>g.attributes[n].array.every(Number.isFinite)),look);
    assert.ok(g.attributes.color.array.some((v,i)=>v!==day[2][i]),look);
    assert.equal(g.index.count,count);
    let now=0;root.traverse(n=>{if(n.isMesh)now++;});assert.equal(now,draws);
    w.wear('day');
    names.forEach((n,i)=>assert.deepEqual(g.attributes[n].array,day[i],look+' '+n));
  }
});
