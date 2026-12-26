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
 const center=i=>new T.Vector3().setFromMatrixPosition(sk.boneInverses[pi].clone().multiply(sk.boneInverses[i].clone().invert()));
 const palm=pi, smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)};
 const chains=Array.from({length:4},(_,f)=>['a','b','c'].map(k=>names.indexOf('fseg-r-'+f+'-'+k)));
 const f=chains.reduce((best,chain,k)=>{
  const distance=c=>{const v=center(c[0]);return Math.abs(x-v.x)};
  return distance(chain)<distance(chains[best])?k:best;
 },0);
 let chain=chains[f], coord=y;
 if(x<-.095 && z<-.012 && y<.24){
  const t=smooth(-.075,-.14,x);
  const j=[palm,names.indexOf('Thumb1R')],w=[1-t,t];
  return {p,j,w};
 }
 const piv=chain.map(i=>center(i).y);
 let j=[palm,chain[0]],w=[1-smooth(piv[0]-.016,piv[0]+.016,y),smooth(piv[0]-.016,piv[0]+.016,y)];
 for(let k=1;k<3;k++)if(y>=piv[k]-.016){
  const t=smooth(piv[k]-.016,piv[k]+.016,y);j=[chain[k-1],chain[k]];w=[1-t,t];
 }

 return {p,j,w};
});
writeFileSync(out,JSON.stringify({names,vertices,faces:rawMesh.faces,toPalm:to.toArray(),inverseBinds:sk.boneInverses.map(x=>x.toArray())}));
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
  const mats=sk.bones.map((b,i)=>inv.clone().multiply(b.matrixWorld).multiply(sk.boneInverses[i]).multiply(sk.boneInverses[pi].clone().invert()));
  frames.push(vertices.map(({p,j,w})=>{
   const q=new T.Vector3();j.forEach((i,k)=>q.addScaledVector(new T.Vector3(...p).applyMatrix4(mats[i]),w[k]));return q.toArray();
  }));
  for(const [b,q] of saved)b.quaternion.copy(q);
  avatar.root.updateMatrixWorld(true);
 }
 hands.push({frames,faces:rawMesh.faces,kind:rawMesh.faces.map(()=>0)});
}
writeFileSync(preview,JSON.stringify({poses:['休息','休息','握拳','休息','握杯','握球','休息','休息'],hands}));
