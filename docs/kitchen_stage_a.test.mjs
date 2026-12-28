import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {kitchenSink,setKitchenActivity} from './kitchen_static.js';
import {coffeeCorner,SPOT,TIMER} from './kitchen_coffee.js';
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
 const g=coffeeCorner(T);assert.ok(stats(g).draws<=20);   // the kibble jar is its own part: he picks it up
 assert.ok(Math.hypot(SPOT.bowlA[0]-SPOT.bowlB[0],SPOT.bowlA[2]-SPOT.bowlB[2])>=9);
 assert.ok(SPOT.dripperTop[1]>22);
});
test('report construction timings and geometry', {skip:!T||process.env.HOME3D_TIMING!=='1'},()=>{
 const build=()=>[coffeeCorner(T),kitchenSink(T,72,60,82)];
 for(let i=0;i<3;i++) build();
 const t=performance.now();let groups;
 for(let i=0;i<20;i++) groups=build();
 console.log('stage A geometry',JSON.stringify({coffee:stats(groups[0]),sink:stats(groups[1]),buildMs:(performance.now()-t)/20}));
});
test('timer clears the bowl and scale in plan',()=>{
 const [x,z]=TIMER, [bx,,bz]=SPOT.bowlB;
 const dx=Math.max(0,Math.abs(x-bx)-2.75), dz=Math.max(0,Math.abs(z-bz)-2.25);
 assert.ok((dx/4.7)**2+(dz/10.5)**2>1,'timer clears the bowl rim');
 assert.ok(x-2.75 > SPOT.scale[0]+6,'timer clears scale');
});
test('parked kettle follows rebuilds and hidden furniture without retaining groups', {skip:!T},()=>{
 const old=kitchenSink(T,72,60,82), material=old.getObjectByName('kitchen-parked-kettle');
 assert.ok(material.visible);
 setKitchenActivity('brew');assert.equal(material.visible,false);
 const rebuilt=kitchenSink(T,72,60,82);rebuilt.visible=false;
 assert.equal(rebuilt.getObjectByName('kitchen-parked-kettle').visible,false);
 assert.equal(material.visible,false);
 setKitchenActivity('bowls');rebuilt.visible=true;
 assert.equal(material.visible,true);
});
test('real avatar restore and animate preserve kettle state across frames and cancellation', {skip:!T},async()=>{
 const {load}=await import('../tools/motion_fixture.mjs');
 const {avatar,THREE}=await load();
 const sink=kitchenSink(THREE,72,60,82), material=sink.getObjectByName('kitchen-parked-kettle');
 avatar.root.parent.add(sink);
 const scene=avatar.root.parent, traverse=scene.traverse;let sceneWalks=0;
 scene.traverse=function(...args){sceneWalks++;return traverse.apply(this,args);};
 const writes=[];let visible=material.visible;
 Object.defineProperty(material,'visible',{configurable:true,get:()=>visible,set:v=>{writes.push(v);visible=v;}});
 const opts={x:0,z:0,yaw:0,visible:true,dt:1/60};
 try{
  for(let i=0;i<12;i++)avatar.update({...opts,life:{id:'brew',t:i/60,weight:1}});
  assert.equal(visible,false);
  assert.deepEqual(writes,[false],'restore must not toggle on each frame');
  assert.equal(sceneWalks,0,'avatar updates do not traverse the room');
  avatar.update({...opts,life:{id:'bowls',t:1,weight:1}});
  assert.equal(visible,true);
  avatar.update({...opts,life:{id:'brew',t:1,weight:1}});
  avatar.hide();assert.equal(visible,true,'hide cancels brew');
  avatar.update({...opts,life:{id:'brew',t:2,weight:1}});
  avatar.update({...opts,visible:false,life:{id:'brew',t:3,weight:1}});
  assert.equal(visible,true,'invisible update cancels brew');
  avatar.update({...opts,life:{id:'brew',t:4,weight:1}});
  avatar.update({...opts,life:null});assert.equal(visible,true,'cancelled life restores kettle');
 }finally{
  avatar.hide();scene.traverse=traverse;sink.removeFromParent();delete material.visible;material.visible=true;
 }
});
