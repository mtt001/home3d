import {load} from '../motion_fixture.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const [sculptPath,out,simPath]=process.argv.slice(2);
const {avatar,THREE:T,bone}=await load();
const {createSim}=await import(simPath);
const mods={ownerLife:await import('../../docs/owner_life.js'),nav:await import('../../docs/fpv_nav.js'),kitchen:await import('../../docs/kitchen_photo.js'),exercise:await import('../../docs/avatar_exercise.js')};
const sim=createSim({THREE:T,avatar,mods,model:JSON.parse(readFileSync('docs/model.json'))});
const m=avatar.root.getObjectByName('outfit-baked'),g=m.geometry;
const {rows:packed}=await import('../../docs/blender_hand_data.js');
const rows=new Map(packed.map(([i,,p])=>[i,p]));
const poses=[
 ['站立放鬆','idle',3],['坐姿扶腿','sit',3.5],['握拳','idle',3,'fist'],
 ['張開手掌','idle',3,'open'],['握杯','coffee',2],['拿球給狗','give',.9],
 ['摸狗','pet',3],['伏地挺身支撐','pushup',4.2]
];
const sk=m.skeleton;
const boneIndex=new Map(sk.bones.map((b,i)=>[b.name.toLowerCase(),i]));
function rightIndex(i){
 let n=sk.bones[i].name.toLowerCase();
 n=n.replace(/^fseg-l-/,'fseg-r-').replace(/([._]?)l$/,'$1r');
 return boneIndex.get(n)??i;
}
const palmBind=s=>sk.boneInverses[boneIndex.get('palm'+s)].clone().multiply(m.bindMatrix);
const toL=palmBind('l'),toR=palmBind('r'),fromR=toR.clone().invert();
const reflect=v=>{v.x=-v.x;return v};
function rightMatrices(){
 const invPalm=bone('palmr').matrixWorld.clone().invert();
 return sk.bones.map((b,i)=>invPalm.clone().multiply(b.matrixWorld)
   .multiply(sk.boneInverses[i]).multiply(m.bindMatrix).multiply(fromR));
}
let matrices, maxError=0;
function mirroredVertex(i){
 const p=reflect(new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(toL));
 const out=new T.Vector3(),ix=g.attributes.skinIndex,wt=g.attributes.skinWeight;
 for(let k=0;k<4;k++){
  const w=wt.getComponent(i,k);if(w)out.addScaledVector(p.clone().applyMatrix4(matrices[rightIndex(ix.getComponent(i,k))]),w);
 }
 return reflect(out);
}
const outHands=[{side:'l',frames:[]},{side:'r',frames:[]}];
for(const [,id,t,mode] of poses){
 const action=sim.list.find(a=>a.id===id);if(!action)throw Error(id);
 sim.run(action,t);
 if(mode)for(const s of ['l','r']){
  const palm=bone('palm'+s),q=palm.getWorldQuaternion(new T.Quaternion());
  const axis=new T.Vector3(1,0,0).applyQuaternion(q);
  for(let f=0;f<4;f++)for(let k=0;k<3;k++){
   const b=bone('fseg-'+s+'-'+f+'-'+'abc'[k]);
   const parent=b.parent.getWorldQuaternion(new T.Quaternion()).invert();
   b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(parent),mode==='fist'?-2.5*[.42,.33,.25][k]*(1+f*.025):.15));
  }
 }
 avatar.root.updateMatrixWorld(true);matrices=rightMatrices();
 for(let h=0;h<2;h++){
  const s=['l','r'][h],palm=bone('palm'+s),inv=palm.matrixWorld.clone().invert();
  const hand=outHands[h];
  const parts=m.userData.parts.filter(p=>new RegExp('^outfit-(smooth-hand-'+s+'$|hand-fingers-'+s+'$|thumb-'+s+'$|finger-'+s+'-|nail-'+s+'-|continuous-sleeve-'+s+'$)').test(p.name));
  const ids=new Map(),points=[];
  const cleanParts=parts.filter(p=>!p.name.includes('sleeve'));
  for(const p of cleanParts)for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++){
   const orig=new T.Vector3().fromBufferAttribute(g.attributes.position,i);
   if(h===1&&rows.has(i))g.attributes.position.setXYZ(i,...rows.get(i));
   const v=h===0?mirroredVertex(i):m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld).applyMatrix4(inv);
   if(h===1&&!rows.has(i)){
    const p=new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(toR),q=new T.Vector3();
    for(let k=0;k<4;k++){const w=g.attributes.skinWeight.getComponent(i,k);if(w)q.addScaledVector(p.clone().applyMatrix4(matrices[g.attributes.skinIndex.getComponent(i,k)]),w)}
    maxError=Math.max(maxError,q.distanceTo(v));
   }
   g.attributes.position.setXYZ(i,...orig.toArray());
   ids.set(i,points.length);points.push(v.toArray().map(x=>+x.toFixed(5)));
  }
  if(!hand.faces){hand.faces=[];hand.kind=[];
   for(const p of cleanParts)for(let i=p.indexStart;i<p.indexStart+p.indexCount;i+=3){
    const f=Array.from(g.index.array.slice(i,i+3)).map(k=>ids.get(k));
    if(f.some(k=>k===undefined))continue;
    // Keep the cuff and a short section of the forearm.
    if(p.name.includes('sleeve')&&f.some(k=>points[k][1]<-.18))continue;
    hand.faces.push(f);hand.kind.push(p.name.includes('nail-')?2:p.name.includes('sleeve')?1:0);
   }
  }
  hand.frames.push(points);
 }
}
console.log(JSON.stringify({maxRightSkinMatrixError:maxError}));
writeFileSync(out,JSON.stringify({poses:poses.map(p=>p[0]),hands:outHands}));
