// Owner 12/22: 「狗的胸背的只有在上牽繩時才需要。」
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from '../docs/dog_rig.js';
import {harnessMesh} from '../docs/dog_harness.js';

const three=process.env.HOME3D_THREE_MODULE, skip=!three&&'needs Three';
const load=()=>import(pathToFileURL(three).href);
const read=p=>readFileSync(new URL('../docs/'+p,import.meta.url));
const DOGS=[{id:'狗-1',name:'瑪吉',d:58,w:24,h:42},{id:'狗-2',name:'莎拉',d:55,w:23,h:42}];

test('a new dog wears no harness until it is put on',{skip},async()=>{
  const T=await load();
  for(const dog of DOGS){
    const {root}=makeDogRig(T,dog);
    let mesh;root.traverse(o=>{if(o.userData.parts?.some(p=>p.group==='harness'))mesh=o;});
    const strap=mesh.userData.parts.filter(p=>p.group==='harness'),drawn=()=>mesh.geometry.drawRange.count;
    assert.equal(drawn(),Math.min(...strap.map(p=>p.indexStart)),dog.name);
    assert.ok(mesh.userData.parts.every(p=>p.group==='harness'||p.indexStart+p.indexCount<=drawn()),'the coat stays complete');
    root.userData.setHarness(true);assert.equal(drawn(),Infinity);
    root.userData.setHarness(false);assert.ok(drawn()<Infinity);
    assert.ok(root.getObjectByName('close-fitting-harness').userData.leashClip,'the rope still knows where to end');
  }
});

const READ={5126:['getFloat32',Float32Array],5125:['getUint32',Uint32Array],5123:['getUint16',Uint16Array],5122:['getInt16',Int16Array],5121:['getUint8',Uint8Array]};
for(const [dog,spec] of Object.entries(DOG_SCULPT))for(const file of [spec.url,spec.url.replace('.glb','.opt.glb')])
  test(`${file}: the harness lifts off the ${dog} body and leaves the fur whole`,{skip},async()=>{
    const T=await load();
    const {MeshoptDecoder}=await import(new URL('../examples/jsm/libs/meshopt_decoder.module.js',pathToFileURL(three)).href);
    await MeshoptDecoder.ready;
    const b=read(file),n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n);
    const bytes=v=>{
      const e=v.extensions?.EXT_meshopt_compression;
      if(!e)return bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength);
      const out=new Uint8Array(e.count*e.byteStride);
      MeshoptDecoder.decodeGltfBuffer(out,e.count,e.byteStride,bin.subarray(e.byteOffset||0,(e.byteOffset||0)+e.byteLength),e.mode,e.filter);
      return out;
    };
    const attribute=index=>{
      const a=j.accessors[index],v=j.bufferViews[a.bufferView],k={SCALAR:1,VEC3:3}[a.type],raw=bytes(v),[get,A]=READ[a.componentType];
      const size=A.BYTES_PER_ELEMENT,stride=v.extensions?.EXT_meshopt_compression?.byteStride||v.byteStride||k*size;
      const out=new A(a.count*k),view=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
      for(let i=0;i<a.count;i++)for(let q=0;q<k;q++)out[i*k+q]=view[get]((a.byteOffset||0)+i*stride+q*size,true);
      return new T.BufferAttribute(out,k,!!a.normalized);
    };
    const p=j.meshes[j.nodes.find(x=>x.name==='body').mesh].primitives[0],g=new T.BufferGeometry();
    g.setAttribute('position',attribute(p.attributes.POSITION));
    g.setAttribute('color',attribute(p.attributes.COLOR_0));
    g.setIndex(attribute(p.indices));
    const total=g.index.count,mesh=new T.Mesh(g,new T.MeshStandardMaterial()),harness=harnessMesh(T,mesh);
    // Two webbing loops (192 triangles each), the back strap (54) and the metal ring (140).
    assert.equal(harness.geometry.index.count/3,578);
    assert.equal(harness.visible,false);
    assert.equal(mesh.geometry.index.count+harness.geometry.index.count,total,'nothing else was lost');
    // What stays is warm fur: no navy, teal, lime or pink webbing and no grey metal.
    const {color}=mesh.geometry.attributes,corners=mesh.geometry.index;
    for(let i=0;i<corners.count;i++){
      const v=corners.getX(i),r=color.getX(v),c=color.getY(v),d=color.getZ(v);
      assert.ok(r>=c*.95&&c>=d*.9,`webbing colour left on the coat: ${[r,c,d]}`);
    }
  });

test('every page that walks the dogs puts the harness on, the home only with the leash',()=>{
  assert.match(String(read('index.html')),/setHarness\?\.\(fpv\.leashed\)/);
  assert.match(String(read('fpv.js')),/get leashed\(\)\{return active&&leashesEnabled;\}/);
  assert.match(String(read('world/journey_player.js')),/setHarness\?\.\(free\.leash>0\|\|/);
  for(const p of ['world_core.js','walk3d/walk3d.js'])assert.match(String(read(p)),/setHarness\(true\)/);
});
