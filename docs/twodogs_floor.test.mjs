import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {makeDogBrain} from './dog_brain.js';

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
async function fixture(id,seed){
  const T=await import(pathToFileURL(path).href);
  const {GLTFLoader}=await import(pathToFileURL(path.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')).href);
  const bytes=readFileSync(new URL('./'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  const rig=makeDogRig(T,{id});rig.root.userData.mountSculpt(gltf);
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(model,model.furniture,{seed});
  brain.setLivingRoom({hour:14,life:true,needs:false,dogLife:false,dogPair:false});
  const ids=['狗-1','狗-2'],tokens=[{},{}],k=ids.indexOf(id),dt=1/60;
  ids.forEach((d,i)=>brain.playHold(d,seed*.31,'stand',false,tokens[i]));
  for(let f=0;f<120;f++)rig.update(dt,brain.update(dt)[k]);
  ids.forEach((d,i)=>{
    const p=brain.poses[i],a=seed*.31;
    brain.playMove(d,{x:p.x+Math.cos(a)*180,y:p.y+Math.sin(a)*180},150,tokens[i]);
  });
  return {rig,brain,k,dt};
}
for(const [id,seed] of [['狗-1',21],['狗-2',12]])
  test(id+' clears the level floor during a chase',{skip},async()=>{
    const {rig,brain,k,dt}=await fixture(id,seed);
    let low=Infinity;
    for(let f=0;f<240;f++){
      const p=brain.update(dt)[k];rig.update(dt,p);
      if(p.surface||p.pawFloor||p.sofa||p.airborne)continue;
      for(const n of ['front-near','front-far','rear-near','rear-far'])
        low=Math.min(low,rig.root.userData.lowest(rig.root.getObjectByName(n+'-hip')));
    }
    assert.ok(low>=-.25,'lowest sole '+low.toFixed(2)+' cm');
  });
