import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {buildTrees} from '../trees.js';

const three=process.env.HOME3D_THREE_MODULE;

test('bare winter courtyard trees keep a real trunk and visible limbs',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),group=buildTrees(T,new T.Group());
  const m=new T.Matrix4(),p=new T.Vector3(),q=new T.Quaternion(),s=new T.Vector3(),wood=[];
  for(const mesh of group.children.filter(o=>o.name.startsWith('courtyard-tree-wood')))
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,m);m.decompose(p,q,s);
      wood.push({x:p.x,y:p.y,z:p.z,length:s.y,across:Math.abs(s.x)});// unit diameter cylinder
    }
  for(const [x,z] of [[155,-2390],[405,-2110],[700,-1815]]){
    const near=wood.filter(w=>Math.hypot(w.x-x,w.z-z)<30&&w.length>90);
    const base=near.filter(w=>w.y<150);
    assert.ok(base.length&&base.every(w=>w.across>=32&&w.across<=45),'lower trunk 32-45 cm across');
    assert.ok(near.every(w=>w.across>=16),'leader never thinner than 16 cm');
  }
  const thinnest=Math.min(...wood.map(w=>w.across));
  assert.ok(thinnest>=3.5,'twigs stay visible from the window: '+thinnest);
});
