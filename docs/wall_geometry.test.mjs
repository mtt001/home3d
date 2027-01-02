import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNav,TRASH_BIN} from './fpv_nav.js';
import {makeDogBrain} from './dog_brain.js';
import {wallOffsets} from './wall_offsets.js';
import {auditWalls} from '../tools/wall_faces.mjs';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
// Captured from bf9c7c86. The first hash includes room polygons and areas,
// openings and every wall's endpoints, thickness and height (the outline).
test('wall rendering preserves the base geometry and both collision grids',()=>{
  const m=model;
  assert.equal(hash([m.rooms,m.walls,m.openings,m.wallHeight]),'9a6113775923a61538285dbb2ce33c60b3fa453be14b8e2c3a7cee888f8ad1d7');
  const grid=()=>{
    const nav=createNav(m,()=>m.furniture),cells=[];
    for(let y=-100;y<=800;y+=4)for(let x=-50;x<=1000;x+=4)cells.push(+nav.free(x,y));
    return cells;
  };
  // The rubbish bin came later: it takes the 142 cells it stands on, and without it the grid is as captured.
  const withBin=grid();
  TRASH_BIN.visible=false;
  const owner=grid(), dogs=makeDogBrain(m,m.furniture).walkGrid();
  delete TRASH_BIN.visible;
  assert.equal(owner.filter((free,i)=>free!==withBin[i]).length,142);
  // 263 cells to a row, 4 cm apart: each of them is within reach of the bin beside the iron rack.
  owner.forEach((free,i)=>free===withBin[i]||assert.ok(Math.hypot(-50+4*(i%263)-280,-100+4*Math.floor(i/263)-544)<40));
  assert.equal(hash(owner),'e21302f1623bf2aa1d6a72cc28a4785329ae54d870729824e21efd4fababed69');
  assert.equal(hash(dogs),'e4f883ea726205c865e74275953b8c659f5c4f572ff58311d08d29eb75aa9c4d');
});
test('in every overlap painted in two colours exactly one face is put in front',()=>{
  const pairs=auditWalls(model);
  assert.equal(pairs.length,33);
  const rank=key=>{const [id,face]=key.split(':');return wallOffsets[id]?.[face]??0;};
  // Tops (face 2) show only from above, in one colour.
  const painted=pairs.filter(p=>!p.a.endsWith(':2')&&!p.colour.startsWith('same')||[p.a,p.b].join()==='wall14:0,wall28:4');
  assert.equal(painted.length,9,JSON.stringify(painted));
  for(const p of painted)assert.equal(rank(p.a)+rank(p.b),1,p.a+' '+p.b);
  // Few pieces only: each split wall costs draw calls, and pictures hang on the others.
  assert.deepEqual(Object.keys(wallOffsets).sort(),['header13','header14','wall20','wall21','wall28']);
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

test('a split wall keeps its faces and is drawn in two parts, the named faces in front',{skip:!process.env.THREE_MODULE},async()=>{
  const T=await import(process.env.THREE_MODULE),{separateWallFaces}=await import('./wall_offsets.js');
  const plain=new T.BoxGeometry(10,20,30),mesh=new T.Mesh(plain,new T.MeshStandardMaterial());
  separateWallFaces(mesh,'wall20');
  assert.equal(mesh.geometry.groups.length,2);assert.equal(mesh.material.length,2);
  const [,front]=mesh.geometry.groups,index=[...mesh.geometry.index.array];
  assert.deepEqual([...index].sort((a,b)=>a-b),[...plain.index.array].sort((a,b)=>a-b));
  const n=mesh.geometry.attributes.normal,seen=new Set(index.slice(front.start,front.start+front.count).map(i=>[n.getX(i),n.getY(i),n.getZ(i)].join()));
  assert.deepEqual([...seen].sort(),['0,0,-1','1,0,0']);
  assert.ok(mesh.material[1].polygonOffset&&!mesh.material[0].polygonOffset);
});

test('an outer wall keeps its look: its own copy has no shader hook, unless the finish puts it back',{skip:!process.env.THREE_MODULE},async()=>{
  const T=await import(process.env.THREE_MODULE),{separateWallFaces,cloneWallMaterial}=await import('./wall_offsets.js');
  const paint=new T.MeshStandardMaterial(),hook=()=>{};paint.onBeforeCompile=hook;
  const mesh=new T.Mesh(new T.BoxGeometry(1,1,1),paint);separateWallFaces(mesh,'wall20');
  assert.ok(mesh.material.every(m=>m.onBeforeCompile===hook));
  for(const m of [cloneWallMaterial(paint),...cloneWallMaterial(mesh.material)])assert.notEqual(m.onBeforeCompile,hook);
  const tiled=cloneWallMaterial(mesh.material,(from,to)=>{assert.equal(from,paint);to.onBeforeCompile=from.onBeforeCompile;});
  assert.ok(tiled.every(m=>m.onBeforeCompile===hook)&&tiled[1].polygonOffset);
});
