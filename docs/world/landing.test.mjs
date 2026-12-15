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
  assert.equal(boxes.filter(b=>b.finish==='green').length,4);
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
