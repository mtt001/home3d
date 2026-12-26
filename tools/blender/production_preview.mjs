import {load} from '../motion_fixture.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createSim} from './sim.mjs';
const {avatar,THREE:T,bone}=await load();
const mods={ownerLife:await import('../../docs/owner_life.js'),nav:await import('../../docs/fpv_nav.js'),kitchen:await import('../../docs/kitchen_photo.js'),exercise:await import('../../docs/avatar_exercise.js')};
const sim=createSim({THREE:T,avatar,mods,model:JSON.parse(readFileSync('docs/model.json'))});
const mesh=avatar.root.getObjectByName('outfit-baked'),sk=mesh.skeleton;
const bytes=readFileSync('docs/assets/blender-hand.glb'),len=bytes.readUInt32LE(12);
const gl=JSON.parse(bytes.subarray(20,20+len)),bin=bytes.subarray(28+len);
function read(i){
 const a=gl.accessors[i],v=gl.bufferViews[a.bufferView],k={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
 const size={5126:4,5123:2,5125:4}[a.componentType],off=(v.byteOffset||0)+(a.byteOffset||0);
 return Array.from({length:a.count},(_,j)=>Array.from({length:k},(_,h)=>{
  const p=off+(v.byteStride||size*k)*j+h*size;
  return a.componentType===5126?bin.readFloatLE(p):size===2?bin.readUInt16LE(p):bin.readUInt32LE(p);
 }));
}
const attr=gl.meshes[0].primitives[0],A=attr.attributes;
const positions=read(A.POSITION),normals=read(A.NORMAL),uv=read(A.TEXCOORD_0);
const joints=read(A.JOINTS_0),weights=read(A.WEIGHTS_0),idx=read(attr.indices).flat();
const names=gl.skins[0].joints.map(i=>gl.nodes[i].name);
const pi=sk.bones.findIndex(b=>b.name==='PalmR'),palm=bone('palmr');
const poses=[['站立放鬆','idle',3],['坐姿扶腿','sit',3.5],['握拳','idle',3,'fist'],['張開手掌','idle',3,'open'],['握杯','coffee',2],['拿球給狗','give',.9],['摸狗','pet',3],['伏地挺身支撐','pushup',4.2],['掌心','idle',3]];
const leftParts=mesh.userData.parts.filter(p=>/^outfit-(smooth-hand-l|hand-fingers-l|thumb-l|finger-l-|nail-l-)/.test(p.name));
const leftIds=[],map=new Map(),lf=[];
for(const p of leftParts)for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++){map.set(i,leftIds.length);leftIds.push(i)}
for(const p of leftParts)for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
 const f=Array.from(mesh.geometry.index.array.slice(i,i+3)).map(x=>map.get(x));if(f.every(x=>x!==undefined))lf.push(f);
}
const hands=[{side:'l',faces:lf,kind:lf.map(()=>0),frames:[]},{side:'r',faces:Array.from({length:idx.length/3},(_,i)=>idx.slice(i*3,i*3+3)),kind:idx.filter((_,i)=>i%3===0).map(()=>0),frames:[],uv,normals,joints,weights,jointNames:names}];
for(const [,id,t,mode] of poses){
 sim.run(sim.list.find(a=>a.id===id),t);
 const saved=[];
 // Diagnostic opposition uses the same angular command on each thumb.
 if(mode==='fist'||id==='coffee')for(const side of ['l','r']){
  const b=bone('thumb1'+side);if(!b)continue;
  saved.push([b,b.quaternion.clone()]);
  const axis=new T.Vector3(0,1,0).applyQuaternion(bone('palm'+side).getWorldQuaternion(new T.Quaternion()))
   .applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert());
  b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,side==='r'?-.65:.65));
 }
 avatar.root.updateMatrixWorld(true);
 const li=bone('palml').matrixWorld.clone().invert(),ri=palm.matrixWorld.clone().invert();
 hands[0].frames.push(leftIds.map(i=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld).applyMatrix4(li).toArray()));
 const matrices=names.map(n=>{const i=sk.bones.findIndex(b=>b.name===n);return ri.clone().multiply(sk.bones[i].matrixWorld).multiply(sk.boneInverses[i]).multiply(sk.boneInverses[pi].clone().invert())});
 hands[1].frames.push(positions.map((p,i)=>{
  const v=new T.Vector3();joints[i].forEach((j,k)=>{if(weights[i][k])v.addScaledVector(new T.Vector3(...p).applyMatrix4(matrices[j]),weights[i][k])});return v.toArray();
 }));
 for(const [b,q] of saved)b.quaternion.copy(q);
 avatar.root.updateMatrixWorld(true);
}
writeFileSync(process.argv[2],JSON.stringify({poses:poses.map(p=>p[0]),hands}));
