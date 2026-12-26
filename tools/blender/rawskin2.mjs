import {load} from '../motion_fixture.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const [raw,out,preview]=process.argv.slice(2);
const {avatar,THREE:T,bone}=await load();
const m=avatar.root.getObjectByName('outfit-baked'),sk=m.skeleton;
const pi=sk.bones.findIndex(b=>b.name==='PalmR');
const to=sk.boneInverses[pi].clone().multiply(m.bindMatrix);
const from=to.clone().invert(), rawMesh=JSON.parse(readFileSync(raw));
const names=sk.bones.map(b=>b.name);
const vertices=rawMesh.vertices.map(p=>{
 const [x,y,z]=p;
 const f=[-.069,-.024,.023,.067].reduce((a,c,k,arr)=>Math.abs(x-c)<Math.abs(x-arr[a])?k:a,0);
 let chain=['PalmR','fseg-r-'+f+'-a','fseg-r-'+f+'-b','fseg-r-'+f+'-c'];
 if(x<-.085&&z<-.018&&y<.24)chain=['PalmR','Thumb1R'];
 const point=new T.Vector3(...p);
 const d=chain.map(n=>{
  const i=names.indexOf(n),c=new T.Vector3().setFromMatrixPosition(to.clone().multiply(sk.boneInverses[i].clone().invert()));
  return [i,point.distanceTo(c)];
 }).sort((a,b)=>a[1]-b[1]).slice(0,2);
 const w=d.map(([,v])=>1/Math.max(.008,v)**4),sum=w[0]+w[1];
 return {p,j:d.map(e=>e[0]),w:w.map(v=>v/sum)};
});
writeFileSync(out,JSON.stringify({names,vertices,faces:rawMesh.faces,toPalm:to.toArray(),inverseBinds:sk.boneInverses.map(x=>x.toArray())}));
avatar.root.updateMatrixWorld(true);
const baseline=sk.bones.map((b,i)=>bone('palmr').matrixWorld.clone().invert().multiply(b.matrixWorld).multiply(sk.boneInverses[i]).multiply(m.bindMatrix).multiply(from).invert());
const hands=[];
for(let side=0;side<2;side++){
 const frames=[];
 for(let pose=0;pose<8;pose++){
  const saved=[];
  if(pose===2||pose===4||pose===5)for(let f=0;f<4;f++)for(const k of 'abc'){
   const b=bone('fseg-r-'+f+'-'+k);saved.push([b,b.quaternion.clone()]);
   const axis=new T.Vector3(1,0,0).applyQuaternion(bone('palmr').getWorldQuaternion(new T.Quaternion()))
    .applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert());
   b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis,-(pose===2?2.5:1.5)/3));
  }
  avatar.root.updateMatrixWorld(true);
  const inv=bone('palmr').matrixWorld.clone().invert();
  const mats=sk.bones.map((b,i)=>inv.clone().multiply(b.matrixWorld).multiply(sk.boneInverses[i]).multiply(m.bindMatrix).multiply(from).multiply(baseline[i]));
  frames.push(vertices.map(({p,j,w})=>{
   const q=new T.Vector3();j.forEach((i,k)=>q.addScaledVector(new T.Vector3(...p).applyMatrix4(mats[i]),w[k]));return q.toArray();
  }));
  for(const [b,q] of saved)b.quaternion.copy(q);
  avatar.root.updateMatrixWorld(true);
 }
 hands.push({frames,faces:rawMesh.faces,kind:rawMesh.faces.map(()=>0)});
}
writeFileSync(preview,JSON.stringify({poses:['休息','休息','握拳','休息','握杯','握球','休息','休息'],hands}));
