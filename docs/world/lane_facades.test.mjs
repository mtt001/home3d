import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {facadeStyle,drawStyle,wallTop,LANE_STYLES,FACADE_STYLES,withInfill} from './layers/neighbour_facades.js';
import {buildingEdges} from './layers/buildings_detail.js';

const here=new URL('../walk3d/',import.meta.url);
const all=new Map();
const world=JSON.parse(fs.readFileSync(new URL('world.json',here)));
world.buildings.forEach(b=>all.set(b.osm_id,b));
for(const f of fs.readdirSync(new URL('stream250/',here)))
  for(const b of JSON.parse(fs.readFileSync(new URL('stream250/'+f,here))).buildings??[])all.set(b.osm_id,b);

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):{
  Vector2:class{constructor(x,y){this.x=x;this.y=y;}},
  ShapeUtils:{triangulateShape:c=>c.slice(2).map((_,i)=>[0,i+1,i+2])}
};
const TILE=['970983775','970983776','970983777','829966484','580186314'];
const MODERN=['829966479','829966478','829966477','829966476'];
const VILLA=['829966480','829966481','829966482','829966483'];

function run(id,b,s){
  const quads=[];
  const batch={quad(...q){quads.push(q);},tri(...q){quads.push(q);}};
  const edges=buildingEdges(b.p),levels=s.levels,floor=20,top=floor+s.h;
  drawStyle(T,batch,batch,b,edges,s,{floor,top,storey:(top-floor)/levels,levels,seed:7,toward:[1,0],ground:()=>floor});
  return quads;
}

test('every listed lane building gets its style, heights and levels',()=>{
  for(const [ids,style,lo,hi] of [[TILE,'tileBlock',12,14],[MODERN,'modernStone',6,7],[VILLA,'villa',4,5]])
    for(const id of ids){
      assert.ok(all.has(id),id);
      const s=facadeStyle(all.get(id));
      assert.equal(s.style,style,id);
      assert.ok(s.levels>=lo&&s.levels<=hi&&s.h>0,id);
      assert.equal(LANE_STYLES[id],FACADE_STYLES[id]);
    }
  assert.equal(facadeStyle(all.get('970983778')).piers,true);
  const nw=withInfill([{osm_id:970983779}]).find(f=>f.id==='infill:nw-brick-block');
  assert.equal(nw.piers,true);assert.equal(nw.levels,8);
});

test('lane styles draw finite geometry that stays near the OSM footprint',()=>{
  for(const id of [...TILE,...MODERN,...VILLA]){
    const b=all.get(id),s=facadeStyle(b),quads=run(id,b,s);
    assert.ok(quads.length>40,id+' has detail');
    const xs=b.p.map(q=>q[0]),zs=b.p.map(q=>q[1]),m=1.8;
    const rad=3;
    for(const q of quads)for(const v of q.filter(Array.isArray)){
      assert.ok(v.every(Number.isFinite),id);
      assert.ok(v[0]>=Math.min(...xs)-m-rad&&v[0]<=Math.max(...xs)+m+rad&&v[2]>=Math.min(...zs)-m-rad&&v[2]<=Math.max(...zs)+m+rad,id);
    }
  }
  assert.equal(wallTop(LANE_STYLES['829966480'],30,3),30);
});

test('brick piers add geometry and no text canvases exist in the lane styles',()=>{
  const b={p:[[0,0],[12,0],[12,9],[0,9]]};
  const plain=run('x',b,{...FACADE_STYLES['970983778'],piers:false});
  const piers=run('x',b,{...FACADE_STYLES['970983778']});
  assert.ok(piers.length>plain.length);
  const src=fs.readFileSync(new URL('./layers/neighbour_facades.js',import.meta.url),'utf8');
  assert.ok(!/fillText|strokeText|CanvasTexture|createElement\('canvas'\)/.test(src));
});

test('a tile block sits entirely within its OSM height-independent footprint walls',()=>{
  const b=all.get('970983776'),s=facadeStyle(b);
  const ys=run('a',b,s).flatMap(q=>q.filter(Array.isArray).map(v=>v[1]));
  assert.ok(Math.max(...ys)<=20+s.h+1&&Math.min(...ys)>=19);
});
