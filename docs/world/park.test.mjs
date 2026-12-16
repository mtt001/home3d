import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parkFeatures,parkLayer,bridgeReflectionQuads} from './layers/park.js';
import {World,createTransform,homeFootprint} from './world.js';
import {createTerrainContext} from './layers/terrain.js';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const base=read('../walk3d/stream250/base.json');
const source=read('../walk3d/world.json');
const features=parkFeatures(base);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function segment(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return distance(p,[a[0]+t*dx,a[1]+t*dz]);
}
function inside(p,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}

test('mapped bridge, interpreted lake and mountain details use the stream index',()=>{
  const bridge=features.find(f=>f.kind==='bridge');
  assert.deepEqual(bridge.ends,base.roads.find(r=>r.n==='錦帶橋').p);
  for(const kind of ['pavilion','willow','rail','reflection','gate','sign','stone','boardwalk','rest'])
    assert.ok(features.some(f=>f.kind===kind),kind);
  assert.equal(features.find(f=>f.kind==='sign').label,'山頂 →');
  assert.deepEqual(base.water.find(w=>w.n==='大湖').p,source.water.find(w=>w.n==='大湖').p);
  for(const f of features.filter(f=>f.kind!=='bridge'))assert.equal(f.confidence,'推估');
  const lake=base.water.find(w=>w.n==='大湖');
  for(const f of features.filter(f=>f.kind==='rail')){
    assert.ok(!inside(f.p,lake.p));
    assert.ok(Math.min(...lake.p.map((a,i)=>segment(f.p,a,lake.p[(i+1)%lake.p.length])))<12);
  }
  for(const f of features.filter(f=>f.kind==='boardwalk'))
    for(const p of f.line)assert.ok(base.roads.filter(r=>r.n==='白鷺鷥山親山步道')
      .some(r=>r.p.slice(1).some((b,i)=>segment(p,r.p[i],b)<.02)));
});

test('bridge reflections are upward-facing water-only glints on both sides',()=>{
  const f=features.find(f=>f.kind==='bridgeReflection'),quads=bridgeReflectionQuads(f);
  assert.ok(quads.length>80);
  const [a,b]=f.ends,side=p=>(b[0]-a[0])*(p[2]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  assert.ok(quads.some(q=>side(q.points[0])>0));
  assert.ok(quads.some(q=>side(q.points[0])<0));
  for(const {points} of quads){
    for(const [x,y,z] of points){
      assert.ok(Math.abs(y-15.64)<1e-8);
      assert.ok(inside([x,z],f.polygon));
    }
    for(const [i,j,k] of [[0,1,2],[0,2,3]]){
      const a=points[i],b=points[j],c=points[k];
      assert.ok((b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])>0);
    }
  }
});

test('paving follows the pavilion path and directional sign clears the entrance',()=>{
  const paving=features.find(f=>f.kind==='paving'),road=base.roads.find(r=>r.id===paving.source);
  for(const p of paving.line)
    assert.ok(road.p.slice(1).some((b,i)=>segment(p,road.p[i],b)<.05));
  const sign=features.find(f=>f.kind==='sign'),gate=features.find(f=>f.kind==='gate');
  assert.ok(distance(sign.p,gate.p)>=12&&distance(sign.p,gate.p)<=20);
  assert.ok(distance(sign.p,[-245.6,-171.93])>12);
  assert.equal(sign.confidence,'推估');
  const rails=features.filter(f=>f.kind==='rail');
  assert.ok(rails.some(f=>f.joinStart));
  for(const f of rails){
    const mid=[(f.ends[0][0]+f.ends[1][0])/2,(f.ends[0][1]+f.ends[1][1])/2];
    for(const r of base.roads.filter(r=>r.id!==f.source))
      for(let i=1;i<r.p.length;i++)assert.ok(segment(mid,r.p[i-1],r.p[i])>=r.w/2+.4-1e-6);
  }
});

test('furniture is in mapped green space along each of the three routes',()=>{
  for(let i=0;i<3;i++){
    const benches=features.filter(f=>f.kind==='bench'&&f.route===i);
    assert.ok(benches.length);
    assert.ok(features.some(f=>f.kind==='bin'&&f.route===i));
    for(const f of benches){
      const park=base.green.find(g=>g.id===f.source);
      assert.ok(inside(f.p,park.p));
      const path=base.routes[i].p;
      assert.ok(Math.min(...path.slice(1).map((b,k)=>segment(f.p,path[k],b)))<5);
      for(const r of base.roads)for(let k=1;k<r.p.length;k++)
        assert.ok(segment(f.p,r.p[k-1],r.p[k])>=r.w/2+1-1e-6);
    }
  }
});

test('spatial regions unload at 600 m and on disable',()=>{
  const layer=parkLayer(),context={data:base},tiles=layer.region(context);
  assert.ok(tiles.length>1);
  assert.equal(layer.maxDist,600);
  assert.equal(layer.region(context),tiles);
  let built=0,disposed=0;
  const children=new Set();
  const world=new World({context,root:{add:o=>children.add(o),remove:o=>children.delete(o)}});
  world.addLayer({...layer,build:(_,tile)=>({tile:tile.key,n:++built}),dispose:()=>disposed++});
  const [l,t,r,b]=tiles[0].bounds,x=(l+r)/2,z=(t+b)/2;
  world.setEnabled(true);world.update(x,z);
  assert.ok(children.size>0);
  const n=built;world.update(x,z);assert.equal(built,n);
  world.update(10000,10000);assert.equal(children.size,0);assert.equal(disposed,n);
  world.update(x,z);world.setEnabled(false);assert.equal(children.size,0);assert.equal(disposed,built);
});

