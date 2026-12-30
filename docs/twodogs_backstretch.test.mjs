import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const id of ['狗-1','狗-2'])
  test(id+' releases a back stretch without snapping the head to centre',{skip},async()=>{
    const T=await import(pathToFileURL(path).href);
    let fastest=0;
    for(let cut=18;cut<=150;cut++){
      const {root,update}=makeDogRig(T,{id});
      const head=root.getObjectByName('head'),q=new T.Quaternion();
      for(let f=0;f<60;f++)update(1/60,{state:'stand',x:0,y:0,heading:0});
      for(let f=0;f<cut;f++)update(1/60,{state:'stand',activity:'backStretch',actionTime:f/60,x:0,y:0,heading:0});
      q.copy(head.quaternion);
      update(1/60,{state:'stand',x:0,y:0,heading:0});
      fastest=Math.max(fastest,q.angleTo(head.quaternion)*60);
    }
    assert.ok(fastest<3.5,'back stretch release '+fastest.toFixed(2)+' rad/s');
  });
