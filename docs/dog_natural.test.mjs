// The dogs look and move like dogs: a whole-body shake, a hind paw that reaches the ear, a braced tug,
// a tail that sleeps when they do, plume tails and 瑪吉's tan markings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const DOGS=[['狗-1','maji',24],['狗-2','sara',23]];

async function load(id,file){
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig}=await import('./dog_rig.js');
  const {GLTFLoader}=await import(pathToFileURL(path.join(path.dirname(path.dirname(modulePath)),'examples/jsm/loaders/GLTFLoader.js')).href);
  const bytes=readFileSync(new URL(`./assets/dogs/${file}-sculpt-v3.glb`,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const source=Object.fromEntries(['tail','head'].map(name=>{
    let mesh;gltf.scene.getObjectByName(name).traverse(o=>{if(!mesh&&o.isMesh)mesh=o;});
    return [name,mesh.geometry];
  }));
  const rig=makeDogRig(T,{id});rig.root.userData.mountSculpt(gltf);
  const part=name=>rig.root.getObjectByName(name);
  return {T,...rig,part,source};
}
const drive=(rig,seconds,pose,each)=>{
  for(let i=0;i<=seconds*60;i++){const t=i/60;rig.update(1/60,{state:'stand',x:0,y:0,heading:0,...pose(t)});rig.root.updateMatrixWorld(true);each?.(t);}
};

test('the sculpt tails are plumes with the same triangles',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),mesh=rig.part('sculpt-tail').children[0],g=mesh.geometry,from=rig.source.tail;
    assert.equal(g.index.count,from.index.count);
    const a=g.attributes.position,b=from.attributes.position;
    let moved=0,most=0;const seen=new Map();
    for(let i=0;i<a.count;i++){
      const d=Math.hypot(a.getX(i)-b.getX(i),a.getY(i)-b.getY(i),a.getZ(i)-b.getZ(i));
      assert.ok(Number.isFinite(d));moved+=d;most=Math.max(most,d);
      // Vertices that were one point are still one point: no crack along a seam.
      const key=[b.getX(i),b.getY(i),b.getZ(i)].map(n=>n.toFixed(2)).join(),now=[a.getX(i),a.getY(i),a.getZ(i)];
      const first=seen.get(key);
      if(first)assert.ok(Math.hypot(...now.map((n,k)=>n-first[k]))<.02,`${id} seam opened`);else seen.set(key,now);
    }
    assert.ok(moved/a.count>.6&&most<3.2,`${id} mean ${moved/a.count} most ${most}`);
  }
});

test('瑪吉 has clear tan markings; white, eyes and 莎拉 are as sculpted',{skip},async()=>{
  for(const [id,file] of DOGS){
    const rig=await load(id,file),now=rig.part('sculpt-head').children[0].geometry.attributes.color,was=rig.source.head.attributes.color;
    let changed=0;
    for(let i=0;i<now.count;i++){
      const white=was.getZ(i)>was.getX(i)*.89,dark=was.getX(i)<.2;
      const differs=Math.abs(now.getY(i)-was.getY(i))+Math.abs(now.getZ(i)-was.getZ(i))>.005;
      if(white||dark)assert.ok(!differs,`${id} vertex ${i}`);
      if(differs){changed++;assert.ok(now.getZ(i)/now.getX(i)<was.getZ(i)/was.getX(i));}
    }
    if(file==='maji')assert.ok(changed>200,'maji tan '+changed);else assert.equal(changed,0);
  }
});
