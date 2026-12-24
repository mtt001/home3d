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
  // Each slab quad and kerb stone starts at its own whole number (its tone); within it the joints stay where they were.
  const ids=new Set();
  for(let i=0;i<uv.length;i+=12){
    const got=Array.from(uv.slice(i,i+12)),kind=got[1];
    if(kind===0){assert.deepEqual(got,Array(12).fill(0));continue;}
    const id=got[0];assert.ok(Number.isInteger(id)&&id>=0&&id<61);ids.add(id);
    assert.deepEqual(got.map((v,k)=>k%2?v:v-id),kind===-1.75||kind===-1.25?[0,kind,.5,kind,.5,kind,0,kind,.5,kind,0,kind]:[0,-1,1,-1,1,-2,0,-1,1,-2,0,-2]);
  }
  assert.ok(ids.size>1);
});

test('a straight pavement shares the kerb side pieces and lays one gutter piece per two slab rows',async()=>{
  const {buildPavement}=await import('../walk3d/pedestrian.js');
  const road={id:1,w:8,p:[[0,0],[0,17]]},sidewalk={road_id:1,rise:0,p:[[5,0],[5,17]],spans:[[0,0,1]]};
  const count={};
  buildPavement({roads:[road],sidewalks:[sidewalk],crosswalks:[]},{quad:(a,b,c,d,color)=>count[color]=(count[color]??0)+1,finish:()=>[]},()=>0,()=>[Infinity,0]);
  const rows=Math.ceil(17/.85);
  assert.equal(count[0xf4efe0],rows);
  assert.equal(count[0x8f8a80],Math.ceil(rows/2));
  assert.equal(count[0xaaa294],2*Math.ceil(rows/2));
});
