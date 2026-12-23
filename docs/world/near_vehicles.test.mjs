import test from 'node:test';
import assert from 'node:assert/strict';
import {vehicleShape,closeParking} from './layers/near_vehicles.js';

const three=process.env.HOME3D_THREE_MODULE;
test('nearest parking keeps paint separate and fits the tread and triangle envelope',{skip:!three},async()=>{
  const T=await import(three);
  for(const car of [true,false]){
    const g=vehicleShape(T,car);
    g.computeBoundingBox();
    assert.ok(g.index.count/3<3300);
    assert.ok(Math.abs(g.boundingBox.min.y)<1e-5);
    assert.ok(g.attributes.normal.array.every(Number.isFinite));
    assert.ok(g.attributes.paint.array.includes(1)&&g.attributes.paint.array.includes(0));
    assert.ok(g.boundingBox.max.z<=(car?1.05:.321));
  }
});
test('only four original bikes give way, including after moving back or leaving the walk',{skip:!three},async()=>{
  const T=await import(three),group=new T.Group(),root=new T.Group();
  const m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),6);
  for(let i=0;i<6;i++){
    m.setMatrixAt(i,new T.Matrix4().makeTranslation(i*2,.1*i,0));m.setColorAt(i,new T.Color(0x223344));
  }
  const original=m.instanceMatrix.array.slice();
  group.userData.parkingMesh=m;
  const context={journeyOutdoor:true},layer={loaded:new Map([['row',group]])};
  const lod=closeParking(T,{root,context,layers:new Map([['lanes',layer]])});
  lod.tick(0,0);
  assert.equal(root.children[0].count,4);
  assert.equal(m.instanceMatrix.array.filter(y=>y===-1e6).length,4);
  lod.tick(10,0);assert.equal(m.instanceMatrix.array[13],0);
  lod.tick(0,0);context.journeyOutdoor=false;lod.tick(0,0);
  assert.deepEqual(m.instanceMatrix.array,original);
  lod.dispose();assert.equal(root.children.length,0);
});
