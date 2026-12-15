import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {loadStreamWorld} from '../docs/walk3d/world-stream-loader.js';
import {isHomeBuilding,buildingsLayer} from '../docs/world/layers/buildings.js';
import {treesLayer} from '../docs/world/layers/trees.js';
import {waterLevel,waterTerrainGrid,waterLayer} from '../docs/world/layers/water.js';
import {streamedTile,disposeStreamedTile} from '../docs/world/layers/stream.js';

class Group {
  children=[];
  add(o){this.children.push(o);}
  remove(o){this.children=this.children.filter(v=>v!==o);}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const baseUrl=new URL('../docs/walk3d/stream250/base.json',import.meta.url).href;
const fetchFile=async url=>new Response(await readFile(new URL(url)));

test('stream leases share requests and cannot attach after eviction',async()=>{
  let resolve,signal,calls=0,destroyed=0;
  const context={THREE:{Group},loadTile:(key,s)=>{
    assert.equal(key,'0,0');calls++;signal=s;
    return new Promise(r=>{resolve=r;});
  }};
  const tile={key:'0,0'};
  const a=streamedTile(context,tile,()=>({}),()=>destroyed++);
  const b=streamedTile(context,tile,()=>({}),()=>destroyed++);
  await settle();assert.equal(calls,1);
  disposeStreamedTile(a);assert.equal(signal.aborted,false);
  resolve({});await settle();
  assert.equal(a.children.length,0);assert.equal(b.children.length,1);
  disposeStreamedTile(b);disposeStreamedTile(b);
  assert.equal(signal.aborted,true);assert.equal(destroyed,1);
});

test('real stream index and tiles retain building identity and tree types',async()=>{
  const {world,loadTile}=await loadStreamWorld({baseUrl,fetchImpl:fetchFile});
  const tiles=await Promise.all(world.stream.tiles.map(t=>loadTile(t.key)));
  const buildings=tiles.flatMap(t=>t.buildings),trees=tiles.flatMap(t=>t.trees);
  assert.ok(buildings.length>300);assert.equal(trees.length,7000);
  assert.equal(buildings.filter(isHomeBuilding).length,1);
  assert.ok(isHomeBuilding(world.buildings.find(isHomeBuilding)));
  assert.ok(trees.every(p=>[0,1,2].includes(p[2])&&p[3]>0));
  assert.equal(buildingsLayer().region({data:world}).length,world.stream.tiles.length);
  assert.equal(treesLayer().region({data:world}).length,world.stream.tiles.length);
});

test('water levels flatten the DEM without mutating the source',()=>{
  const data=JSON.parse(readFileSync(new URL(baseUrl)));
  const before=data.grid.h.slice(),grid=waterTerrainGrid(data);
  assert.deepEqual(data.grid.h,before);
  assert.notDeepEqual(grid.h,before);
  assert.ok(grid.h.some(y=>Math.abs(y-(15.6-.06))<1e-8));
  assert.equal(waterLevel(data.water.find(w=>w.n==='大湖')),15.6);
  for(const w of data.water)assert.ok(Number.isFinite(waterLevel(w)));
  assert.equal(waterLayer().region({data}).length,data.water.length);
});

test('walking entry parses as an ES module',()=>{
  const source=readFileSync(new URL('../docs/walk3d/walk3d.js',import.meta.url),'utf8');
  const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
});
