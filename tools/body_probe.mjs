import {load} from './motion_fixture.mjs';
import {createSim} from './blender/sim.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const {avatar,THREE:T}=await load();
const mods={ownerLife:await import('../docs/owner_life.js'),nav:await import('../docs/fpv_nav.js'),kitchen:await import('../docs/kitchen_photo.js'),exercise:await import('../docs/avatar_exercise.js')};
const sim=createSim({THREE:T,avatar,mods,model:JSON.parse(readFileSync('docs/model.json'))});
const mesh=avatar.root.getObjectByName('outfit-baked'),g=mesh.geometry;
const parts=mesh.userData.parts;
if(process.env.BODY_SCULPT_INPUT){
 const part=parts.find(p=>p.name==='outfit-smooth-shirt-torso');
 const pos=g.attributes.position, n=g.attributes.normal;
 const {vertexStart:s,vertexCount:c,indexStart:a,indexCount:b}=part;
 writeFileSync(process.env.BODY_SCULPT_INPUT,JSON.stringify({
  positions:Array.from({length:c},(_,i)=>[pos.getX(s+i),pos.getY(s+i),pos.getZ(s+i)]),
  normals:Array.from({length:c},(_,i)=>[n.getX(s+i),n.getY(s+i),n.getZ(s+i)]),
  uv:Array.from({length:c},(_,i)=>[g.attributes.uv.getX(s+i),g.attributes.uv.getY(s+i)]),
  faces:Array.from({length:b/3},(_,i)=>Array.from(g.index.array.slice(a+3*i,a+3*i+3),j=>j-s))
 }));
}
const faces=Array.from(g.index.array);
const colors=Array.from(g.attributes.color.array);
const frames=[];
function capture(label){
 avatar.root.updateMatrixWorld(true);
 const p=new T.Vector3(), positions=[];
 for(let i=0;i<g.attributes.position.count;i++)positions.push(...mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).toArray().map(x=>+x.toFixed(4)));
 frames.push({label,positions});
}
for(const [id,t] of [['idle',3],['walk-slow',3],['sit',3.5],['pushup',4.2]]){
 sim.run(sim.list.find(a=>a.id===id),t);capture(id);
}
const ex=mods.exercise, move=ex.FITNESS.find(x=>x.id==='squat'),pose=ex.makePose();
for(let i=0;i<180;i++){ex.movePose(pose,move,i/30);avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose}})}
capture('squat');
// Mount the same replacement GLB used by the browser before measuring cost.
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {mountHands}=await import('../docs/owner_hands.js');
const raw=readFileSync('docs/assets/owner-hand.glb');
const loader=new GLTFLoader().register(()=>({name:'probe-material',loadMaterial:()=>Promise.resolve(new T.MeshStandardMaterial())}));
const hand=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
if(!mountHands(T,avatar.root,hand))throw Error('Replacement hands failed to mount');
function drawn(){
 let triangles=0,calls=0,bytes=0;
 avatar.root.traverseVisible(o=>{
  if(!o.isMesh||!o.material||o.material.visible===false)return;
  const g=o.geometry, n=g.index?.count??g.attributes.position.count;
  const count=Math.min(n,g.drawRange.count);
  triangles+=Math.floor(count/3);calls+=Array.isArray(o.material)?g.groups.length:1;
  bytes+=Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0)+(g.index?.array.byteLength||0);
 });
 return {triangles,calls,bytes};
}
const samples=[];
for(let r=0;r<3;r++){
 const start=performance.now();
 for(let i=0;i<240;i++){ex.movePose(pose,move,i/30);avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose}});avatar.root.updateMatrixWorld(true)}
 samples.push((performance.now()-start)/240);
}
writeFileSync(process.argv[2],JSON.stringify({parts,faces,colors,frames,stats:{outfitVertices:g.attributes.position.count,drawn:drawn(),cpuFrameMs:samples,handGlbBytes:raw.length}}));
