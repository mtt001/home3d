import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const LEGS=['rear-near','front-near','rear-far','front-far'];

// The order in which the paws reach forward and land, over a few strides.
async function footfalls(id,speed){
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig}=await import('./dog_rig.js');
  const {root,update}=makeDogRig(T,{id});
  const hips=LEGS.map(n=>root.getObjectByName(n+'-hip')),before=[[],[],[],[]],order=[];
  for(let i=0;i<300;i++){
    const x=i*speed/60;
    update(1/60,{state:'walk',speed,x,y:0,heading:0,phase:x*2*Math.PI/35});
    hips.forEach((hip,j)=>{
      const h=before[j];h.push(hip.rotation.z);
      // Forward-most sweep (hip angle at its peak) is the touchdown.
      if(i>120&&h.at(-2)>h.at(-3)&&h.at(-2)>=h.at(-1))order.push(j);
    });
  }
  return order;
}

test('a walking dog places hind then fore on the same side (lateral sequence)',{skip},async()=>{
  for(const id of ['狗-1','狗-2']){
    const order=await footfalls(id,45);
    assert.ok(order.length>8);
    for(let i=1;i<order.length;i++)
      assert.equal(order[i],(order[i-1]+1)%4,`${id}: ${order.map(j=>LEGS[j]).join(' → ')}`);
  }
});
