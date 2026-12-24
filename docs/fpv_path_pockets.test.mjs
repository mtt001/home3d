// 睡覺 once said 「主人走不到那裡」: from the floor between the armchair, the folding chair and the sofa bed
// (wide enough to stand in) no route was found. Every activity starts with this route.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {station,day,storyDay} from './owner_life.js';
import {DAILY} from './life_daily.js';
import {createNav} from './fpv_nav.js';
import {findPath} from './fpv_path.js';
import {withTree,setFestive} from './christmas_tree.js';
import {withRoomPieces} from './rooms_floor.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {placeDining} from './dining_placement.js';
import {windowFan} from './living_finish.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
// The page's own default furniture, in the month with the Christmas tree.
const items=[...M.furniture,windowFan].map(f=>({...f,visible:true}));
placeDining(items);applyKitchenPhoto(items);
setFestive(()=>true);
const nav=createNav(M,()=>withTree(withRoomPieces(items)));
// This fixture stays fixed after placement. Reuse exact point queries across
// searches, and discard cached answers whenever navigation is refreshed.
const free=nav.free,refresh=nav.refresh,freeCache=new Map();
// Keep hot grid entries independent of the many fractional line samples.
// Index only exact integers. Other coordinates are never snapped to the grid.
const grid=new Int8Array(2048*1024);
nav.free=(x,y)=>{
  if(!Number.isFinite(x)||!Number.isFinite(y))return free(x,y);
  if(Number.isInteger(x)&&x>=0&&x<2048&&Number.isInteger(y)&&y>=0&&y<1024){
    const i=y*2048+x;
    if(grid[i]===0)grid[i]=free(x,y)?1:-1;
    return grid[i]===1;
  }
  const key=`${Object.is(x,-0)?'-0':x},${Object.is(y,-0)?'-0':y}`;
  if(freeCache.has(key))return freeCache.get(key);
  const result=free(x,y);
  if(freeCache.size>=100000)freeCache.clear();
  freeCache.set(key,result);
  return result;
};
nav.refresh=()=>{grid.fill(0);freeCache.clear();return refresh();};
const spawn=nav.spawn();
// The last one is open floor from which a shortcut grazed a corner and the whole walk was thrown away.
const POCKETS=[[798,171],[817,152],[817,171],[513,304]];
const ids=[...new Set([...storyDay,...day].map(row=>row[1]).concat(Object.keys(DAILY)))];

test('every activity can be reached from the narrow places',()=>{
  for(const [x,y] of POCKETS){
    assert.ok(nav.free(x,y),`stands at ${x},${y}`);
    for(const id of ['sleep','drink','phone','coffee'])assert.ok(station(id,items,nav,{x,y}),`${id} from ${x},${y}`);
  }
});
test('every activity can be reached from the spot of every other',()=>{
  const spots=ids.map(id=>[id,station(id,items,nav,spawn)]);
  for(const [id,spot] of spots)assert.ok(spot,id);
  for(const [from,spot] of spots)for(const id of ids)assert.ok(station(id,items,nav,spot.end),`${from} → ${id}`);
});
test('from anywhere he can stand there is a way back to the door',()=>{
  // Fill the floor from the door on a 4 cm grid, the finest the search uses: that is where he can get to
  // without threading a slit a couple of centimetres wide (there is one by the west cabinets).
  const G=4,at=(x,y)=>Math.round(x/G)*10000+Math.round(y/G),seen=new Set([at(spawn.x,spawn.y)]);
  const queue=[[Math.round(spawn.x/G),Math.round(spawn.y/G)]];
  while(queue.length){const [a,b]=queue.pop();for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const x=(a+dx)*G,y=(b+dy)*G;if(!seen.has(at(x,y))&&nav.free(x,y)){seen.add(at(x,y));queue.push([a+dx,b+dy]);}}}
  const stuck=[];
  for(let x=0;x<=1100;x+=23)for(let y=0;y<=760;y+=23)
    if(seen.has(at(x,y))&&nav.free(x,y)&&Math.hypot(x-spawn.x,y-spawn.y)>15&&!findPath(nav,{x,y},spawn).length)stuck.push([x,y]);
  assert.deepEqual(stuck,[]);
});

test('a goal halfway between two grid cells ends where it always did',()=>{
  const open={free:()=>true};
  // 188 is 23.5 cells: the point's own cell (192), not the other one, or the kitchen stations shift by 8 cm.
  assert.equal(findPath(open,{x:400,y:600},{x:188,y:600}).at(-1).x,192);
});
