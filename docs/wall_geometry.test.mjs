import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNav} from './fpv_nav.js';
import {makeDogBrain} from './dog_brain.js';
import {wallOffsets} from './wall_offsets.js';
import {auditWalls,wallBoxes} from '../tools/wall_faces.mjs';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Captured from bf9c7c86. The first hash includes room polygons and areas,
// openings and every wall's endpoints, thickness and height (the outline).
test('wall rendering preserves the base geometry and both collision grids',()=>{
  const m=model;
  assert.equal(hash([m.rooms,m.walls,m.openings,m.wallHeight]),'9a6113775923a61538285dbb2ce33c60b3fa453be14b8e2c3a7cee888f8ad1d7');
  const nav=createNav(m,()=>m.furniture),owner=[];
  for(let y=-100;y<=800;y+=4)for(let x=-50;x<=1000;x+=4)owner.push(+nav.free(x,y));
  assert.equal(hash(owner),'e21302f1623bf2aa1d6a72cc28a4785329ae54d870729824e21efd4fababed69');
  assert.equal(hash(makeDogBrain(m,m.furniture).walkGrid()),'e4f883ea726205c865e74275953b8c659f5c4f572ff58311d08d29eb75aa9c4d');
});
test('every audited overlap gets distinct face priorities',()=>{
  const pairs=auditWalls(model);
  assert.equal(pairs.length,33);
  const ids=wallBoxes(model).map(b=>b.id);
  for(const pair of pairs){
    const ranks=[pair.a,pair.b].map(key=>{
      const [id,face]=key.split(':');
      assert.equal(wallOffsets[id][face],ids.indexOf(id)+1);
      return wallOffsets[id][face];
    });
    assert.notEqual(...ranks);
  }
});

test('entry fades preserve individual wall face materials and restore them',async()=>{
  const {createEntryFade}=await import('./entry_fade.js');
  const make=()=>({opacity:1,transparent:false,depthWrite:true,onBeforeCompile:()=>{},clone(){return {...this};}});
  const source=[make(),make()],mesh={material:source,castShadow:true,userData:{}};
  const fade=createEntryFade([mesh]);
  assert.notEqual(mesh.material,source);
  fade(true);
  assert.ok(mesh.material.every(m=>m.opacity===.18&&!m.depthWrite));
  fade(false);
  assert.ok(mesh.material.every(m=>m.opacity===1&&m.depthWrite));
});
