import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {load} from '../tools/motion_fixture.mjs';

test('the mounted terriers blink both glints and recover after the run',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const {THREE:T}=await load();
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  for(const [id,spec] of [['狗-1',DOG_SCULPT.maji],['狗-2',DOG_SCULPT.sara]]){
    const data=await readFile(new URL(spec.url,import.meta.url));
    const gltf=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
    const {root,update}=makeDogRig(T,{id});
    root.userData.mountSculpt(gltf);
    const body=root.getObjectByName('body');
    const {position:p,color:c}=root.getObjectByName('sculpt-head').children[0].geometry.attributes;
    const glints=[];
    for(let i=0;i<p.count;i++)if(c.getX(i)>.95&&c.getZ(i)>.86&&p.getX(i)>10.7&&p.getX(i)<11.6&&
      Math.abs(p.getZ(i))>4&&Math.abs(p.getZ(i))<5&&Math.abs(p.getY(i)-(id==='狗-1'?5.6:7.4))<.21)glints.push([i,p.getX(i)]);
    for(const side of [-1,1])assert.ok(glints.some(([i])=>p.getZ(i)*side>0));
    let shut=false;
    for(let i=0;i<200;i++){
      update(.02,{state:'stand'});
      if(glints.every(([j,x])=>p.getX(j)<x-1))shut=true;
    }
    assert.ok(shut,id);
    assert.ok(glints.every(([j,x])=>p.getX(j)===x));
    for(let i=0;i<160;i++)update(.02,{state:'chase',speed:210});
    let early=0,late=0;
    for(let i=0;i<600;i++){
      update(.02,{state:'stand',quietBlocked:true});
      const excursion=Math.abs(body.scale.y-1);
      if(i>20&&i<120)early=Math.max(early,excursion);
      if(i>500)late=Math.max(late,excursion);
    }
    assert.ok(early>.010&&late<.0076,`${id}: ${early} → ${late}`);
  }
});
