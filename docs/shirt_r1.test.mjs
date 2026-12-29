import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {attachAvatarOutfit} from './avatar_outfit.js';
import {makeWardrobe} from './outfit_variants.js';
import {clothSlopes} from './shirt_r1.js';

test('shown cloth normal map has finite, nonzero slopes inside the patch',()=>{
  const slopes=[.2,.4,.6,.8].flatMap(u=>[.2,.4,.6,.8].flatMap(v=>clothSlopes(u,v)));
  assert.ok(slopes.every(Number.isFinite));
  assert.ok(slopes.some(x=>Math.abs(x)>.0001));
});

test('green shirt remains within budget and restores after other outfits',
  {skip:!process.env.THREE_MODULE},async()=>{
  const url=pathToFileURL(process.env.THREE_MODULE);
  const T=await import(url.href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',url).href);
  const bytes=await readFile(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',resolve,reject));
  const root=new T.Group(),bones={};root.add(gltf.scene);
  gltf.scene.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  console.log('Neck and shoulder bones',Object.keys(bones).filter(k=>/neck|shoulder|head|torso/.test(k)));
  const start=performance.now();
  attachAvatarOutfit({THREE:T,normalized:root,bones,home:true,cmPerUnit:37});
  const ms=performance.now()-start;
  const baked=root.getObjectByName('outfit-baked'),g=baked.geometry;
  const parts=baked.userData.parts.filter(p=>/^outfit-(smooth-shirt-torso|continuous-sleeve-|collar$|collar-leaf$|placket$|breast-pocket|pocket-flap$|shirt-button-)/.test(p.name));
  const counts=parts.map(p=>[p.name,p.indexCount/3]);
  // Sleeve meshes also contain the bare forearms, so this is an upper bound.
  const triangles=counts.reduce((sum,[,n])=>sum+n,0);
  assert.ok(triangles<=5000,JSON.stringify(counts));
  const w=g.attributes.skinWeight;
  for(const part of parts)for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount*(part.doubleSided?2:1);i++){
    const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
    assert.ok(Math.abs(sum-1)<1e-5,part.name+' weight '+sum);
  }
  const c=g.attributes.color,torso=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  assert.ok(c.getY(torso.vertexStart+10)>c.getX(torso.vertexStart+10),'green');
  const before=c.array.slice(),wardrobe=makeWardrobe(root);
  for(const look of ['home','jacket','apron','sport','sleep','day'])wardrobe.wear(look);
  assert.deepEqual(c.array,before);
  console.log('R1 triangles upper bound',triangles,counts,'construction ms',ms.toFixed(2));
});
