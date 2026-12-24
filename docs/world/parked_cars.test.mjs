import test from 'node:test';
import assert from 'node:assert/strict';
import {carShape,buildParkedCars,CAR_TYPES} from './layers/parked_cars.js';
import {closeParking} from './layers/near_vehicles.js';

const three=process.env.HOME3D_THREE_MODULE;
const box=(a,from=0,count=a.count)=>{
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=from;i<from+count;i++)for(const [k,v] of [a.getX(i),a.getY(i),a.getZ(i)].entries()){lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v);}
  return {lo,hi};
};

test('each body type: near under 4000 triangles, far under 600, wheels inside the body, nothing under the ground',{skip:!three},async()=>{
  const T=await import(three);
  for(const type of [...Object.keys(CAR_TYPES),'cover'])for(const level of ['near','far']){
    const g=carShape(T,type,level),a=g.attributes,triangles=a.position.count/3;
    assert.ok(triangles>100&&triangles<=(level==='near'?4000:600),`${type} ${level}: ${triangles}`);
    assert.ok(a.position.array.every(Number.isFinite)&&a.normal.array.every(Number.isFinite));
    const {lo,hi}=box(a.position);
    assert.ok(lo[1]>-.01,`${type} ${level} below ground ${lo[1]}`);
    const k=CAR_TYPES[type==='cover'?'hatch':type];
    assert.ok(hi[0]<=k.L/2+.03&&lo[0]>=-k.L/2-.03);
    // tyres (the only geometry near the ground) stay within the body's width
    for(let i=0;i<a.position.count;i++)if(a.position.getY(i)<.2)assert.ok(Math.abs(a.position.getZ(i))<=k.W/2,`${type} wheel sticks out`);
    assert.equal(a.paint.array.includes(1),type!=='cover');
  }
});

test('the far row is one mesh with one shadow, and only the cars beside the lens are swapped for near ones',{skip:!three},async()=>{
  const T=await import(three),group=new T.Group(),root=new T.Group();
  const cars=[0,6,12,40].map((x,i)=>({x,y:0,z:1,tx:1,tz:0,pitch:0,color:0x5a5f63,covered:i===3}));
  group.userData.parkedCars=buildParkedCars(T,group,cars,{origin:new T.Vector3(),scale:100,material:new T.MeshBasicMaterial()});
  assert.deepEqual(group.children.map(o=>o.name),['Parked cars','Parked car shadows']);
  const at=group.children[0].geometry.attributes.position,original=at.array.slice();
  assert.ok(at.count/3<=600*cars.length);
  const context={journeyOutdoor:true},lod=closeParking(T,{root,context,layers:new Map([['home-gate',{loaded:new Map([['g',group]])}]])});
  lod.tick(-1,0,1,0);
  assert.ok(root.children.length>=2&&root.children.every(m=>m.name.startsWith('Close parked cars ')));
  assert.ok(box(at,group.userData.parkedCars[0].start,group.userData.parkedCars[0].count).hi[1]<-1e6,'the far copy of a near car is hidden');
  assert.ok(box(at,group.userData.parkedCars[3].start,group.userData.parkedCars[3].count).hi[1]>0,'the covered one stays');
  context.journeyOutdoor=false;lod.tick(-1,0,1,0);
  assert.deepEqual(at.array,original);
  lod.dispose();assert.equal(root.children.length,0);
});
