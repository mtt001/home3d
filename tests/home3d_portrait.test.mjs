import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {attachAvatarOutfit} from '../docs/avatar_outfit.js';
import {createToonMode} from '../docs/toon.js';

const docs = new URL('../docs/',import.meta.url);
test('portrait uses a bounded lossless WebP and published files contain no reference paths or new large JPEGs',()=>{
  const data=readFileSync(new URL('assets/owner-wash.webp',docs));
  assert.equal(data.toString('ascii',8,16),'WEBPVP8L');
  const bits=data.readUInt32LE(21);
  assert.ok(data.length<=200000 && (bits&16383)<512 && ((bits>>>14)&16383)<512);
  // Only the two pre-existing landscape panoramas exceed this limit.
  const existing={
    'assets/view/facades.jpg':'39b1a4853956ee9db0379d614847b2fc8d0181aa2e3b22c64071b722460a0e13',
    'assets/view/courtyard.jpg':'9f61d439796d3ab8eee08c15bfb2101d1d28cc17d9009a72579405796fb238c8'
  };
  for(const file of readdirSync(docs,{recursive:true,withFileTypes:true})){
    if(!file.isFile())continue;
    const path=file.parentPath+'/'+file.name;
    const bytes=readFileSync(path);
    for(const token of ['參考照片-人物狗狗-20261214','face-extra/','蔡孟達臉部','蔡孟達全身','蔡孟達坐姿','face-07-2025','face-13-2023','face-16-2024','face-24-2024']){
      assert.ok(!bytes.includes(token)&&!bytes.includes(encodeURIComponent(token))&&!path.includes(token),path);
    }
    if(bytes.length>200000 && (/\.jpe?g$/i.test(path)||bytes.readUInt16BE(0)===0xffd8)){
      const key=Object.keys(existing).find(k=>path.endsWith('/docs/'+k));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),existing[key],path);
    }
  }
});

const modulePath=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
test('real outfit morphs ease through play, workout, blink and camera distance and survive toon', {skip:!modulePath},async t=>{
  const url=pathToFileURL(modulePath);
  const THREE=await import(url.href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',url).href);
  const bytes=readFileSync(new URL('assets/avatar.glb',docs));
  const {scene:normalized}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const bones={};
  normalized.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o;});
  for(const key of ['document','location','Image']){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(()=>{if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];});
  }
  globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},createLinearGradient:()=>({addColorStop(){}})})})};
  globalThis.location={search:''};
  globalThis.Image=class {};
  const step=attachAvatarOutfit({THREE,normalized,bones,home:true});
  const mesh=normalized.getObjectByName('outfit-baked');
  const part=name=>mesh.userData.parts.find(p=>p.name==='outfit-'+name);
  // Home trousers carry the waistband in their own hip panels (owner WAIST, 6adcf7a): no separate ring.
  assert.ok(part('placket')&&!part('waistband'));
  const pos=mesh.geometry.attributes.position;
  // Measure the baked portrait in head-local units, independent of bind pose.
  const toHead=new THREE.Matrix4().copy(normalized.getObjectByName('head-fit').matrixWorld)
    .invert().multiply(mesh.matrixWorld);
  const vertices=name=>{
    const {vertexStart,vertexCount}=part(name);
    return Array.from({length:vertexCount},(_,n)=>{
      const i=vertexStart+n;
      const point=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(toHead);
      return {...point,green:mesh.geometry.attributes.color.getY(i)};
    });
  };
  const hair=vertices('swept-side-part'), face=vertices('oval-face');
  for(const sign of [-1,1]){
    const temple=hair.filter(v=>sign*v.x>.3 && v.y<.46 && v.z>0);
    assert.ok(temple.some(v=>v.green>.28) && temple.some(v=>v.green<.16),
      'each temple mixes grey with dark hair');
  }
  const span=points=>Math.max(...points.map(v=>v.x))-Math.min(...points.map(v=>v.x));
  const jaw=span(face.filter(v=>Math.abs(v.y+.30)<.032))/span(face);
  assert.ok(jaw>.77 && jaw<.87,'full lower jaw still tapers below cheekbones');
  assert.ok(span(vertices('nose'))>.168,'slightly wider nasal base');
  assert.equal(mesh.geometry.attributes.uv.count,pos.count);
  const rest=pos.array.slice();
  let last=rest.slice(), peak=0, maxStep=0, triangles=0, meshTriangles=0;
  normalized.traverseVisible(o=>{
    if(!o.isMesh)return;
    const g=o.geometry;
    meshTriangles+=(g.index?.count??g.attributes.position.count)/3;
    if(Array.isArray(o.material))for(const group of g.groups){
      if(o.material[group.materialIndex].visible)triangles+=group.count/3;
    } else if(o.material.visible)triangles+=(g.index?.count??g.attributes.position.count)/3;
  });
  assert.ok(triangles<=27000);
  assert.ok(meshTriangles<=27000,'budget includes hidden material groups on visible meshes');
  for(let frame=0;frame<280;frame++){
    const s=step(1/60,frame<80,frame>=150?1:0,frame<90 ? .6 : null,1);
    peak=Math.max(peak,s.blink);
    if(frame===70)assert.ok(s.joy>.99&&s.down>.005);
    if(frame===260)assert.ok(s.strain>.99&&s.joy<.01);
    const range=pos.updateRanges[0];
    for(let i=range.start;i<range.start+range.count;i++){
      maxStep=Math.max(maxStep,Math.abs(last[i]-pos.array[i]));
      last[i]=pos.array[i];
    }
  }
  assert.ok(peak>.98&&maxStep>0&&maxStep<.012);
  const camera=new THREE.PerspectiveCamera();
  camera.position.z=500;camera.updateMatrixWorld();
  mesh.onBeforeRender(null,normalized,camera);
  for(let i=0;i<120;i++)step(1/60,true,0,null,1);
  assert.deepEqual(pos.array,rest);
  const original=mesh.material;
  const toon=createToonMode(THREE,normalized,{setAttribute(){},addEventListener(){},classList:{toggle(){}}});
  toon.setEnabled(true);
  assert.ok(mesh.material.isMeshToonMaterial&&original.map?.isTexture);
  assert.equal(mesh.material.map,original.map);
  toon.setEnabled(false);
  assert.equal(mesh.material,original);
  t.diagnostic(JSON.stringify({triangles,meshTriangles,maxStep,peak}));
});
