import test from 'node:test';
import assert from 'node:assert/strict';
import {nearLeaves,leafGaps} from './layers/leaf_edges.js';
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
  leaves.tick(0,0,1,0);assert.equal(leafGaps.value,1);
  world.reduced=true;leaves.tick(0,0,1,0);assert.equal(batch.visible,false);
  assert.equal(leafGaps.value,0,'no cards, no gaps in the crowns');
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

test('stationary camera sees streamed greenery and parked bikes leave with their lane',{skip:!three},async()=>{
  const T=await import(three);
  const {World}=await import('./world.js');
  const {closeParking}=await import('./layers/near_vehicles.js');
  const root=new T.Group(),world=new World({root,context:{journeyOutdoor:true,journeyActive:true}});
  const tile=new T.Group();
  tile.userData.shrubs=[{x:1,y:.4,z:0,r:.5,h:.4,color:[.2,.4,.1]}];
  const bike=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);
  bike.setMatrixAt(0,new T.Matrix4().makeTranslation(1,0,0));
  bike.setColorAt(0,new T.Color(0x224466));
  tile.userData.parkingMesh=bike;
  world.addLayer({id:'trees',region:[],build:()=>null,dispose(){}});
  world.addLayer({id:'lanes',region:[0,0,2,2],maxDist:5,build:()=>tile,dispose(){}});
  world.setEnabled(true);
  const leaves=nearLeaves(T,world),parking=closeParking(T,world);
  const [batch]=root.children;
  function check(on){
    leaves.tick(0,0,1,0);parking.tick(0,0,1,0);
    assert.equal(batch.count>0,on);
    assert.equal(bike.instanceMatrix.array[13],on?-1e6:0);
  }
  check(false);
  world.update(0,0);check(true);
  world.setHiddenLayers(['lanes']);check(false);
  world.setHiddenLayers([]);check(true);
  world.update(30,30);check(false);
  leaves.dispose();parking.dispose();bike.geometry.dispose();bike.material.dispose();bike.dispose();
});

test('planting of the home-gate tile (the slope lattice and its bush) gets the same leaves',{skip:!three},async()=>{
  const T=await import(three),root=new T.Group(),tile=new T.Group();
  tile.userData.shrubs=[{x:2,y:.02,z:0,r:.6,h:.7,color:[.1,.2,.05]}];
  const layers=new Map([['trees',{loaded:new Map()}],['home-gate',{loaded:new Map([['gate',tile]])}]]);
  const leaves=nearLeaves(T,{root,context:{journeyOutdoor:true,journeyActive:true},layers});
  leaves.tick(0,0,1,0);
  assert.ok(root.children[0].count>=30);
  leaves.dispose();
});

test('hill crowns and tile planting get leaf cards, only near the camera and never more than the batch holds',{skip:!three},async()=>{
  const T=await import(three),{CARDS}=await import('./layers/leaf_edges.js');
  const root=new T.Group(),tile=new T.Group();
  const clump=x=>({x,y:5,z:0,rx:1.2,ry:1.4,rz:1.2,color:[.2,.4,.1]});
  tile.userData.foliage=[clump(8)];
  const layers=new Map([['trees',{loaded:new Map()}],['landmarks',{loaded:new Map([['hill',tile]])}]]);
  const leaves=nearLeaves(T,{root,context:{journeyOutdoor:true,journeyActive:true},layers});
  leaves.tick(0,0,1,0);
  const [batch]=root.children;
  assert.ok(batch.count>=8&&batch.material.alphaTest>0&&!batch.material.transparent);
  // Gathered past the distance where the shader has shrunk a card to nothing (33 m), so none appears full size.
  tile.userData.foliage=[clump(35)];leaves.tick(2,0,1,0);assert.ok(batch.count>0);
  tile.userData.foliage=[clump(60)];leaves.tick(4,0,1,0);assert.equal(batch.count,0);
  tile.userData.foliage=Array.from({length:900},(_,i)=>clump(5+i%20));
  leaves.tick(0,0,1,0);assert.equal(batch.count,CARDS);
  leaves.dispose();
});

test('mapped trees mark their wood, so the near-crown gaps cut leaves only',{skip:!three},async()=>{
  const T=await import(three);
  for(let form=0;form<5;form++){
    const g=treeGeometry(T,form),wood=g.attributes.wood;
    assert.equal(wood.count,g.attributes.position.count);
    const marked=wood.array.reduce((n,v)=>n+v,0);
    assert.ok(marked>0&&marked<wood.count,`form ${form}`);
    for(const start of g.userData.rims)assert.equal(wood.array[start],0);
    g.dispose();
  }
});

test('a season change repaints the cards while he stands still',{skip:!three},async()=>{
  const T=await import(three),{createWeather}=await import('../weather.js');
  const root=new T.Group(),tile=new T.Group();
  const clump=color=>({x:8,y:5,z:0,rx:1.2,ry:1.4,rz:1.2,color});
  tile.userData.foliage=[clump([.2,.4,.1])];
  const layers=new Map([['trees',{loaded:new Map()}],['landmarks',{loaded:new Map([['hill',tile]])}]]);
  const leaves=nearLeaves(T,{root,context:{journeyOutdoor:true,journeyActive:true},layers});
  leaves.tick(0,0,1,0);
  const [batch]=root.children,before=batch.instanceColor.array[0];
  tile.userData.foliage=[clump([.6,.3,.1])];
  leaves.tick(0,0,1,0);assert.equal(batch.instanceColor.array[0],before,'no gathering without a reason');
  const weather=createWeather(T,{});
  weather.setSeason('autumn');
  leaves.tick(0,0,1,0);assert.notEqual(batch.instanceColor.array[0],before);
  weather.setSeason('original');leaves.dispose();
});
