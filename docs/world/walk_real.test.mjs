// Regressions found walking the whole 4.21 km route (HOME3D-S56-WALK).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {roadTiles,layered,ROAD_SINK,trailStrip,isDirtTrail,TRAIL_SPREAD,isFlatSteps,FLAT_STEPS_TONE} from './layers/roads.js';
import {clipZebra,trimOverlaps} from './layers/pavement.js';
import {stairsIndex} from './journey_avoid.js';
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
  // The two ribbons sample the slope at different points and differ by up to ~3 cm: a 1.5 cm sink let slivers through.
  assert.ok(ROAD_SINK[0x858989]>=.035,'lighter slivers show through the major road on a slope');
  assert.equal(ROAD_SINK[0x63686c],undefined);
});

test('a bend on a tile border is not left open',()=>{
  // 11 m road turning at z=-500 (a 250 m tile border): the outer side of the bend needs the corner disc.
  const tiles=roadTiles([{w:11,k:'secondary',p:[[0,-512],[0,-500],[1.2,-488]]}]);
  assert.equal(tiles.length,2);
  const tris=[],sink={tri(a,b,c){tris.push([a,b,c]);},quad(a,b,c,d){tris.push([a,b,c],[a,c,d]);}};
  buildRoadGeometry({roads:tiles.flatMap(t=>t.roads)},{streets:sink,paths:sink,surfaces:[],ground:()=>0,beam:()=>{}});
  const side=(p,a,b)=>(b[0]-a[0])*(p[1]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
  const covered=p=>tris.some(([a,b,c])=>{const s=[side(p,a,b),side(p,b,c),side(p,c,a)];
    return s.every(v=>v>=0)||s.every(v=>v<=0);});
  const half=Math.atan2(1.2,12)/2;
  assert.ok(covered([-5*Math.cos(half),-500+5*Math.sin(half)]),'wedge-shaped crack at the tile border');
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

test('a dirt trail is one mitred strip on the mapped line, with a signed edge coordinate',()=>{
  const road={w:2,k:'footway',n:'',p:[[0,0],[10,0],[10,10]]},verts=[];
  assert.ok(isDirtTrail(road));
  assert.ok(!isDirtTrail({...road,k:'steps'})&&!isDirtTrail({...road,br:1})&&!isDirtTrail({...road,w:6}));
  trailStrip(road,()=>0,(p,u)=>verts.push([p,u]));
  assert.equal(verts.length%6,0);
  for(const [[x,y,z],u] of verts){
    assert.ok(Math.abs(u)<=1&&y>0);
    const d=Math.min(Math.hypot(Math.max(-x,0,x-10),z),Math.hypot(x-10,Math.max(-z,0,z-10)));
    assert.ok(d<=road.w/2*TRAIL_SPREAD*1.42,'no wedge sticks out at the bend: '+d);
  }
  // Centre vertices stay on the route's polyline.
  for(const [[x,,z],u] of verts)if(u===0)assert.ok(Math.abs(z)<1e-9||Math.abs(x-10)<1e-9);
});

test('zebra paint is cut at the kerb; other quads and narrow-lane crossings are untouched',()=>{
  const out=[],batch=clipZebra([{w:6,p:[[-20,0],[20,0]]}],[{p:[[0,-8],[0,8]],w:4},{p:[[100,0],[100,4]],w:4}],
    {quad:(a,b,c,d,color)=>out.push({q:[a,b,c,d],color})});
  const q=(x,z0,z1)=>[[x,0,z0],[x+1,0,z0],[x+1,0,z1],[x,0,z1]];
  batch.quad(...q(0,2,5),0xfffdf1);                    // straddles the kerb at z=3
  assert.ok(out.length&&out.every(o=>o.q.every(p=>p[2]<=3.02)));
  assert.ok(Math.max(...out.flatMap(o=>o.q.map(p=>p[2])))>2.98,'paint reaches the kerb');
  out.length=0;batch.quad(...q(0,5,6),0xfffdf1);assert.equal(out.length,0);   // on the grass
  batch.quad(...q(0,5,6),0xaaa294);batch.quad(...q(99.5,1,2),0xfffdf1);assert.equal(out.length,2);
});

test('mapped stairs are found with a margin, so the dogs fall into single file on them',()=>{
  const on=stairsIndex([{k:'steps',w:2,p:[[0,0],[10,0]]},{k:'footway',w:2,p:[[0,20],[10,20]]}]);
  assert.ok(on(5,0)&&on(11.5,0)&&on(5,1.8));
  assert.ok(!on(5,3)&&!on(5,20));
  assert.match(src('./journey_player.js'),/if\(onFlight\)target=1;/);
});

test('signal wait: the aim never leaves the party, even from a lens pulled close to him',async()=>{
  const {keepInFrame,WAIT_AIM}=await import('./journey_view.js');
  const owner=[0,0,0],aimed=[250,180,-500];
  const off=(camera,p)=>{
    const a=Math.atan2(p[2]-camera[2],p[0]-camera[0]),b=Math.atan2(-camera[2],-camera[0]);
    return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  };
  for(const camera of [[-650,300,160],[-200,300,60]]){
    assert.ok(off(camera,keepInFrame(camera,aimed,owner))<=WAIT_AIM.yaw+1e-9);
  }
  const near=[100,90,0];
  assert.equal(keepInFrame([-650,300,160],near,owner),near,'a shot already on him is unchanged');
  assert.match(readFileSync(new URL('./journey_player.js',import.meta.url),'utf8'),/eased\.target=journeyView\.keepInFrame\(eased\.camera,eased\.target,s\.position\)/);
});

test('mapped steps on level ground are one paving tone, sloped flights keep their stripes',()=>{
  const road={k:'steps',w:2,p:[[0,0],[20,0]]};
  assert.equal(isFlatSteps(road,()=>3),true);
  assert.equal(isFlatSteps(road,x=>x*.2),false);
  assert.equal(isFlatSteps({...road,k:'footway'},()=>3),false);
  assert.ok(FLAT_STEPS_TONE>0);
  assert.match(readFileSync(new URL('./layers/roads.js',import.meta.url),'utf8'),/emitBeam\(batch,a,b,w,h,tone\?\?c\)/);
});

test('two crossing lines running past each other are painted once',()=>{
  const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  const a={p:[[0,0],[11,0]],w:2.8},b={p:[[7,.3],[18,.3]],w:2.8},cross={p:[[5,-5],[5,5]],w:2.8};
  const [first,second,third]=trimOverlaps([a,b,cross]);
  assert.equal(first,a);assert.equal(third,cross);
  assert.ok(second.p[0][0]>=10.9&&second.p[1][0]===18);
  const trimmed=trimOverlaps(world.crosswalks);
  assert.ok(trimmed.filter((c,i)=>c&&c!==world.crosswalks[i]).length>=5);
});

const three=process.env.HOME3D_THREE_MODULE;
test('shrubs and shore stones are irregular at no extra triangles',{skip:three?false:'needs HOME3D_THREE_MODULE'},async()=>{
  const T=await import(three);
  const {shrubGeometry,lumpy,paintedGeometry}=await import('./layers/vegetation.js');
  const shrub=shrubGeometry(T);
  assert.ok(shrub.attributes.position.count/3<=40);
  const rock=lumpy(paintedGeometry(T,[[new T.IcosahedronGeometry(1,0),0x8a857a]]),.28,.35);
  const p=rock.attributes.position,radius=i=>Math.hypot(p.getX(i),p.getY(i),p.getZ(i)),all=[...Array(p.count).keys()].map(radius);
  assert.equal(p.count,60);assert.ok(Math.max(...all)-Math.min(...all)>.2);
  const corners=new Set([...Array(p.count).keys()].map(i=>[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(3)).join()));
  assert.equal(corners.size,12,'shared corners move together, so the stone stays closed');
});
