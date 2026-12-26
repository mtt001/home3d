import {load} from './motion_fixture.mjs';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
const {avatar,THREE:T}=await load();
const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
const {mountHands}=await import('../docs/owner_hands.js');
const raw=readFileSync('docs/assets/owner-hand.glb');
const loader=new GLTFLoader().register(()=>({name:'bench-material',loadMaterial:()=>Promise.resolve(new T.MeshStandardMaterial())}));
const glb=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
if(!mountHands(T,avatar.root,glb))throw Error('Hands unavailable');
const ex=await import('../docs/avatar_exercise.js'), pose=ex.makePose();
const moves=['squat','pushup'].map(id=>ex.FITNESS.find(m=>m.id===id));
function frame(i){
 ex.movePose(pose,moves[Math.floor(i/120)%2],(i%120)/30);
 avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/30,exercise:{pose}});
 avatar.root.updateMatrixWorld(true);
}
for(let i=0;i<360;i++)frame(i);
const ms=[];
for(let r=0;r<5;r++){
 const t=performance.now();for(let i=0;i<720;i++)frame(i);
 ms.push((performance.now()-t)/720);
}
console.log(JSON.stringify({framesPerSample:720,cpuMs:ms}));
