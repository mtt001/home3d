import {load} from '../motion_fixture.mjs';
import {writeFileSync} from 'node:fs';
const {avatar,THREE:T}=await load();
const m=avatar.root.getObjectByName('outfit-baked'), g=m.geometry, sk=m.skeleton;
const palm=sk.bones.findIndex(b=>/^palm[._]?r$/i.test(b.name));
if(palm<0)throw Error('palm missing');
const toPalm=sk.boneInverses[palm].clone().multiply(m.bindMatrix);
const fromPalm=toPalm.clone().invert();
const parts=m.userData.parts.filter(p=>/^outfit-(smooth-hand-r|hand-fingers-r|thumb-r|finger-r-|nail-r-)/.test(p.name));
const vertices=[], faces=[];
const ids=new Map();
for(const p of parts) for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++){
 const v=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(toPalm);
 ids.set(i,vertices.length);
 vertices.push({i,p:p.name,xyz:v.toArray(),normal:new T.Vector3().fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(new T.Matrix3().getNormalMatrix(toPalm)).toArray(),j:Array.from({length:4},(_,k)=>g.attributes.skinIndex.array[i*4+k]),w:Array.from({length:4},(_,k)=>g.attributes.skinWeight.array[i*4+k])});
}
for(const p of parts)for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
 const f=Array.from(g.index.array.slice(i,i+3)).map(x=>ids.get(x)); if(f.every(x=>x!==undefined))faces.push(f);
}
const bones=sk.bones.map((b,i)=>({name:b.name,parent:sk.bones.indexOf(b.parent),inv:sk.boneInverses[i].toArray()}));
writeFileSync(process.argv[2],JSON.stringify({vertices,faces,bones,fromPalm:fromPalm.toArray(),toPalm:toPalm.toArray(),leftTriangles:m.userData.parts.filter(p=>/^outfit-(smooth-hand-l|hand-fingers-l|thumb-l|finger-l-|nail-l-)/.test(p.name)).reduce((n,p)=>n+p.indexCount/3,0),outfitTriangles:g.index.count/3}));
