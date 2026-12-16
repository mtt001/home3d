import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {DETAIL,DETAIL_GENERATORS,atlasRect} from './building_core_detail.js';
import {CORE,buildBuildingCore} from './building_core.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

test('detail table has a generator per part and does not redefine core dimensions',()=>{
  for(const name of ['stairNosing','stairSkirting','stairRailing','stairPlate','stairLamp','stairDoor',
    'liftFrame','callPanel','lobbySign','lobbyLight','carHandrail','carMirror','carIndicator','carCeilingLight'])
    assert.equal(typeof DETAIL_GENERATORS[name],'function',name);
  assert.ok(DETAIL.stair.door.x0>=CORE.stair.x0);
  assert.ok(DETAIL.lift.call.z0>CORE.lift.doorZ1&&DETAIL.lift.call.z1<CORE.lift.z1);
  const r=atlasRect(3,2);assert.ok(r[0]>=0&&r[2]<=1&&r[1]>=0&&r[3]<=1);
});
t3('detail adds few draw calls, merged per material, and keeps the lift api',()=>{
  const plain=new T.Group(),rich=new T.Group();
  const a=buildBuildingCore(T,plain,0,0,{detail:false}),b=buildBuildingCore(T,rich,0,0);
  const count=g=>{let n=0;g.traverse(o=>{if(o.isMesh)n++;});return n;};
  const added=b.userData.detail.drawCalls;
  assert.ok(added>0&&added<60,'added draw calls '+added);
  assert.ok(count(b)-count(a)<60,'net meshes (old rails are replaced)');
  assert.ok(b.userData.detail.meshes.every(m=>m.geometry.attributes.position.count>0));
  b.userData.setLiftState({floor:0,callFloor:0,open:1,moving:false,height:CORE.floorHeights[0]});
  b.userData.setShaftVisible(false);
  const car=b.userData.car;assert.ok(car.children.some(o=>o.name==='Core detail carMirror'));
});
test('4F lobby omits the beside-lift sign plate while other floors retain it',()=>{
  const calls=[];
  const ctx={signs:{quad(...args){calls.push(args);}}};
  DETAIL_GENERATORS.lobbySign(ctx,2,0);
  DETAIL_GENERATORS.lobbySign(ctx,3,0);
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0][0],atlasRect(2,1));
});
