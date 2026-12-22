// Regressions found walking the whole 4.21 km route (HOME3D-S56-WALK).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {layered,ROAD_SINK} from './layers/roads.js';
import {buildRoadGeometry} from '../walk3d/road-geometry.js';
import {createTerrainContext} from './layers/terrain.js';

const src=name=>readFileSync(new URL(name,import.meta.url),'utf8');

test('markers and the sky are sized and centred only after the walk has placed the lens',()=>{
  // Home life scenes write the camera before every walk frame: reading it earlier drew rings metres wide.
  const s=src('./journey_player.js'),placed=s.indexOf('camera.position.set(eased.camera[0]-cx');
  assert.ok(placed>0);
  for(const call of ['markerScale(','ringNormal(','lighting?.followCamera']){
    const at=s.indexOf(call,s.indexOf('update(dt'));
    assert.ok(at>placed,call+' runs before the camera is placed');
  }
  assert.match(src('./journey_lighting.js'),/return \{setTime,update,followCamera,/);
});

test('at an unclipped junction the wider road lies above the narrower one',()=>{
  const ys={};
  const sink={tri(a,b,c,col){(ys[col]??=[]).push(a[1],b[1],c[1]);},quad(a,b,c,d,col){(ys[col]??=[]).push(a[1],b[1],c[1],d[1]);}};
  const road=(w,p)=>({w,p,k:'residential'}),batch=layered(sink);
  buildRoadGeometry({roads:[road(10,[[-9,0],[9,0]]),road(6,[[0,-9],[0,9]])]},
    {streets:batch,paths:batch,surfaces:[],ground:()=>0,beam:()=>{}});
  assert.ok(Math.min(...ys[0x63686c])-Math.max(...ys[0x858989])>=.009,'minor road still shares the major road height');
  assert.ok(Math.min(...ys[0x858989])>.05,'the sunk road stays well above the ground');
  assert.equal(ROAD_SINK[0x63686c],undefined);
});

test('the hillside ground gets world-space mottling on the same material, ramp opening kept',()=>{
  class M{constructor(o){Object.assign(this,o);}}
  const THREE={MeshLambertMaterial:M,Vector4:class{constructor(...v){this.v=v;}},DoubleSide:2};
  const data={grid:{h:[0,0,0,0],nx:2,nz:2,x0:0,z0:0,step:10}};
  for(const ramp of [false,true]){
    const transform={altitude:0,worldToPlan:()=>[0,0],...(ramp?{planToWorld:(x,z)=>[x,z]}:{})};
    const {material}=createTerrainContext(THREE,data,transform);
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',
      fragmentShader:'#include <clipping_planes_fragment>\n#include <color_fragment>'};
    material.onBeforeCompile(shader);
    assert.match(shader.vertexShader,/terrainXZ=position\.xz/);
    assert.match(shader.fragmentShader,/diffuseColor\.rgb\*=groundMottle\(terrainXZ\)/);
    assert.equal(/discard/.test(shader.fragmentShader),ramp);
    assert.equal(!!shader.uniforms.rampBounds,ramp);
  }
});
