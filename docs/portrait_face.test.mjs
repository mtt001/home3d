// His eyes at a distance, and the loose locks over his forehead (owner: a kind, relaxed face).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodePortrait, EYE_OPEN} from './owner_portrait.js';
import {EYE, LOCKS, turned, onFace} from './portrait_lod.js';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!three;

test('distant levels keep every eye and lid-rim triangle and drop the loose locks', {skip}, async()=>{
  const T=await import(three);
  const bytes=gunzipSync(readFileSync(new URL('./assets/owner-v7-r5.bin',import.meta.url)));
  const g=decodePortrait(T,Uint8Array.from(bytes).buffer);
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
  const bytes=gunzipSync(readFileSync(new URL('./assets/owner-v7-r5.bin',import.meta.url)));
  const g=decodePortrait(T,Uint8Array.from(bytes).buffer), ix=g.index.array;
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
