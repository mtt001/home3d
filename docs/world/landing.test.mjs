import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CORE} from '../building_core.js';
import {landingLayout,landingLayer} from './layers/landing.js';

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const model=read('../model.json'),units=read('../floor4_units.json');
const {boxes,entrances}=landingLayout(model.buildingCore,units);
const overlap=(a,b)=>a.lo.every((v,i)=>v<b.hi[i]&&a.hi[i]>b.lo[i]);

test('4F entrances follow the unit openings and core door',()=>{
  assert.deepEqual(entrances.map(e=>e.id),['4A','4B','4C']);
  assert.deepEqual(entrances.map(e=>[e.a,e.b]),[
    [[1142,820],[1222,820]],[[945,743],[945,823]],[[952.7,562.6],[952.7,641]]
  ]);
  assert.deepEqual(entrances.map(e=>e.estimated),[true,true,false]);
  assert.equal(boxes.filter(b=>b.finish==='door').length,3);
  assert.equal(boxes.filter(b=>b.finish==='mat').length,3);
  assert.equal(boxes.filter(b=>b.finish==='handle').length,3);
});

test('all boxes have finite positive dimensions and estimated fittings',()=>{
  for(const b of boxes){
    assert.ok(b.lo.every((v,i)=>Number.isFinite(v)&&b.hi[i]>v));
    assert.equal(b.estimated,true);
  }
  assert.equal(boxes.filter(b=>b.finish==='green').length,8);
});

test('landing finishes avoid the lift shaft and stair flights',()=>{
  const shaft={lo:[1157,-1020,212],hi:[1339,280,382]};
  const flights={lo:[960,-1020,-35],hi:[1324,280,197]};
  const tiles=boxes.filter(b=>['tile','tileLight','grout'].includes(b.finish));
  for(const b of tiles){
    assert.ok(!overlap(b,shaft));
    assert.ok(!overlap(b,flights));
    // The separate lobby layer owns the entire first-floor tile surface.
    const lobby={lo:[945,CORE.floorHeights[0]-1,390],hi:[1157,CORE.floorHeights[0]+2,739]};
    assert.ok(!overlap(b,lobby));
  }
  for(const y of CORE.floorHeights.slice(1)){
    assert.ok(tiles.some(b=>b.lo[1]>y&&b.lo[1]<y+1));
  }
});

test('flush fittings meet the ceiling and the core owns call buttons',()=>{
  for(let f=0;f<4;f++){
    const y=CORE.floorHeights[f],ceiling=f<3?CORE.floorHeights[f+1]-14:y+280;
    const fixtures=boxes.filter(b=>b.finish==='metal'&&b.hi[1]===ceiling&&b.lo[1]===ceiling-2);
    assert.equal(fixtures.length,f===0?2:4);
    assert.ok(boxes.some(b=>b.finish==='metal'&&b.lo[0]===1155&&b.hi[0]===1157&&b.lo[1]===y+99));
    for(const a of fixtures){
      assert.ok(boxes.some(b=>b.finish==='lamp'&&b.hi[1]===a.lo[1]&&b.lo[0]>a.lo[0]&&b.hi[0]<a.hi[0]));
    }
  }
  assert.equal(landingLayer({model}).id,'home-landings');
});

test('each stair plaque faces north with readable screen-right lettering and arrow',()=>{
  for(const y of CORE.floorHeights){
    const plaque=boxes.find(b=>b.finish==='metal'&&b.lo[0]===1208&&b.lo[1]===y+100);
    const sign=boxes.find(b=>b.finish==='green'&&b.lo[0]===1280&&b.lo[1]===y+157);
    assert.deepEqual([plaque.lo[2],plaque.hi[2]],[209,212]);
    assert.deepEqual([sign.lo[2],sign.hi[2]],[208,209]);
    const text=boxes.filter(b=>b.finish==='ink'&&b.hi[2]===209&&b.lo[2]===208.5&&b.lo[1]>y&&b.hi[1]<y+146);
    assert.ok(text.length>=5&&text.every(b=>b.lo[0]>=plaque.lo[0]&&b.hi[0]<=plaque.hi[0]));
    const arrow=boxes.filter(b=>b.finish==='ink'&&b.lo[2]===207.5&&b.hi[2]===208&&b.lo[1]>y&&b.hi[1]<y+181);
    assert.ok(arrow.length>=5);
    // North-facing arrow narrows towards decreasing X, screen-right.
    const tip=arrow.reduce((a,b)=>a.lo[0]<b.lo[0]?a:b);
    const shaft=arrow.reduce((a,b)=>a.lo[0]>b.lo[0]?a:b);
    assert.ok(tip.hi[1]-tip.lo[1]<shaft.hi[1]-shaft.lo[1]+4);
  }
});

test('doors and hardware sit on the landing face; C is tower-only',()=>{
  const doors=boxes.filter(b=>b.finish==='door');
  assert.deepEqual(doors.map(b=>b.mode),['all','all','tower']);
  assert.ok(doors[0].hi[2]<812.5);
  assert.ok(doors[1].lo[0]>952.5);
  assert.ok(doors[2].lo[0]>960.2);
  for(const mode of ['all','tower']){
    assert.ok(boxes.some(b=>b.mode===mode&&b.finish==='wood'));
    assert.ok(boxes.some(b=>b.mode===mode&&b.finish==='handle'));
  }
  assert.equal(boxes.filter(b=>b.finish==='wood').length,6);
});

test('4F ceiling uses narrow supports rather than a roof',()=>{
  const supports=boxes.filter(b=>b.finish==='base'&&b.lo[1]===280);
  assert.equal(supports.length,4);
  assert.ok(supports.every(b=>b.hi[2]-b.lo[2]===22));
  assert.ok(supports.every(b=>b.hi[0]-b.lo[0]<=212));
});

test('mode changes hide C without rebuilding or covering the interior door',async()=>{
  class Group{
    constructor(){this.children=[];this.userData={};this.position={set(){}};this.scale={setScalar(){}};}
    add(o){this.children.push(o);}
    traverse(fn){fn(this);for(const o of this.children)o.traverse?o.traverse(fn):fn(o);}
  }
  class Geometry{dispose(){}}
  class Material{dispose(){}}
  class Mesh{
    constructor(g,m,count){this.geometry=g;this.material=m;this.count=count;this.isMesh=true;this.instanceMatrix={};}
    setMatrixAt(){}
  }
  class Dummy{constructor(){this.position={set(){}};this.scale={set(){}};}updateMatrix(){}}
  const T={Group,BoxGeometry:Geometry,MeshLambertMaterial:Material,InstancedMesh:Mesh,Object3D:Dummy};
  const oldFetch=globalThis.fetch;
  let towerMode=false;
  globalThis.fetch=async()=>({ok:true,json:async()=>units});
  try{
    const layer=landingLayer({model,isTowerMode:()=>towerMode});
    const context={THREE:T,transform:{planToWorld:()=>[0,0],altitude:0,gradeCm:0}};
    assert.equal(layer.build(context),null);
    await new Promise(resolve=>setImmediate(resolve));
    const group=layer.build(context),tower=group.children[0];
    assert.equal(tower.visible,false);
    assert.ok(tower.children.length>0);
    towerMode=true;group.userData.setTowerMode(towerMode);
    assert.equal(tower.visible,true);
    group.userData.setTowerMode(false);
    assert.equal(tower.visible,false);
    layer.dispose(group);
  }finally{globalThis.fetch=oldFetch;}
});
