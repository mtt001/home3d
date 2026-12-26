import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {kitchenSink,setKitchenActivity} from './kitchen_static.js';
import {coffeeCorner,SPOT} from './kitchen_coffee.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=path&&await import(pathToFileURL(path).href);
const stats=g=>{let draws=0,triangles=0;g.traverse(m=>{if(m.isMesh){draws++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;}});return {draws,triangles};};
test('recessed sink has an open center and a floor below the counter', {skip:!T},()=>{
 const g=kitchenSink(T,72,60,82);g.updateMatrixWorld(true);
 const ray=new T.Raycaster(new T.Vector3(-6,100,-2),new T.Vector3(0,-1,0));
 const hits=ray.intersectObject(g,true);
 assert.ok(hits.length);assert.ok(hits[0].point.y<70,'center is below the worktop');
 ray.set(new T.Vector3(35,100,-2),new T.Vector3(0,-1,0));
 assert.ok(Math.abs(ray.intersectObject(g,true)[0].point.y-82)<.01,'counter remains solid beside hole');
 assert.ok(stats(g).draws<=16);
});
test('coffee fittings are merged and the two dishes have separate footprints', {skip:!T},()=>{
 const g=coffeeCorner(T);assert.ok(stats(g).draws<=18);
 assert.ok(Math.abs(SPOT.bowlA[0]-SPOT.bowlB[0])>=9);
 assert.ok(SPOT.dripperTop[1]>22);
});
test('report construction timings and geometry', {skip:!T||process.env.HOME3D_TIMING!=='1'},()=>{
 const build=()=>[coffeeCorner(T),kitchenSink(T,72,60,82)];
 for(let i=0;i<3;i++) build();
 const t=performance.now();let groups;
 for(let i=0;i<20;i++) groups=build();
 console.log('stage A geometry',JSON.stringify({coffee:stats(groups[0]),sink:stats(groups[1]),buildMs:(performance.now()-t)/20}));
});
test('the parked kettle yields to the held kettle during brew', {skip:!T},()=>{
 const sink=kitchenSink(T,72,60,82), kettle=sink.getObjectByName('kitchen-parked-kettle');
 assert.ok(kettle.visible);
 setKitchenActivity('brew',sink);assert.equal(kettle.visible,false);
 setKitchenActivity('bowls',sink);assert.equal(kettle.visible,true);
});
test('rebuilding or hiding furniture during brew uses the current scene', {skip:!T},()=>{
 const scene=new T.Group(), owner=new T.Group();scene.add(owner);
 const old=kitchenSink(T,72,60,82);scene.add(old);
 setKitchenActivity('brew',owner);
 scene.remove(old);
 const rebuilt=kitchenSink(T,72,60,82);rebuilt.visible=false;scene.add(rebuilt);
 assert.equal(rebuilt.getObjectByName('kitchen-parked-kettle').visible,false);
 setKitchenActivity('bowls',owner);
 rebuilt.visible=true;
 assert.equal(rebuilt.getObjectByName('kitchen-parked-kettle').visible,true);
 assert.equal(old.getObjectByName('kitchen-parked-kettle').visible,false,'removed furniture is not touched');
});
