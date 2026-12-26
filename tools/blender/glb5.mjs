// Pack build4.py's hand (hand.json, color.jpg, normal.jpg) into docs/assets/blender-hand.glb.
// node glb5.mjs <build dir> <names.json> <out.glb>
import {readFileSync,writeFileSync} from 'node:fs';
import {load} from '../motion_fixture.mjs';
const [dir,namesPath,out]=process.argv.slice(2),T=await import(process.env.HOME3D_THREE_MODULE);
const {vertices,indices}=JSON.parse(readFileSync(dir+'/hand.json')),{names}=JSON.parse(readFileSync(namesPath));names.push('Thumb2R');
const {avatar}=await load(),sk=avatar.root.getObjectByName('outfit-baked').skeleton;
// Only the joints this hand uses, with the live rig's own rest pose in palm space.
const used=[...new Set(vertices.flatMap(v=>v.j.filter((_,k)=>v.w[k]>0)))].sort((a,b)=>a-b),joint=used.map(i=>names[i]);
const at=n=>{const i=sk.bones.findIndex(b=>b.name===n);if(i<0)throw Error('no joint '+n);return i};
const toPalm=sk.boneInverses[at('PalmR')],THUMB2=[-.1660,.2150,-.0240]; // the end joint of the thumb is new: it turns like Thumb1R, at hand4.py's TH[2]
const bind=joint.map(n=>n==='Thumb2R'?toPalm.clone().multiply(sk.boneInverses[at('Thumb1R')].clone().invert()).setPosition(...THUMB2):toPalm.clone().multiply(sk.boneInverses[at(n)].clone().invert()));
const chunks=[],views=[],access=[];let size=0;
const push=b=>{views.push({buffer:0,byteOffset:size,byteLength:b.length});const pad=(4-b.length%4)%4;chunks.push(b,Buffer.alloc(pad));size+=b.length+pad;return views.length-1};
const add=(a,type,componentType,count,extra={})=>{access.push({bufferView:push(Buffer.from(a.buffer,a.byteOffset,a.byteLength)),componentType,count,type,...extra});return access.length-1};
const f=(k,type,box)=>{const a=vertices.map(v=>v[k]);return add(new Float32Array(a.flat()),type,5126,a.length,box?{min:[0,1,2].map(i=>Math.min(...a.map(p=>p[i]))),max:[0,1,2].map(i=>Math.max(...a.map(p=>p[i])))}:{})};
const attributes={POSITION:f('p','VEC3',true),NORMAL:f('n','VEC3'),TEXCOORD_0:f('uv','VEC2'),
 // V is flipped for glTF, so the bitangent's sign flips with it.
 TANGENT:add(new Float32Array(vertices.flatMap(v=>[v.t[0],v.t[1],v.t[2],v.t[3]])),'VEC4',5126,vertices.length),
 JOINTS_0:add(new Uint16Array(vertices.flatMap(v=>v.j.map((j,k)=>v.w[k]>0?used.indexOf(j):0))),'VEC4',5123,vertices.length),WEIGHTS_0:f('w','VEC4')};
const index=add(new Uint16Array(indices),'SCALAR',5123,indices.length);
const inverse=add(new Float32Array(bind.flatMap(m=>m.clone().invert().toArray())),'MAT4',5126,joint.length);
const images=['color.jpg','normal.jpg'].map(n=>({bufferView:push(readFileSync(dir+'/'+n)),mimeType:'image/jpeg'}));
const doc={asset:{version:'2.0',generator:'HOME3D hand, Blender 5.3.1'},scene:0,scenes:[{nodes:[0,...joint.map((_,i)=>i+1)]}],
 nodes:[{name:'blender-hand',mesh:0,skin:0},...joint.map((name,i)=>({name,matrix:bind[i].toArray()}))],
 meshes:[{primitives:[{attributes,indices:index,material:0}]}],skins:[{joints:joint.map((_,i)=>i+1),inverseBindMatrices:inverse}],
 images,textures:[{source:0},{source:1}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.86},normalTexture:{index:1,scale:1}}],
 buffers:[{byteLength:size}],bufferViews:views,accessors:access};
let j=Buffer.from(JSON.stringify(doc));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);const bin=Buffer.concat(chunks);
const h=(...n)=>{const b=Buffer.alloc(n.length*4);n.forEach((v,i)=>b.writeUInt32LE(v,i*4));return b};
writeFileSync(out,Buffer.concat([h(0x46546c67,2,28+j.length+bin.length),h(j.length,0x4e4f534a),j,h(bin.length,0x004e4942),bin]));
console.log(out,28+j.length+bin.length,'bytes',indices.length/3,'triangles',joint.join(' '));
