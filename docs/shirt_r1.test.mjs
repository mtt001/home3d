import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {attachAvatarOutfit} from './avatar_outfit.js';
import {makeWardrobe} from './outfit_variants.js';
import {clothSlopes} from './shirt_r1.js';

const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE,skip=!modulePath&&'no Three.js';

test('shown cloth normal map has finite, nonzero slopes inside the patch',()=>{
  const slopes=[.2,.4,.6,.8].flatMap(u=>[.2,.4,.6,.8].flatMap(v=>clothSlopes(u,v)));
  assert.ok(slopes.every(Number.isFinite));
  assert.ok(slopes.some(x=>Math.abs(x)>.0001));
});

test('green shirt remains within budget and restores after other outfits',
  {skip},async()=>{
  const url=pathToFileURL(modulePath);
  const T=await import(url.href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',url).href);
  const bytes=await readFile(new URL('./assets/avatar.glb',import.meta.url));
  const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(
    bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'',resolve,reject));
  const root=new T.Group(),bones={};root.add(gltf.scene);
  gltf.scene.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]=n;});
  attachAvatarOutfit({THREE:T,normalized:root,bones,home:true,cmPerUnit:37});
  const baked=root.getObjectByName('outfit-baked'),g=baked.geometry;
  const parts=baked.userData.parts.filter(p=>/^outfit-(smooth-shirt-torso|continuous-sleeve-|collar$|collar-leaf$|placket$|breast-pocket|pocket-flap$|shirt-button-)/.test(p.name));
  const counts=parts.map(p=>[p.name,p.indexCount/3]);
  // Sleeve meshes also contain the bare forearms, so this is an upper bound.
  const triangles=counts.reduce((sum,[,n])=>sum+n,0);
  assert.ok(triangles<=5000,JSON.stringify(counts));
  const w=g.attributes.skinWeight;
  const drivers=name=>{
    const part=baked.userData.parts.find(p=>p.name==='outfit-'+name);
    const active=new Set();
    for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount;i++)for(let j=0;j<4;j++){
      const k=i*4+j;
      if(w.array[k]>.001)active.add(baked.skeleton.bones[g.attributes.skinIndex.array[k]].name);
    }
    return active;
  };
  const neck=drivers('neck'),front=drivers('placket');
  for(const name of ['Head','Neck','Torso','ShoulderL','ShoulderR'])assert.ok(neck.has(name),name);
  for(const name of ['hem-0','hem-1'])assert.ok(front.has(name),name);
  assert.equal(parts.filter(p=>p.name.startsWith('outfit-shirt-button-')).length,6);
  assert.ok(w.itemSize<=4);
  for(const part of parts)for(let i=part.vertexStart;i<part.vertexStart+part.vertexCount*(part.doubleSided?2:1);i++){
    const sum=w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i);
    assert.ok(Math.abs(sum-1)<1e-5,part.name+' weight '+sum);
  }
  const c=g.attributes.color,torso=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
  assert.ok(c.getY(torso.vertexStart+10)>c.getX(torso.vertexStart+10),'green');
  const before=c.array.slice(),wardrobe=makeWardrobe(root);
  for(const look of ['home','jacket','apron','christmas','sport','sleep','day'])wardrobe.wear(look);
  assert.deepEqual(c.array,before);
});

test('returning to the green shirt restores its surface and lighting',
  {skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar}=await load();
  const wardrobe=makeWardrobe(avatar.root);
  const mesh=avatar.root.getObjectByName('outfit-baked');
  assert.ok(wardrobe.wear('day'));
  const attributes=['position','normal','color'];
  const snapshot=()=>attributes.map(name=>mesh.geometry.attributes[name].array.slice());
  const before=snapshot();
  for(const kind of ['jacket','christmas','home','sport','sleep','apron']){
    assert.ok(wardrobe.wear(kind));
    wardrobe.workAtBlender(true);
    wardrobe.workAtBlender(false);
    assert.ok(wardrobe.wear('day'));
    assert.deepEqual(snapshot(),before,kind);
  }
});
