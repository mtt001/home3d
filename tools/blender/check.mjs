import {load} from '../motion_fixture.mjs';
import {performance} from 'node:perf_hooks';
const flag=process.argv[2]==='blender';
globalThis.location={search:flag?'?hand=blender':''};
const start=performance.now();
const {avatar,THREE:T}=await load();
await new Promise(r=>setTimeout(r,100));
const m=avatar.root.getObjectByName('outfit-baked'),g=m.geometry;
let total=0;avatar.root.traverse(o=>{if(o.isMesh&&o.visible)total+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3});
const parts=m.userData.parts;
const hand=s=>parts.filter(p=>new RegExp('^outfit-(smooth-hand-'+s+'$|hand-fingers-'+s+'$|thumb-'+s+'$|finger-'+s+'-|nail-'+s+'-)').test(p.name));
let weights=0;for(let i=0;i<g.attributes.skinWeight.count;i++){
 const a=g.attributes.skinWeight;weights=Math.max(weights,Math.abs(a.getX(i)+a.getY(i)+a.getZ(i)+a.getW(i)-1));
}
let checksum=0;for(const p of hand('r'))for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)checksum+=g.attributes.position.getZ(i);
const loaded=performance.now()-start;
const v=new T.Vector3(), sample=[];
for(let f=0;f<120;f++){
 const t=performance.now();avatar.root.updateMatrixWorld(true);m.skeleton.update();
 for(const p of hand('r'))for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++)m.getVertexPosition(i,v);
 sample.push(performance.now()-t);
}
sample.sort((a,b)=>a-b);
console.log(JSON.stringify({flag,triangles:total,left:hand('l').reduce((n,p)=>n+p.indexCount/3,0),right:hand('r').reduce((n,p)=>n+p.indexCount/3,0),weightError:weights,rightZ:checksum,loadMs:loaded,skinFrameP50Ms:sample[60],skinFrameP95Ms:sample[114],bones:m.skeleton.bones.length}));
if(weights>1e-5||total>27000)process.exitCode=1;
