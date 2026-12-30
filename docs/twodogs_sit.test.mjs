import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const id of ['狗-1','狗-2'])for(const hz of [30,60])
  test(id+' rises from sitting without a paw snap at '+hz+' Hz',{skip},async()=>{
    const T=await import(pathToFileURL(path).href),{root,update}=makeDogRig(T,{id});
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
    const last=hips.map(()=>new T.Vector3()),p=new T.Vector3();let peak=0;
    for(let f=0;f<7*hz;f++){
      const state=f>=2*hz&&f<5*hz?'sit':'stand';
      update(1/hz,{state,x:0,y:0,heading:0});root.updateMatrixWorld(true);
      hips.forEach((h,i)=>{
        p.set((id==='狗-2'?23:24)*(i<2?.045:-.023),-42*.401,0).applyMatrix4(h.matrixWorld);
        if(f>=5*hz&&f<5.7*hz)peak=Math.max(peak,p.distanceTo(last[i])*hz);
        last[i].copy(p);
      });
    }
    assert.ok(peak<60,'rise paw '+peak.toFixed(1)+' cm/s');
  });
