import test from 'node:test';
import assert from 'node:assert/strict';
import {nearLeaves} from './layers/leaf_edges.js';
import {treeGeometry} from './layers/trees.js';

const three=process.env.HOME3D_THREE_MODULE;
test('leaf edges use one opaque batch near camera and follow reduced load',{skip:!three},async()=>{
  const T=await import(three);
  const root=new T.Group(),source=new T.InstancedMesh(treeGeometry(T,0),new T.MeshBasicMaterial(),9);
  const group=new T.Group(),tile=new T.Group();tile.add(group);
  group.userData.edgeTrees=Array.from({length:9},(_,index)=>{
    source.setMatrixAt(index,new T.Matrix4().makeTranslation(index*2,0,0));
    source.setColorAt(index,new T.Color(0xdddddd));
    return {x:index*2,z:0,mesh:source,index,cx:0,cz:0};
  });
  const world={root,context:{journeyOutdoor:true,journeyActive:true},layers:new Map([['trees',{loaded:new Map([['t',tile]])}]])};
  const leaves=nearLeaves(T,world);leaves.tick(0,0,1,0);
  const [batch]=root.children;
  assert.equal(root.children.length,1);
  assert.ok(!batch.material.transparent&&batch.count>0);
  assert.ok(batch.count*batch.geometry.attributes.position.count/3<=25200);
  assert.ok(batch.instanceMatrix.array.every(Number.isFinite));
  leaves.tick(100,0,1,0);assert.equal(batch.count,0);
  world.reduced=true;leaves.tick(0,0,1,0);assert.equal(batch.visible,false);
  leaves.dispose();assert.equal(root.children.length,0);
});

test('lane shrubs share the crown batch, stay bounded and leave with their tile',{skip:!three},async()=>{
  const T=await import(three),root=new T.Group(),tile=new T.Group();
  tile.userData.shrubs=Array.from({length:80},(_,i)=>({x:1+i*.1,y:.4,z:0,r:.5,h:.4,color:[.2,.4,.1]}));
  const layers=new Map([['trees',{loaded:new Map()}],['lanes',{loaded:new Map([['lane',tile]])}]]);
  const leaves=nearLeaves(T,{root,context:{journeyOutdoor:true,journeyActive:true},layers});
  leaves.tick(0,0,1,0);
  const [batch]=root.children;
  assert.equal(root.children.length,1);
  assert.ok(batch.count>0&&batch.count*batch.geometry.attributes.position.count/3<24000);
  assert.ok(batch.instanceMatrix.array.every(Number.isFinite));
  tile.visible=false;
  leaves.tick(2,0,1,0);
  assert.equal(batch.count,0);
  leaves.dispose();
});
