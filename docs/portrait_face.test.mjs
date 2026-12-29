// His eyes at a distance, and the loose locks over his forehead (owner: a kind, relaxed face).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {gunzipSync, gzipSync} from 'node:zlib';
import {decodePortrait, EYE_OPEN} from './owner_portrait.js';
import {EYE, LOCKS, turned, onFace, packLevels, unpackLevels, smoothHairEdges} from './portrait_lod.js';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!three;

test('distant levels keep every eye and lid-rim triangle and drop the loose locks', {skip}, async()=>{
  const T=await import(three);
  const bytes=gunzipSync(readFileSync(new URL('./assets/owner-v7-b1.bin',import.meta.url)));
  const g=decodePortrait(T,Uint8Array.from(bytes).buffer,unpackLevels(Uint8Array.from(gunzipSync(readFileSync(new URL('./assets/owner-v7-r5-levels.bin',import.meta.url)))).buffer),true);
  const ix=g.index.array, d=g.attributes.aDetail, p=g.attributes.position;
  const at=i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.floor(v/1e-5)).join();
  const rim=i=>d.getW(i)<-1.5||d.getW(i)>0&&d.getZ(i)>.24
    &&Math.abs(Math.abs(d.getX(i))-EYE.x)<EYE.rx&&Math.abs(d.getY(i)-EYE.y)<EYE.ry;
  const run=name=>{
    const [start,count]=g.userData.levels[name], rims=new Set(); let locks=0;
    for(let i=start;i<start+count;i+=3){
      const t=[ix[i],ix[i+1],ix[i+2]];
      const q=t.map(at);   // the scan repeats some points: such a triangle has no area
      if(t.every(rim)&&new Set(q).size===3)rims.add(q.join(' '));
      if(t.some(v=>v>=LOCKS&&v<89661))locks++;
    }
    return {rims,locks};
  };
  const near=run('near');
  assert.ok(near.rims.size>3000,'eyes found');
  for(const name of ['mid','far']){
    const level=run(name);
    assert.equal([...near.rims].filter(t=>!level.rims.has(t)).length,0,name+' lost eye triangles');
    assert.equal(level.locks,0,name+' draws a loose lock');
  }
});

test('the lids rest a little open and his two eyes are matched', ()=>{
  assert.ok(EYE_OPEN.right>0&&EYE_OPEN.right<.3);
  assert.ok(EYE_OPEN.left>EYE_OPEN.right&&EYE_OPEN.left<.35);
  const source=readFileSync(new URL('./owner_portrait.js',import.meta.url),'utf8');
  assert.match(source,/shut=life\.y\*\(1\.\+wider\)-wider/);   // a full blink still closes: 1*(1+w)-w = 1
});

test('no triangle of the face is turned over at any level or smile strength', {skip}, async()=>{
  const T=await import(three);
  const bytes=gunzipSync(readFileSync(new URL('./assets/owner-v7-b1.bin',import.meta.url)));
  const g=decodePortrait(T,Uint8Array.from(bytes).buffer,unpackLevels(Uint8Array.from(gunzipSync(readFileSync(new URL('./assets/owner-v7-r5-levels.bin',import.meta.url)))).buffer),true), ix=g.index.array;
  // Clustering left 390 (mid) and 227 (far) of them round the mouth, nose and eyes: dark smudges from across a room.
  for(const [name,most] of [['near',Infinity],['mid',47200],['far',19300]]){
    const [start,count]=g.userData.levels[name];
    let bad=0,face=0;
    for(let i=start;i<start+count;i+=3){
      const t=[ix[i],ix[i+1],ix[i+2]];
      if(!t.some(v=>onFace(g,v)))continue;
      face++;
      if(turned(g,...t))bad++;
    }
    assert.ok(face>5000,name+' has a face');
    assert.equal(bad,0,name+' turns triangles over');
    assert.ok(count/3<most,`${name} draws ${count/3} triangles`);
  }
});

// After a change to the thinning, save the list again: HOME3D_SAVE_LEVELS=1 node --test portrait_face.test.mjs
test('the saved distant levels are what the thinning gives', {skip}, async()=>{
  const T=await import(three), file=new URL('./assets/owner-v7-r5-levels.bin',import.meta.url);
  const bytes=Uint8Array.from(gunzipSync(readFileSync(new URL('./assets/owner-v7-b1.bin',import.meta.url)))).buffer;
  const made=decodePortrait(T,bytes,undefined,true), list=packLevels(made);
  if(process.env.HOME3D_SAVE_LEVELS)writeFileSync(file,gzipSync(Buffer.from(list.buffer),{level:9}));
  const saved=Uint8Array.from(gunzipSync(readFileSync(file))).buffer;
  assert.deepEqual(new Int32Array(saved),list);
  const loaded=decodePortrait(T,bytes,unpackLevels(saved),true);
  assert.deepEqual(loaded.userData.levels,made.userData.levels);
  assert.deepEqual(loaded.index.array,made.index.array);
});

test('smoothing the parting moves only edge points of the hair caps and adds nothing', {skip}, async()=>{
  const T=await import(three);
  const bytes=gunzipSync(readFileSync(new URL('./assets/owner-v7-b1.bin',import.meta.url)));
  const g=decodePortrait(T,Uint8Array.from(bytes).buffer,unpackLevels(Uint8Array.from(gunzipSync(readFileSync(new URL('./assets/owner-v7-r5-levels.bin',import.meta.url)))).buffer),true), {mid}=g.userData.levels;
  const index=g.index.array, p=g.attributes.position, d=g.attributes.aDetail;
  const before=p.array.slice(), triangles=index.length;
  assert.ok(smoothHairEdges(g,index.subarray(mid[0],mid[0]+mid[1]),1)>0);
  assert.equal(g.index.array.length,triangles);
  for(let i=0;i<p.count;i++){
    if(!before.slice(i*3,i*3+3).some((v,k)=>v!==p.array[i*3+k]))continue;
    assert.ok(d.getW(i)<-.5&&d.getW(i)>-1.5,`vertex ${i} is not hair`);
  }
});
