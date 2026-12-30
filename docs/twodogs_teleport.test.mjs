import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
const PARTS=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip','tail'];
// [unit of the page, pose before, distance moved in cm, pose on the frame of the move, pose after]
const CASES={
  'the walk slider moves a dog seated at the kerb':[.01,{state:'sit'},3000,{state:'stand',standImmediate:true},{state:'idle'}],
  'the window scene ends and puts a seated dog on open floor':[1,{state:'sit'},113,{state:'stand'},{state:'stand'}],
  'a sleeping dog is put somewhere else':[1,{state:'rest',sofa:'sleep'},150,{state:'stand'},{state:'stand'}],
};
for(const id of ['狗-1','狗-2'])for(const hz of [10,30,60])for(const [name,[unit,before,cm,move,after]] of Object.entries(CASES))
  test(id+' keeps legs and tail on when '+name+' at '+hz+' Hz',{skip},async()=>{
    const T=await import(pathToFileURL(path).href),{root,update}=makeDogRig(T,{id});
    new T.Group().add(root);root.scale.setScalar(unit);
    const parts=PARTS.map(n=>root.getObjectByName(n)),rest=parts.map(p=>p.position.clone());
    for(let f=0;f<3*hz;f++)update(1/hz,before);
    root.position.x+=cm*unit;
    let worst=0;
    for(let f=0;f<hz;f++){
      update(1/hz,f?after:move);
      parts.forEach((p,i)=>worst=Math.max(worst,p.position.distanceTo(rest[i])));
    }
    assert.ok(worst<40,'a part is '+worst.toFixed(1)+' cm from its joint');
  });
