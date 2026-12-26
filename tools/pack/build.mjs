// npm ci --prefix tools/pack && node tools/pack/build.mjs [--check]
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {quantize} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import {readFile,writeFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const root=new URL('../../docs/assets/',import.meta.url);
for(const name of (await readdir(root,{recursive:true})).sort()){
  if(!name.endsWith('.glb')||name.endsWith('.opt.glb'))continue;
  const source=await readFile(new URL(name,root));
  const doc=await io.readBinary(source);
  assert.equal(doc.getRoot().listTextures().length,0,'Embedded image needs Basis encoding');
  let bytes;
  if(/^dogs\/(maji|sara)-sculpt-v5\.glb$/.test(name)){
    // The approved v5 tail is authored independently in the raw and packed v4
    // inputs. Reproduce both before checking the optimized output below.
    const dir=await mkdtemp(join(tmpdir(),'HOME3D-DOGLOOK-V5-'));
    try{
      const script=fileURLToPath(new URL('../doglook/plume2.py',import.meta.url));
      const raw=join(dir,'raw.glb'),opt=join(dir,'opt.glb');
      const input=new URL(name.replace('v5','v4'),root);
      execFileSync('python3',[script,fileURLToPath(input),raw]);
      assert.ok((await readFile(raw)).equals(source),name+' raw reproduction');
      execFileSync('python3',[script,fileURLToPath(new URL(name.replace('v5.glb','v4.opt.glb'),root)),opt]);
      bytes=await readFile(opt);
    }finally{await rm(dir,{recursive:true,force:true});}
  }else{
  // Dog legs edit packed xyz triples in object space. Preserve local frames,
  // vertex order and Float32 storage, rounding positions on a fine binary grid.
  const scale=name.startsWith('dogs/')?4096:262144;
  for(const mesh of doc.getRoot().listMeshes())for(const prim of mesh.listPrimitives()){
    const a=prim.getAttribute('POSITION').getArray();
    for(let i=0;i<a.length;i++)a[i]=Math.round(a[i]*scale)/scale;
  }
  await doc.transform(quantize({pattern:/^(NORMAL|COLOR_0)$/,quantizeNormal:12,cleanup:false}));
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  bytes=await io.writeBinary(doc);
  }
  const decoded=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer,'');
  assert.equal(decoded.animations.length,doc.getRoot().listAnimations().length);
  decoded.scene.traverse(o=>{
    if(!o.isMesh)return;
    assert.ok(o.geometry.attributes.position.array instanceof Float32Array);
    assert.ok(!o.geometry.attributes.position.isInterleavedBufferAttribute);
    o.geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(o.geometry.boundingSphere.radius));
  });
  const dest=new URL(name.replace('.glb','.opt.glb'),root);
  if(process.argv.includes('--check'))assert.ok((await readFile(dest)).equals(bytes),name);
  else await writeFile(dest,bytes);
  console.log(name,source.length,bytes.length);
}
