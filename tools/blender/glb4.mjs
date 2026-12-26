// Build an indexed, UV-split GLB from the independent sculpt and baked loops.
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../motion_fixture.mjs';
const [skinPath,loopsPath,out]=process.argv.slice(2);
const T=await import(process.env.HOME3D_THREE_MODULE);
const skin=JSON.parse(readFileSync(skinPath)),loops=JSON.parse(readFileSync(loopsPath));
const pos=[],norm=[],uv=[],tan=[],joint=[],weight=[];
for(const l of loops){
 const v=skin.vertices[l.v];if(!v)throw Error('loop vertex mismatch');
 const p=[...v.p];if(p[1]<0){p[1]*=.30;const t=Math.max(.35,1+p[1]*5);p[0]*=t;p[2]*=t;}pos.push(...p);norm.push(...l.n);uv.push(l.uv[0],1-l.uv[1]);tan.push(...l.t,-l.sign);
 joint.push(...v.j,0,0);weight.push(...v.w,0,0);
}
const chunks=[],views=[],access=[];let offset=0;
function add(a,type,component,count){
 const bytes=Buffer.from(a.buffer,a.byteOffset,a.byteLength);
 views.push({buffer:0,byteOffset:offset,byteLength:bytes.length});
 chunks.push(bytes);offset+=bytes.length;
 const pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad}
 access.push({bufferView:views.length-1,componentType:component,count,type});return access.length-1;
}
const f=(a,t,n)=>add(new Float32Array(a),t,5126,n);
const n=loops.length;
const attrs={POSITION:f(pos,'VEC3',n),NORMAL:f(norm,'VEC3',n),TEXCOORD_0:f(uv,'VEC2',n),TANGENT:f(tan,'VEC4',n),JOINTS_0:add(new Uint16Array(joint),'VEC4',5123,n),WEIGHTS_0:f(weight,'VEC4',n)};
const idx=add(new Uint32Array(Array.from({length:n},(_,i)=>i)),'SCALAR',5125,n);
const ib=f(skin.inverseBinds.flat(),'MAT4',skin.names.length);
const nodes=[{name:'Independent hand',mesh:0,skin:0},...skin.names.map(name=>({name}))];
// Preserve original inverse bind transforms in palm space.
const pi=skin.names.indexOf("PalmR");
const to=new T.Matrix4().fromArray(skin.inverseBinds[pi]);
const bind=skin.inverseBinds.map(a=>to.clone().multiply(new T.Matrix4().fromArray(a).invert()));
// Nodes are in palm space. The skeleton hierarchy is supplied by the live rig on attachment.
const {avatar}=await load();
const live=avatar.root.getObjectByName('outfit-baked').skeleton.bones;
const parents=live.map(b=>live.indexOf(b.parent));
for(let i=0;i<bind.length;i++){
 const parent=parents[i];
 nodes[i+1].matrix=(parent<0?bind[i]:bind[parent].clone().invert().multiply(bind[i])).toArray();
 if(parent>=0)(nodes[parent+1].children??=[]).push(i+1);
}
const doc={asset:{version:'2.0',generator:'HOME3D independent hand'},scene:0,scenes:[{nodes:[0,...parents.flatMap((p,i)=>p<0?[i+1]:[])]}],nodes,
 meshes:[{primitives:[{attributes:attrs,indices:idx}]}],skins:[{joints:skin.names.map((_,i)=>i+1),inverseBindMatrices:ib}],buffers:[{byteLength:offset}],bufferViews:views,accessors:access};
// Convert inverse binds into palm coordinates.
const imageViews=[];
for(const file of ['normal.png','ao.png']){
 const bytes=readFileSync(new URL(file,'file://'+skinPath));
 imageViews.push(views.length);views.push({buffer:0,byteOffset:offset,byteLength:bytes.length});
 chunks.push(bytes);offset+=bytes.length;const pad=(4-offset%4)%4;if(pad){chunks.push(Buffer.alloc(pad));offset+=pad}
}
doc.images=imageViews.map(bufferView=>({bufferView,mimeType:'image/png'}));
doc.textures=[{source:0},{source:1}];
doc.materials=[{pbrMetallicRoughness:{baseColorFactor:[.694,.402,.258,1],metallicFactor:0,roughnessFactor:.9},normalTexture:{index:0},occlusionTexture:{index:1,strength:.22}}];
doc.meshes[0].primitives[0].material=0;doc.buffers[0].byteLength=offset;
const b=Buffer.concat(chunks),iv=views[access[ib].bufferView].byteOffset;
for(let i=0;i<bind.length;i++)bind[i].clone().invert().toArray().forEach((x,k)=>b.writeFloatLE(x,iv+(i*16+k)*4));
let j=Buffer.from(JSON.stringify(doc));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
const h=Buffer.alloc(12);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+b.length,8);
const chunk=(len,type)=>{const x=Buffer.alloc(8);x.writeUInt32LE(len);x.writeUInt32LE(type,4);return x};
writeFileSync(out,Buffer.concat([h,chunk(j.length,0x4e4f534a),j,chunk(b.length,0x004e4942),b]));
