// Offline portrait sculpt. Run from the repository root with THREE_MODULE pointing to Three's module.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
import {decodePortrait} from '../../docs/owner_portrait.js';
import {closeLids} from './close-lids.mjs';
import {createSculpt} from './sculpt-head.mjs';
import {unpackLevels} from '../../docs/portrait_lod.js';

const T=await import(process.env.THREE_MODULE);
const dir='docs/assets/';
const unpack=b=>b[0]===31&&b[1]===139?gunzipSync(b):b;
const raw=unpack(readFileSync(dir+'owner-v7-r5.bin'));
const levels=unpack(readFileSync(dir+'owner-v7-b1-levels.bin'));
const arrayBuffer=b=>Uint8Array.from(b).buffer;
const g=decodePortrait(T,arrayBuffer(raw),unpackLevels(arrayBuffer(levels)));
const headerEnd=raw.indexOf(10),header=JSON.parse(raw.subarray(0,headerEnd));
const choice=process.argv[2]||'B',sculptPoint=createSculpt(choice);
const p=g.attributes.position,blink=g.attributes.aBlink,smile=g.attributes.aSmile;
for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),q=sculptPoint(x,y,z);
  // Transport each endpoint through the same local deformation.
  for(const field of [blink,smile]){
    const e=sculptPoint(x+field.getX(i),y+field.getY(i),z+field.getZ(i));
    field.setXYZ(i,e[0]-q[0],e[1]-q[1],e[2]-q[2]);
  }
  p.setXYZ(i,...q);
}
g.computeVertexNormals();
closeLids(g);
const changed=new Set(['position','normal','aBlink','aSmile']);
const columns=[];
for(const [name,bits,oldRanges] of header.spec){
  const attr=g.attributes[name],size=oldRanges.length,limit=bits===16?65535:255;
  let ranges=oldRanges;
  if(changed.has(name)&&name!=='normal'){
    ranges=Array.from({length:size},(_,j)=>{
      let lo=Infinity,hi=-Infinity;
      for(let i=0;i<attr.count;i++){const v=attr.array[i*size+j];lo=Math.min(lo,v);hi=Math.max(hi,v)}
      return [lo,(hi-lo)/limit||1];
    });
  }
  header.spec.find(s=>s[0]===name)[2]=ranges;
  const buf=Buffer.alloc(attr.count*size*bits/8);
  let at=0,maxError=0;
  const errors=name==='position'?new Float64Array(attr.count):null;
  for(let j=0;j<size;j++){
    const [lo,step]=ranges[j];let prev=0;
    for(let i=0;i<attr.count;i++){
      const v=attr.array[i*size+j],q=Math.max(0,Math.min(limit,Math.round((v-lo)/step)));
      const d=(q-prev)&limit;prev=q;
      buf[at+i]=d&255;
      if(bits===16)buf[at+i+attr.count]=d>>>8;
      if(errors)errors[i]+=(lo+step*q-v)**2;
    }
    at+=attr.count*bits/8;
  }
  if(errors){for(const e of errors)maxError=Math.max(maxError,Math.sqrt(e));console.log('Maximum position quantisation error (head units):',maxError)}
  columns.push(buf);
}
// The original index planes are copied byte-for-byte, including their order.
const indexBytes=raw.subarray(raw.length-4*header.tri);
const result=Buffer.concat([Buffer.from(JSON.stringify(header)+'\n'),...columns,indexBytes]);
const compressed=gzipSync(result,{level:9});
writeFileSync(dir+'owner-v7-'+choice.toLowerCase()+'1.bin',compressed);
console.log('Original / baked gzip bytes:',readFileSync(dir+'owner-v7-r5.bin').length,compressed.length);
