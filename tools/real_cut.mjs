// Offline, from the repository root (the study directory contains figure.js and tailoring.gz):
// python3 tools/real_weave.py <simulated-pose.json> <temporary-atlas>
// HOME3D_THREE_MODULE=<three.module.js> node tools/real_cut.mjs <study-directory> <temporary-atlas>
// Bake the local fitted CC0 study in its settled pose. Keep the complete
// closed mesh for normals during fitting, then strip all concealed faces.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,crc32} from 'node:zlib';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {load} from './motion_fixture.mjs';
globalThis.window={};globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
const {avatar:a,THREE:T}=await load();
const dir=resolve(process.argv[2]);
const {tailor}=await import(pathToFileURL(resolve(dir,'figure.js')));
a.hide();a.setGear({cap:false,pack:false,shoes:true});
for(let i=0;i<120;i++)a.update({x:0,z:0,yaw:0,visible:true,time:i/30,freeWalk:true,dt:1/30});
const input=JSON.parse(gunzipSync(readFileSync(resolve(dir,'tailoring.gz'))));
tailor(a,input);
const skin=a.root.getObjectByName('study-body'),pants=a.root.getObjectByName('study-cloth');
const buffers=[];
function put(Type,list){
  const data=new Type(list);
  buffers.push(Buffer.from(data.buffer));
  if(data.byteLength%4)buffers.push(Buffer.alloc(4-data.byteLength%4));
}
put(Float32Array,skin.skeleton.boneInverses.flatMap(b=>b.elements));
for(const m of [skin,pants]){
  const g=m.geometry,faces=g.index.array.slice(0,g.drawRange.count);
  const vertices=[...new Set(faces)],ids=new Map(vertices.map((id,i)=>[id,i]));
  if(m===skin){
    // Edge contraction in the study left a few inverted slivers. Fair
    // those one-rings only, leaving the rest of the CC0 surface alone.
    const p=g.attributes.position,v=()=>new T.Vector3(),at=i=>v().fromBufferAttribute(p,i);
    const neighbours=new Map(vertices.map(i=>[i,new Set()]));
    for(let k=0;k<faces.length;k+=3)for(let j=0;j<3;j++){
      const a=faces[k+j],b=faces[k+(j+1)%3];
      neighbours.get(a).add(b);neighbours.get(b).add(a);
    }
    for(let pass=0;pass<5;pass++){
      const flip=new Set(),edges=new Map();
      for(let k=0;k<faces.length;k+=3){
        const [a,b,c]=faces.slice(k,k+3);
        const norm=new T.Triangle(at(a),at(b),at(c)).getNormal(v());
        for(const [i,j] of [[a,b],[b,c],[c,a]]){
          const id=Math.min(i,j)*p.count+Math.max(i,j);
          if(edges.has(id)&&norm.dot(edges.get(id))<.08){
            flip.add(a);flip.add(b);flip.add(c);
          }
          edges.set(id,norm);
        }
      }
      const next=[];
      for(const i of flip){
        const ns=neighbours.get(i),q=v();
        for(const j of ns)q.add(at(j));
        next.push([i,at(i).lerp(q.divideScalar(ns.size),.52)]);
      }
      for(const [i,q] of next)p.setXYZ(i,q.x,q.y,q.z);
    }
    g.computeVertexNormals();
  }
  put(Uint32Array,[vertices.length,faces.length]);
  if(m===pants)put(Uint16Array,vertices);
  function pack(Type,attr){
    const n=attr.itemSize;
    put(Type,vertices.flatMap(i=>Array.from(attr.array.subarray(i*n,(i+1)*n))));
  }
  for(const key of ['position','normal','skinWeight','skinIndex'])
    pack(key==='skinIndex'?Uint8Array:Float32Array,g.attributes[key]);
  for(const key of ['position','normal'])for(const field of g.morphAttributes[key])pack(Float32Array,field);
  put(Uint16Array,faces.map(i=>ids.get(i)));
  console.log(m.name,vertices.length,faces.length/3);
}
buffers.push(readFileSync(process.argv[3]));
const data=Buffer.concat(buffers),header=Buffer.alloc(8);
header.write('RHC2');header.writeUInt32LE(crc32(data),4);
writeFileSync(new URL('../docs/assets/owner-real-v2.bin',import.meta.url),Buffer.concat([header,data]));
