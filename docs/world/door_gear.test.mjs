import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGear,GEAR_HOOKS} from './journey_gear.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('door gear stays on the hooks between journeys and clears the wall',{skip:!three},async()=>{
 const {THREE:T,avatar}=await (await import('../../tools/motion_fixture.mjs')).load();
 const scene=new T.Group(),gear=createJourneyGear({T,party:scene,avatar});
 gear.home();
 for(const name of ['pack','cap']){
  const item=gear.item(name),tip=new T.Vector3(...GEAR_HOOKS[name]);
  assert.ok(item.mesh.visible&&!item.source.visible);
  item.mesh.updateMatrixWorld(true);
  const p=new T.Vector3();let nearest=Infinity,max=-Infinity;
  for(let i=0;i<item.geo.attributes.position.count;i++){
   p.fromBufferAttribute(item.geo.attributes.position,i).applyMatrix4(item.mesh.matrixWorld);
   nearest=Math.min(nearest,p.distanceTo(tip));max=Math.max(max,p.x);
  }
  assert.ok(max<=945.2+1e-5,name+' wall '+max);
  assert.ok(nearest<=5,name+' hook '+nearest);
 }
 assert.ok(Math.abs(gear.item('pack').restQ.z)<1e-6,'pack hangs vertically');
 const pack=gear.item('pack'),straps=pack.source.geometry.userData.straps;
 const meanX=(start,end)=>{
  let x=0;const p=new T.Vector3();
  for(let i=start;i<end;i++)x+=p.fromArray(pack.base,3*i).applyQuaternion(pack.restQ).x;
  return x/(end-start);
 };
 assert.ok(meanX(straps[0].start,straps[0].start+4*(straps[0].steps+1))>
   meanX(0,straps[0].start),'shoulder straps face the wall, pocket faces the room');
 gear.home();
 assert.equal(scene.getObjectByName('journey-gear-hooks').visible,true);
});
