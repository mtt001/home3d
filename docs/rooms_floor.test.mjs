// The pieces without a furniture record: walkers and dogs go round them, the doors stay passable,
// and they leave with the furniture they belong to.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FLOOR_ITEMS,standing,withRoomPieces,furnished} from './rooms_floor.js';
import {createNav} from './fpv_nav.js';
import {findPath} from './fpv_path.js';
import {makeDogBrain} from './dog_brain.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {TUB,SPOT,WATCH,DOOR} from './dog_bath.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url),'utf8'));
const items=applyKitchenPhoto(structuredClone(M.furniture));
const all=withRoomPieces(items);

test('each piece blocks the floor where it stands, only while its record is there',()=>{
  assert.deepEqual(standing(items).map(p=>p.id),FLOOR_ITEMS.map(p=>p.id));
  assert.equal(M.furniture.some(f=>FLOOR_ITEMS.some(p=>p.id===f.id)),false);
  const nav=createNav(M,()=>all);nav.refresh();
  for(const p of FLOOR_ITEMS)assert.equal(nav.free(p.x,p.y),false,p.id);
  for(const p of FLOOR_ITEMS){
    const without=items.filter(f=>f.id!==p.anchor),hidden=items.map(f=>f.id===p.anchor?{...f,visible:false}:f);
    for(const list of [without,hidden])assert.equal(standing(list).some(s=>s.id===p.id),false,p.id);
  }
  assert.deepEqual(standing([]),[]);
  assert.equal(furnished([]),false);
  assert.equal(furnished(items.map(f=>({...f,visible:false}))),false);
});

const ROUTES={bathroom:[{x:600,y:466},{x:190,y:420}],kitchen:[{x:600,y:466},{x:380,y:580}],
  bedroom:[{x:600,y:466},{x:288,y:310}],'bath door to kitchen':[{x:262,y:466},{x:380,y:580}]};

test('he still gets through the bathroom, kitchen and bedroom doors',()=>{
  const plain=createNav(M,()=>items),nav=createNav(M,()=>all);plain.refresh();nav.refresh();
  for(const [name,[a,b]] of Object.entries(ROUTES)){
    assert.ok(findPath(plain,a,b).length,name+' without the pieces');
    const path=findPath(nav,a,b),end=path.at(-1);
    assert.ok(end&&Math.hypot(end.x-b.x,end.y-b.y)<12,name);
  }
  for(const p of [TUB,SPOT,WATCH,DOOR])assert.equal(nav.free(p.x,p.y),plain.free(p.x,p.y),`dog bath spot ${p.x},${p.y}`);
});

test('both dogs still get through the same doors',()=>{
  for(const id of ['狗-1','狗-2'])for(const [name,[a,b]] of Object.entries(ROUTES)){
    const reach=list=>{
      const brain=makeDogBrain(M,list.map(f=>f.id===id?{...f,...a}:{...f}));
      // Asking for a trip into the bathroom is what opens the inside doorways to the dog grid.
      assert.ok(brain.tripPlan([id],M.rooms.find(r=>r.name==='浴廁').points),`${id} can plan a bathroom trip`);
      const path=brain.findDogPath(id,b),end=path.at(-1);
      return end?Math.hypot(end.x-b.x,end.y-b.y):Infinity;
    };
    const before=reach(items),after=reach(all);
    assert.ok(before<30,`${id} ${name} without the pieces: ${before}`);
    assert.ok(after<=before+1,`${id} ${name}: ${after}`);
  }
});
