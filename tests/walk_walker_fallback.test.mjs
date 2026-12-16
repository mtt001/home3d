import test from 'node:test';
import assert from 'node:assert/strict';
import {createWalker} from '../docs/walk3d/walker_fallback.js';
import {seekPosition,seekDistance,seekPercent} from '../docs/walk3d/seek_progress.js';
import {readFileSync} from 'node:fs';

class Vector {
  set(x,y,z){Object.assign(this,{x,y,z});}
}
class Group {
  constructor(){this.children=[];this.position=new Vector();this.scale=new Vector();
    this.rotation={x:0,y:0,z:0};this.userData={};}
  add(child){this.children.push(child);}
}
class Mesh extends Group {
  constructor(geometry,material){super();Object.assign(this,{geometry,material});}
}
class SphereGeometry {constructor(...args){this.args=args;}}
class CylinderGeometry {constructor(...args){this.args=args;}}
class MeshLambertMaterial {constructor({color}){this.color=color;}}
const THREE={Group,Mesh,SphereGeometry,CylinderGeometry,MeshLambertMaterial};

test('fallback matches the shared outfit and keeps hands at leash endpoints',()=>{
  const walker=createWalker(THREE);
  const meshes=walker.children.filter(n=>n instanceof Mesh);
  const allMeshes=[...meshes,...meshes.flatMap(n=>n.children).filter(n=>n instanceof Mesh),
    ...walker.children.filter(n=>n.constructor===Group).flatMap(n=>n.children)];
  const colors=new Set(allMeshes.map(n=>n.material.color));
  for(const color of [0xd9d1bf,0x74797c,0x333638,0xe3b496,0x342921,0x30241e,0xc4bba8])
    assert.ok(colors.has(color));
  assert.ok(!colors.has(0x34648b)&&!colors.has(0xd0954f));
  for(const x of [-.26,.26]){
    assert.ok(meshes.some(n=>n.material.color===0xe3b496&&
      n.position.x===x&&n.position.y===.96&&n.position.z===0));
  }
  const legs=walker.children.filter(n=>n.constructor===Group);
  assert.equal(legs.length,2);
  walker.userData.pose(Math.PI/2);
  assert.ok(Math.abs(legs[0].rotation.x-.39)<1e-9);
  assert.ok(Math.abs(legs[1].rotation.x+.39)<1e-9);
  walker.userData.pose(0);
  assert.ok(legs.every(n=>Math.abs(n.rotation.x)<1e-9));
});

test('2028 of 10000 maps to 20.28% and round-trips through route distance',()=>{
  for(const total of [3684,4100,1234.56]){
    const distance=seekDistance(2028,total);
    assert.equal(seekPosition(distance,total),2028);
    assert.equal(seekPercent(2028),20.28);
  }
  assert.equal(seekPosition(0,3684),0);
  assert.equal(seekPosition(3684,3684),10000);
  const js=readFileSync(new URL('../docs/walk3d/walk3d.js',import.meta.url),'utf8');
  assert.match(js,/seekPosition\(done,rt\.len\)/);
  assert.match(js,/seekDistance\(Number\(e\.target\.value\),routes\[R\]\.len\)/);
  assert.match(js,/setProperty\('--seek-progress',progress\)/);
});
