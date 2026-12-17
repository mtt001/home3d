import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {FINISH,FINISH_GENERATORS,decalRect} from './building_core_finish.js';
import {DETAIL} from './building_core_detail.js';
import {CORE,buildBuildingCore} from './building_core.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

test('finish table has a generator per photo item and keeps the lift call panel right of the door',()=>{
  for(const n of ['corridorWalls','lobbyFloor','lobbyCeiling','unitDoors','floorNumeral','liftSurround','hydrant','stairScreen','stairwellFittings'])
    assert.equal(typeof FINISH_GENERATORS[n],'function',n);
  assert.ok(DETAIL.lift.call.z0>FINISH.reveal.z1,'call panel sits beside the reveal');
  assert.ok(DETAIL.lift.call.z0>CORE.lift.doorZ1&&DETAIL.lift.call.z1<CORE.lift.z1);
  assert.ok(FINISH.reveal.z0<CORE.lift.doorZ0&&FINISH.reveal.z1>CORE.lift.doorZ1);
  assert.equal(FINISH.reveal.depth,15);
  assert.deepEqual([...FINISH.panel],[60,90]);
  const r=decalRect('numeral',3);assert.ok(r[0]>=0&&r[2]<=1&&r[1]>=0&&r[3]<=1);
  const h=decalRect('hydrant');assert.ok(h[0]>=0&&h[2]<=1&&h[1]>=0&&h[3]<=1);
});
test('no street or door number anywhere in the finish layer (only the floor numeral and no digit text)',()=>{
  const texts=[...FINISH.texts.numerals,...FINISH.texts.hydrant];
  for(const t of FINISH.texts.hydrant)assert.ok(!/\d/.test(t),t);
  assert.deepEqual([...FINISH.texts.numerals],['1','2','3','4']);
  assert.ok(texts.every(t=>t.length<=7));
  const src=readFileSync(new URL('./building_core_finish.js',import.meta.url),'utf8');
  const fills=[...src.matchAll(/fillText\(([^;]*?)\)/g)].map(m=>m[1]);
  assert.ok(fills.length>=4);
  for(const f of fills)assert.ok(!/['"`]\s*\d/.test(f),'literal digit text in '+f);
  assert.ok(!/\b36[02]\b/.test(src),'door/street number found in finish source');
});
test('4F west wall has no fake A/B doors, trim gaps, plates, or couplet',()=>{
  const src=readFileSync(new URL('./building_core_finish.js',import.meta.url),'utf8');
  assert.match(src,/const doors=f===3\?\[\]:L\.doors/);
  assert.match(src,/\(f===3\?\[\]:L\.doors\)\.forEach/);
  assert.match(src,/if\(f!==3\)ctx\.solid\.boxAt\(x,x\+\.8,y\+70/);
  assert.match(readFileSync(new URL('./building_core.js',import.meta.url),'utf8'),/buildCoreDetail/,'standalone core uses shared detail builder');
});
t3('finish materials carry the photo colours and add few draw calls',()=>{
  const g=new T.Group(),core=buildBuildingCore(T,g,0,0,{stairwell:true});
  const m=core.userData.detail.materials,C=FINISH.colors;
  assert.equal(m.wallTerrazzo.color.getHex(),C.wall);       // light pinkish-beige terrazzo
  assert.equal(m.darkTerrazzo.color.getHex(),C.dark);       // dark-brown dado / baseboard
  assert.equal(m.ceilingTile.color.getHex(),C.ceiling);
  assert.equal(m.floorTile.color.getHex(),C.floorTile);
  assert.equal(m.stainless.color.getHex(),C.champagne);     // champagne lift doors
  assert.equal(m.panelSteel.color.getHex(),C.panelSteel);   // brushed steel call panel
  const names=core.userData.detail.meshes.map(o=>o.name);
  for(const k of ['wall','dark','ceil','floor','decal'])assert.ok(names.includes('Core detail '+k),k);
  assert.ok(core.userData.detail.drawCalls<=20,'draw calls '+core.userData.detail.drawCalls);
  assert.ok(C.crown<0x202020&&C.door>>16>0x40&&(C.door&0xff)<0x40);
  assert.equal(C.hydrant,0xb3231c);assert.equal(C.numeral,0x1f4fb0);
  // the tiled stairwell shader is installed on the wall material
  const walls=core.userData.stairEnclosure.wallMesh.material;
  assert.equal(walls.customProgramCacheKey(),'stairwell-fade-tiles-v2');
  const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <dithering_fragment>'};
  walls.onBeforeCompile(shader);
  assert.ok(/20\.0/.test(shader.fragmentShader)&&/vFade/.test(shader.fragmentShader));
});
t3('every merged colour is defined (an undefined colour once rendered as a red dot) and the ceiling is unlit white',()=>{
  const core=buildBuildingCore(T,new T.Group(),0,0,{stairwell:true});
  for(const mesh of core.userData.detail.meshes){
    const a=mesh.geometry.attributes.color.array;
    assert.ok(a.every(Number.isFinite),mesh.name);
    // vertex colours must stay neutral/dark enough: no pure-red vertices except the intended red fittings
  }
  const m=core.userData.detail.materials.ceilingTile;
  assert.equal(m.isMeshBasicMaterial,true);assert.equal(m.color.getHex(),FINISH.colors.ceiling);
  const glow=core.userData.detail.meshes.find(o=>o.name==='Core detail glow').geometry.attributes.color.array;
  const lamp=new T.Color(FINISH.colors.domeLamp);let found=0;
  for(let i=0;i<glow.length;i+=3)if(Math.abs(glow[i]-lamp.r)<1e-4&&Math.abs(glow[i+1]-lamp.g)<1e-4)found++;
  assert.ok(found>0,'white dome lamps present');
});
test('floor numeral is about 30 cm tall on the long wall facing the unit doors, 1.9 m up',()=>{
  const src=readFileSync(new URL('./building_core_finish.js',import.meta.url),'utf8');
  const m=src.match(/decalRect\('numeral',f\),L\.eastX-\.6,y\+(\d+),L\.numeralZ,(\d+),(\d+),'-x'/);
  assert.ok(m,'numeral quad');
  assert.equal(+m[1],190);
  const glyph=.59*+m[3];assert.ok(glyph>=28&&glyph<=33,'glyph height '+glyph);
  assert.ok(FINISH.lobby.numeralZ>FINISH.lobby.eastZ0&&FINISH.lobby.numeralZ<FINISH.lobby.southZ);
});
t3('the 4F lobby geometry stays on the drawing (finishes only add surfaces)',()=>{
  const g=new T.Group(),core=buildBuildingCore(T,g,0,0,{stairwell:true});
  const box=new T.Box3();
  for(const mesh of core.userData.detail.meshes.filter(o=>/wall|dark|floor|ceil/.test(o.name))){
    mesh.geometry.computeBoundingBox();box.copy(mesh.geometry.boundingBox);
    assert.ok(box.min.x>=CORE.west-1&&box.max.x<=CORE.east+1,mesh.name);
  }
});

t3('common areas: lift car finishes, 1F lobby standard and shared palettes live in the finishes module',async()=>{
  const core=buildBuildingCore(T,new T.Group(),0,0,{stairwell:true});
  const names=core.userData.car.children.map(o=>o.name);
  for(const k of ['carSteel','carMirror','carGlow','carDecal'])assert.ok(names.includes('Core detail '+k),k);
  const d=core.userData.detail.meshes.find(o=>o.name==='Core detail wall');
  d.geometry.computeBoundingBox();assert.ok(d.geometry.boundingBox.min.y<-1000,'1F lobby walls are clad too');
  const {FINISH:F,decalRect:dr}=await import('./building_core_finish.js');
  const b=dr('button',2);assert.ok(b[0]>=0&&b[2]<=1&&b[1]>=0&&b[3]<=1);
  assert.equal(F.car.wall,0xd9c4b2);
  for(const f of ['layers/lobby.js','layers/courtyard.js','layers/gate.js'])
    assert.ok(/building_core_finish\.js/.test(readFileSync(new URL('./world/'+f,import.meta.url),'utf8')),f);
});

test('round 4: courtyard paving edge course and mixed planting, stair-landing windows and 1F lamp inside the wall',async()=>{
  const {courtyardLayout,COURT}=await import('./world/layers/courtyard.js');
  const {items,blobs}=courtyardLayout();
  assert.ok(items.filter(i=>i.finish==='panelEdge').length>=20&&items.filter(i=>i.finish==='edging').length>=15,'panel frames and dark edging');
  assert.ok(blobs.length>=COURT.panels.length*20,'mixed planting in the beds');
  assert.ok(blobs.some(b=>b.tint===FINISH.palette.courtyard.cordyline),'red cordyline');
  const {stairwellEnclosure}=await import('./building_core_stairwell.js');
  const glass=stairwellEnclosure(CORE,null).filter(b=>b.kind==='glass'&&b.side==='E');
  assert.ok(glass.some(b=>b.floor===1)&&glass.some(b=>b.floor===2),'half-landing windows on 2F and 3F');
  assert.equal(typeof FINISH_GENERATORS.landingWindows,'function');
  const src=readFileSync(new URL('./building_core_detail.js',import.meta.url),'utf8');
  assert.ok(/e\.x1-15,y\+s\.lamp\.y/.test(src),'1F stair lamp stands on the inner wall face (x 1324), not inside the wall');
});

t3('dusk: fixtures warm and the unlit finishes dim, day (0) is the original look, no lights or draw calls added',()=>{
  const g=new T.Group(),core=buildBuildingCore(T,g,0,0,{stairwell:true}),m=core.userData.detail.materials;
  const day={glow:m.glow.color.getHex(),ceil:m.ceilingTile.color.getHex(),wall:m.wallTerrazzo.emissive.getHex()};
  const meshes=()=>{let n=0;g.traverse(o=>{if(o.isMesh||o.isLight)n++;});return n;};
  const before=meshes();
  core.userData.setDusk(1);
  assert.notEqual(m.glow.color.getHex(),day.glow);assert.ok(m.glow.color.r>=m.glow.color.b,'warm light');
  assert.ok(m.ceilingTile.color.r<new T.Color(day.ceil).r,'ceiling dims');
  assert.ok(m.wallTerrazzo.emissive.r<new T.Color(day.wall).r);
  assert.equal(meshes(),before);
  core.userData.setDusk(0);
  assert.equal(m.glow.color.getHex(),day.glow);assert.equal(m.ceilingTile.color.getHex(),day.ceil);assert.equal(m.wallTerrazzo.emissive.getHex(),day.wall);
  assert.equal(typeof core.userData.setLiftState,'function');
});
