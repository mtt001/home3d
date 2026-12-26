import {load} from '../motion_fixture.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const {avatar,THREE:T}=await load();
const m=avatar.root.getObjectByName('outfit-baked'),g=m.geometry,sk=m.skeleton;
const sculpt=new Map(JSON.parse(readFileSync(process.argv[2])).map(v=>[v.i,v.xyz]));
const poses=[
 ['站立放鬆',0.16,0.1],['坐姿扶腿',0.08,0.15],['握拳',1.15,0.95],
 ['張開手掌',0,0],['握杯',0.72,0.65],['拿球給狗',0.52,0.5],
 ['摸狗',0.22,0.15],['伏地挺身支撐',0,0]
];
const output={poses:poses.map(p=>p[0]),hands:[]};
for(const side of ['l','r']){
 const pi=sk.bones.findIndex(b=>new RegExp('^palm[._]?'+side+'$','i').test(b.name));
 const to=sk.boneInverses[pi].clone().multiply(m.bindMatrix);
 const parts=m.userData.parts.filter(p=>new RegExp('^outfit-(smooth-hand-'+side+'$|hand-fingers-'+side+'$|thumb-'+side+'$|finger-'+side+'-|nail-'+side+'-)').test(p.name));
 const ids=new Map(), verts=[];
 for(const p of parts)for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++){
  ids.set(i,verts.length);
  let v=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(to);
  if(side==='r'&&sculpt.has(i))v.fromArray(sculpt.get(i));
  verts.push({v,j:Array.from(g.attributes.skinIndex.array.slice(i*4,i*4+4)),w:Array.from(g.attributes.skinWeight.array.slice(i*4,i*4+4))});
 }
 const faces=[],nails=[];
 for(const p of parts)for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
  const f=Array.from(g.index.array.slice(i,i+3)).map(k=>ids.get(k));
  if(f.every(k=>k!==undefined)){faces.push(f);nails.push(p.name.includes('nail-'))}
 }
 const bind=sk.boneInverses.map(inv=>to.clone().multiply(m.bindMatrix.clone().invert()).multiply(inv.clone().invert()));
 // Bind matrices above map bone coordinates to palm space.
 const parent=sk.bones.map(b=>sk.bones.indexOf(b.parent));
 const frames=poses.map(([,curl,thumb])=>{
  const cache=new Map();
  const deform=i=>{
   if(cache.has(i))return cache.get(i);
   if(i<0)return new T.Matrix4();
   const name=sk.bones[i].name;
   const inherited=deform(parent[i]).clone();
   const f=/^fseg-[lr]-(\d)-([abc])$/.exec(name);
   const isThumb=/^thumb[12][._]?[lr]$/i.test(name);
   if(f||isThumb){
    const pivot=new T.Vector3().setFromMatrixPosition(bind[i]);
    const angle=f?-curl*[.42,.33,.25]['abc'.indexOf(f[2])]*2.5:0;
    const rot=f?new T.Matrix4().makeRotationX(angle):new T.Matrix4().makeRotationY((side==='l'?-1:1)*thumb*.6);
    inherited.multiply(new T.Matrix4().makeTranslation(...pivot.toArray())).multiply(rot)
      .multiply(new T.Matrix4().makeTranslation(...pivot.clone().negate().toArray()));
   }
   cache.set(i,inherited);return inherited;
  };
  return verts.map(({v,j,w})=>{
   const out=new T.Vector3();
   for(let k=0;k<4;k++)if(w[k])out.addScaledVector(v.clone().applyMatrix4(deform(j[k])),w[k]);
   return out.toArray().map(x=>+x.toFixed(5));
  });
 });
 output.hands.push({side,faces,nails,frames});
}
writeFileSync(process.argv[3],JSON.stringify(output));