test('real Three geometry builds and releases every region',async t=>{
  // Supply a local Three.js module to exercise the same API as the page.
  if(!process.env.HOME3D_THREE_MODULE){t.skip('Set HOME3D_THREE_MODULE to a Three.js module path');return;}
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const transform=createTransform(homeFootprint(base),base.grid,0);
  const context=createTerrainContext(T,base,transform);
  const layer=parkLayer();
  let triangles=0,meshes=0,released=0,materials=0,textures=0;
  const labels=[],previousDocument=globalThis.document;
  globalThis.document={createElement(){
    const ctx={font:'',fillRect(){},measureText(label){
      return {width:label.length*(parseInt(this.font.split(' ')[1])||90)};
    },fillText(...args){labels.push(args);}};
    return {getContext:()=>ctx};
  }};
  try{
    for(const tile of layer.region(context)){
      const group=layer.build(context,tile);
      group.traverse(o=>{
        if(!o.isMesh)return;
        meshes++;
        const p=o.geometry.attributes.position;
        assert.ok(p.count>0);
        for(const v of p.array)assert.ok(Number.isFinite(v));
        triangles+=(o.geometry.index?.count??p.count)/3;
        o.geometry.addEventListener('dispose',()=>released++);
        o.material.addEventListener('dispose',()=>materials++);
        o.material.map?.addEventListener('dispose',()=>textures++);
      });
      layer.dispose(group);
    }
  }finally{
    if(previousDocument===undefined)delete globalThis.document;
    else globalThis.document=previousDocument;
  }
  assert.ok(meshes>0&&triangles>0&&triangles<50000);
  assert.equal(released,meshes);
  assert.equal(materials,meshes);
  assert.equal(textures,labels.length);
  assert.ok(labels.some(([label])=>label==='白鷺鷥山親山步道'));
  assert.ok(labels.some(([label])=>label==='山頂 →'));
  for(const args of labels){
    assert.equal(args.length,3); // No horizontal text compression.
    assert.ok(!args[0].includes('推估'));
  }
});

test('anglers, seated visitors, trail steps and bridge lanterns stay in place',async()=>{
  const {bridgeLanterns,parkExtraObstacles}=await import('./layers/park.js');
  const lake=base.water.find(w=>w.n==='大湖');
  const anglers=features.filter(f=>f.kind==='angler');
  assert.ok(anglers.length>=2&&anglers.length<=3);
  for(const f of anglers){
    assert.ok(!inside(f.p,lake.p));
    for(const r of base.roads)for(let i=1;i<r.p.length;i++)assert.ok(segment(f.p,r.p[i-1],r.p[i])>=r.w/2+.25-1e-6);
  }
  assert.ok(features.some(f=>f.kind==='sitter'));
  const steps=features.find(f=>f.kind==='trailSteps'),trail=base.roads.find(r=>r.id===steps.source);
  assert.equal(trail.n,'白鷺鷥山親山步道');
  for(const p of steps.line)assert.ok(trail.p.slice(1).some((b,i)=>segment(p,trail.p[i],b)<.05));
  const bridge=features.find(f=>f.kind==='bridge'),lanterns=bridgeLanterns(bridge,()=>15);
  assert.equal(lanterns.length,10);
  assert.ok(lanterns.every(l=>l.head[1]>l.ground[1]&&l.head.every(Number.isFinite)));
  const extra=parkExtraObstacles(base,features);
  assert.ok(extra.some(o=>o.kind==='trail_rail')&&extra.some(o=>o.kind==='angler'));
});

test('buildings standing on a hiking trail are dropped, trail-side buildings stay',async()=>{
  const {readFileSync}=await import('node:fs');
  const {trailCorridor,onTrail,visibleBuildings}=await import('./layers/buildings.js');
  const base=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
  const segs=trailCorridor(base.roads);
  assert.ok(segs.length>300);
  const all=[];
  for(const t of base.stream.tiles)all.push(...JSON.parse(readFileSync(new URL('../walk3d/stream250/'+t.file,import.meta.url))).buildings);
  const dropped=all.filter(b=>onTrail(b,segs));
  // Only the stray footprint on the 白鷺鷥山 climb near (-182,-196).
  assert.equal(dropped.length,1);
  const [c]=dropped,cx=c.p.reduce((s,q)=>s+q[0],0)/c.p.length,cz=c.p.reduce((s,q)=>s+q[1],0)/c.p.length;
  assert.ok(Math.hypot(cx+182,cz+196)<3,cx+','+cz);
  assert.equal(visibleBuildings(all,segs).length,all.length-1-all.filter(b=>b.p?.[0]?.[0]===-4.8&&b.p[0][1]===5.8).length);
  // Generic: a synthetic box on a synthetic trail goes, one 3 m beside it stays.
  const trail=trailCorridor([{n:'測試步道',k:'footway',w:2,p:[[0,0],[40,0]]},{k:'footway',w:2,p:[[0,10],[40,10]]}]);
  const box=(x,z,s=1)=>({p:[[x-s,z-s],[x+s,z-s],[x+s,z+s],[x-s,z+s]]});
  assert.equal(onTrail(box(20,0),trail),true);
  assert.equal(onTrail(box(20,1.4,.5),trail),true);
  assert.equal(onTrail(box(20,4),trail),false);
  assert.equal(onTrail(box(20,10),trail),false,'plain footways are not hiking trails');
  assert.equal(onTrail({p:[[10,-5],[12,-5],[12,5],[10,5]]},trail),true,'a trail crossing the footprint');
});
