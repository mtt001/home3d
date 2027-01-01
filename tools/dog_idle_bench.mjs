// Compare idle brain and sculpted rig updates under the shared heavy lock.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';

if(!process.env.DOG_BASELINE_ROOT)throw Error('Set DOG_BASELINE_ROOT to baseline docs');
const three=pathToFileURL(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const T=await import(three.href);
const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',three));
const versions=[];
for(const root of [pathToFileURL(process.env.DOG_BASELINE_ROOT.replace(/\/$/,'')+'/'),new URL('../docs/',import.meta.url)]){
  const imp=p=>import(new URL(p,root));
  versions.push({root,...await imp('dog_brain.js'),...await imp('dog_rig.js'),...await imp('kitchen_photo.js')});
}
const model=JSON.parse(readFileSync(new URL('model.json',versions[0].root)));
const sculpts=[];
for(const key of ['maji','sara']){
  const bytes=readFileSync(new URL(versions[0].DOG_SCULPT[key].url,versions[0].root));
  sculpts.push(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),''));
}
function run(v,seed){
  const items=v.applyKitchenPhoto(model.furniture.map(f=>({...f,visible:true})));
  const brain=v.makeDogBrain(model,items,{seed,storage:null});
  const rigs=items.filter(f=>f.category==='dog').map((dog,i)=>{
    const rig=v.makeDogRig(T,dog);
    rig.root.userData.mountSculpt(sculpts[i]);
    return rig;
  });
  const points=[{x:600,y:420},{x:680,y:480},{x:480,y:510},{x:560,y:550}];
  const owner={...points[seed%4],yaw:0};
  const room={hour:10,tuckIn:true,life:true,dogLife:true,dogPair:true,needs:true,owner,ownerPath:null};
  brain.setLivingRoom(room);
  let elapsed=0;
  for(let n=-120;n<1800;n++){
    const start=performance.now();
    const poses=brain.update(1/60);
    poses.forEach((p,i)=>{
      const rig=rigs[i];
      rig.root.position.set(p.x,p.elevation||0,p.y);
      rig.root.userData.airborne=!!p.airborne;
      rig.update(1/60,p);
    });
    if(n>=0)elapsed+=performance.now()-start;
  }
  return elapsed/1800;
}
const samples=[[],[]];
for(let round=-1;round<5;round++)for(const i of round%2?[1,0]:[0,1]){
  const mean=[3,8,21,3,8,21].map(seed=>run(versions[i],seed)).reduce((a,b)=>a+b,0)/6;
  if(round>=0)samples[i].push(mean);
}
const median=a=>[...a].sort((x,y)=>x-y)[2];
for(const [i,name] of ['baseline','current'].entries()){
  const a=samples[i];
  console.log(name,{msPerFrame:a,median:median(a),spread:Math.max(...a)-Math.min(...a)});
}
console.log('delta percent',100*(median(samples[1])/median(samples[0])-1));
