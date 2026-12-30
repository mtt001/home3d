import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {makeDogBrain} from './dog_brain.js';
import * as looks from './dog_looks.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const [id,seed,turn] of [['狗-1',12,true],['狗-2',13,false]])
  test(id+' carries the planted paw into swing without a snap',{skip},async()=>{
    const T=await import(pathToFileURL(path).href);
    const {GLTFLoader}=await import(pathToFileURL(path.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')).href);
    const b=readFileSync('docs/'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url);
    const sculpt=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
    const r=makeDogRig(T,{id});r.root.userData.mountSculpt(sculpt,looks);
    const model=JSON.parse(readFileSync('docs/model.json')),brain=makeDogBrain(model,model.furniture,{seed});
    brain.setLivingRoom({hour:14,life:true,needs:false,dogLife:false,dogPair:false});
    const ids=['狗-1','狗-2'],tokens=[{},{}],hz=60,dt=1/hz,k=ids.indexOf(id);
    ids.forEach((d,i)=>brain.playHold(d,seed*.31,'stand',false,tokens[i]));
    for(let f=0;f<2*hz;f++)r.update(dt,brain.update(dt)[k]);
    const move=a=>ids.forEach((d,i)=>{const p=brain.poses[i];brain.playMove(d,{x:p.x+Math.cos(a)*180,y:p.y+Math.sin(a)*180},150,tokens[i]);});
    move(seed*.31);
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>r.root.getObjectByName(n+'-hip'));
    const last=hips.map(()=>new T.Vector3()),p=new T.Vector3();let peak=0;
    for(let f=0;f<4*hz;f++){
      if(turn&&f===hz)move(seed*.31+Math.PI/2);
      r.update(dt,brain.update(dt)[k]);r.root.updateMatrixWorld(true);
      hips.forEach((h,i)=>{
        p.set((k?23:24)*(i<2?.045:-.023),-42*.401,0).applyMatrix4(h.matrixWorld);
        if(f>0)peak=Math.max(peak,p.distanceTo(last[i])*hz);last[i].copy(p);
      });
    }
    assert.ok(peak<=700,'paw '+peak.toFixed(1)+' cm/s');
  });
