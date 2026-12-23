import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pavementLayer} from './layers/pavement.js';

test('sidewalk joints follow whole slab faces and skip trim in the same batch',()=>{
  const data=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const layer=pavementLayer(),tile=layer.region({data}).find(t=>t.sidewalks.length);
  class Geometry{
    attributes={};
    setAttribute(k,v){this.attributes[k]=v;}
    computeVertexNormals(){}
  }
  const THREE={Color:class{},BufferGeometry:Geometry,
    Float32BufferAttribute:class{constructor(array){this.array=array;}},Mesh:class{constructor(geometry){this.geometry=geometry;}}};
  const {position,trailUV}=layer.build({THREE,data,ground:()=>0,roadMaterial:{}},tile).geometry.attributes;
  assert.equal(trailUV.array.length*3,position.array.length*2);
  const uv=trailUV.array;
  assert.ok(uv.includes(-2)&&uv.includes(0));
  for(let i=0;i<uv.length;i+=12){
    assert.deepEqual(uv.slice(i,i+12),uv[i+1]===0?Array(12).fill(0):[0,-1,1,-1,1,-2,0,-1,1,-2,0,-2]);
  }
});
