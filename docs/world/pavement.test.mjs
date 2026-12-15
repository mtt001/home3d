import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pavementLayer} from './layers/pavement.js';

test('streamed pavement builds real sidewalk geometry',()=>{
  const data=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const layer=pavementLayer(),tiles=layer.region({data});
  assert.ok(tiles.length>1);
  const tile=tiles.find(t=>t.sidewalks.length);
  class Geometry{
    attributes={};
    setAttribute(k,v){this.attributes[k]=v;}
    computeVertexNormals(){}
  }
  const THREE={Color:class{constructor(){this.r=1;this.g=1;this.b=1;}},BufferGeometry:Geometry,
    Float32BufferAttribute:class{constructor(array){this.array=array;}},Mesh:class{constructor(geometry){this.geometry=geometry;}}};
  const mesh=layer.build({THREE,data,ground:()=>0,roadMaterial:{}},tile);
  const positions=mesh.geometry.attributes.position.array;
  assert.ok(positions.length>0&&positions.every(Number.isFinite));
});
