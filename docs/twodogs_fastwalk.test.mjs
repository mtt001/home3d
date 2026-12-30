import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
// walk3d.js: 1.3 m/s times the speed button, with the pose speed capped at 400.
for(const id of ['狗-1','狗-2'])for(const hz of [10,30,60])for(const times of [1,2,4,8,16])
  test(id+' keeps the legs on in the walk at speed x'+times+', '+hz+' Hz',{skip},async()=>{
    const T=await import(pathToFileURL(path).href),{root,update}=makeDogRig(T,{id});
    new T.Group().add(root);root.scale.setScalar(.01);
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip')),rest=hips.map(p=>p.position.clone());
    for(let f=0;f<hz;f++)update(1/hz,{state:'idle'});
    let worst=0;
    for(let f=0;f<5*hz;f++){
      root.position.x+=1.3*times/hz;
      update(1/hz,{state:'walk',speed:Math.min(400,130*times)});
      hips.forEach((p,i)=>worst=Math.max(worst,p.position.distanceTo(rest[i])));
    }
    assert.ok(worst<20,'a leg is '+worst.toFixed(1)+' cm from its joint');
  });
