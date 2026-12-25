import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SpatialBatch,updateSpatialVisibility} from '../docs/walk3d/spatial-batch.js';
import {buildPavement} from '../docs/walk3d/pedestrian.js';

class Recorder{
  triangles=[];
  tri(a,b,c,color){this.triangles.push([a,b,c,color]);}
  quad(a,b,c,d,color){this.tri(a,b,c,color);this.tri(a,c,d,color);}
  finish(opts,material){
    return {triangles:this.triangles,material:material||{},opts,
      geometry:{computeBoundingSphere(){}}};
  }
}
const tile=([a,b,c])=>Math.floor((a[0]+b[0]+c[0])/750)+','+
  Math.floor((a[2]+b[2]+c[2])/750);

test('triangles crossing positive and negative tile edges are emitted once with winding and colors intact',()=>{
  const original=new Recorder(),spatial=new SpatialBatch(Recorder);
  const quads=[
    [[249,1,0],[253,2,0],[253,3,2],[249,2,2],0x123456],
    [[-251,1,-1],[-249,1,-1],[-249,1,1],[-251,1,1],0xffeedd],
    [[-5,3,1],[-1,3,1],[-1,3,4],[-5,3,4],0x123456]
  ];
  for(const q of quads){original.quad(...q);spatial.quad(...q);}
  const objects=spatial.finish({polygonOffset:true});
  const groups=new Map();
  for(const tri of original.triangles){
    const k=tile(tri);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(tri);
  }
  assert.equal(objects.length,groups.size);
  for(const obj of objects){
    assert.deepEqual(obj.triangles,groups.get(tile(obj.triangles[0])));
    assert.equal(obj.material,objects[0].material);
    assert.deepEqual(obj.opts,{polygonOffset:true});
  }
  assert.equal(objects.reduce((n,o)=>n+o.triangles.length,0),6);
});

test('depth culling retains spheres crossing the fog boundary and restores visibility',()=>{
  const obj=(z,radius)=>({geometry:{boundingSphere:{center:{x:0,y:0,z},radius}}});
  const objects=[obj(-800,30),obj(-820,10),obj(900,2)];
  const camera={matrixWorldInverse:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}};
  updateSpatialVisibility(objects,camera,780);
  assert.deepEqual(objects.map(o=>o.visible),[true,false,true]);
  camera.matrixWorldInverse.elements[10]=-1;
  updateSpatialVisibility(objects,camera,780);
  assert.deepEqual(objects.map(o=>o.visible),[true,true,false]);
});

test('real pavement preserves triangle count and surface heights when partitioned',async()=>{
  const world=JSON.parse(await readFile(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
  const ground=()=>0;
  const nearest=(x,z,[a,b],[c,d])=>{
    const dx=c-a,dz=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    return [Math.hypot(x-a-t*dx,z-b-t*dz),t];
  };
  // Count without retaining a second global copy of the geometry.
  class Counter{
    count=0;
    tri(){this.count++;}
    quad(){this.count+=2;}
    finish(){return {count:this.count,material:{},geometry:{computeBoundingSphere(){}}};}
  }
  let expected,objects;
  const h1=buildPavement(world,new Counter(),ground,nearest,o=>expected=o.count);
  const h2=buildPavement(world,new SpatialBatch(Counter),ground,nearest,o=>objects=o);
  assert.ok(objects.length>1);
  assert.equal(objects.reduce((n,o)=>n+o.count,0),expected);
  assert.equal(expected,224850);   // the gutter in, in-line kerb faces shared (12/25)
  for(const sw of world.sidewalks.slice(0,30)){
    const [x,z]=sw.p[0];
    assert.equal(h1(x,z),h2(x,z));
  }
});

test('real road, path and bridge geometry retain counts and walking surfaces',async()=>{
  const {buildRoadGeometry,emitBeam}=await import('../docs/walk3d/road-geometry.js');
  const world=JSON.parse(await readFile(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
  class Counter{
    count=0;
    tri(){this.count++;}
    quad(){this.count+=2;}
    finish(){return {count:this.count,material:{},geometry:{computeBoundingSphere(){}}};}
  }
  const ground=(x,z)=>Math.sin(x/23)*Math.cos(z/31)*2;
  function build(spatial){
    const make=()=>spatial?new SpatialBatch(Counter):new Counter();
    const streets=make(),paths=make(),details=make(),surfaces=[];
    buildRoadGeometry(world,{streets,paths,surfaces,ground,
      beam:(...args)=>emitBeam(details,...args)});
    const counts=[streets,paths,details].map(b=>spatial?
      b.finish().reduce((n,o)=>n+o.count,0):b.finish().count);
    return {counts,surfaces};
  }
  const original=build(false),partitioned=build(true);
  assert.deepEqual(partitioned.counts,original.counts);
  assert.ok(original.counts.every(n=>n>0));
  assert.equal(original.counts[2],52990);   // with the dark front edge of each hillside step
  assert.equal(partitioned.surfaces.length,original.surfaces.length);
  for(let i=0;i<original.surfaces.length;i++){
    const a=original.surfaces[i],b=partitioned.surfaces[i];
    assert.deepEqual([b.a,b.b,b.width],[a.a,a.b,a.width]);
    for(const t of [0,.5,1])assert.equal(b.y(t),a.y(t));
  }
});
