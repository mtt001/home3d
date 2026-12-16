import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {CORE,coreFlights,stairRoute,buildBuildingCore} from './building_core.js';
import {stairwellEnclosure,STAIRWELL_FOOTPRINT} from './building_core_stairwell.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);
const boxes=stairwellEnclosure(CORE,coreFlights);
const walls=boxes.filter(b=>b.kind==='wall');

test('stairwell enclosure has walls on every floor 1F-4F and a roof cap with parapet above 4F',()=>{
  for(let f=0;f<4;f++){
    const mine=walls.filter(b=>b.floor===f);
    assert.ok(mine.some(b=>b.side==='E'),'east wall '+f);
    assert.ok(mine.some(b=>b.side==='N'),'north wall '+f);
    if(f)for(const side of ['W','S'])assert.ok(mine.some(b=>b.side===side),side+f);
    for(const b of mine.filter(b=>b.side!=='R')){
      assert.ok(b.y0>=CORE.floorHeights[f]-1e-9&&b.y1<=(CORE.floorHeights[f+1]??CORE.floorHeights[3]+300)+1e-9);
    }
  }
  const roof=walls.filter(b=>b.side==='R');
  assert.equal(roof.length,5);                                  // cap + 4 parapet pieces
  assert.ok(roof.every(b=>b.y0>=CORE.floorHeights[3]+300));
  assert.ok(Math.max(...roof.map(b=>b.y1))>CORE.floorHeights[3]+300+14);
});
test('stairwell footprint matches the 梯間 (394 wide, north wall at z=-50) and each floor has a window',()=>{
  for(const b of walls.filter(b=>b.floor>0)){
    assert.ok(b.x0>=CORE.west&&b.x1<=CORE.east&&b.z0>=CORE.north,JSON.stringify(b));
  }
  assert.equal(Math.min(...walls.filter(b=>b.floor>0).map(b=>b.x0)),CORE.west);
  assert.equal(Math.max(...walls.filter(b=>b.floor>0).map(b=>b.x1)),CORE.east);
  const glass=boxes.filter(b=>b.kind==='glass');
  assert.deepEqual([...new Set(glass.map(g=>g.floor))].sort(),[0,1,2,3]);
  for(const g of glass)assert.ok(g.y1-g.y0>=100&&g.y1-g.y0<=160);
  assert.equal(STAIRWELL_FOOTPRINT.x1-STAIRWELL_FOOTPRINT.x0,CORE.width);
});
test('walking routes keep the stair path clear of every enclosure wall, through the fire door',()=>{
  const R=13;
  const HEAD=140; // 1F flight A tops out right under the 2F north wall (z -50..-35): 4 cm of the 155 cm head would touch it
  const hit=(x,y,z)=>walls.some(b=>y+HEAD>b.y0&&y+15<b.y1&&x>b.x0-R&&x<b.x1+R&&z>b.z0-R&&z<b.z1+R);
  for(let f=0;f<3;f++){
    const route=stairRoute(f);
    for(let i=1;i<route.length;i++){
      const [a,b]=[route[i-1],route[i]],n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/4)+1;
      for(let k=0;k<=n;k++){
        const t=k/n,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
        assert.ok(!hit(x,y,z),`floor ${f} segment ${i} blocked at ${x|0},${y|0},${z|0}`);
      }
    }
  }
  // The fire door leaves a 90 cm gap on the south wall (headroom 212 cm) at the 4F landing.
  const door=walls.filter(b=>b.floor===3&&b.side==='S');
  assert.ok(door.some(b=>b.y0>=CORE.floorHeights[3]+212&&b.x0<=960&&b.x1>=1040));
  assert.ok(!door.some(b=>b.y0<CORE.floorHeights[3]+212&&b.x0<1000&&b.x1>1000));
});
t3('enclosure builds as 2 draw calls, turns solid indoors and fades the wall between camera and owner',()=>{
  const scene=new T.Scene(),root=buildBuildingCore(T,scene,0,0,{detail:false});
  const enc=root.userData.stairEnclosure;
  assert.ok(enc);
  assert.equal(enc.group.children.length,2);
  // Camera in the stairwell west of the owner, owner east of the west wall -> the west wall fades, others stay.
  const y=CORE.floorHeights[1];
  const camera=new T.PerspectiveCamera();camera.position.set(900,y+120,100);camera.updateMatrixWorld(true);
  enc.group.updateMatrixWorld(true);
  enc.update(camera,[new T.Vector3(1100,y+105,100)],1000);
  assert.deepEqual(enc.fadedGroups,['1-W']);
  // The next update after the target moves out of the shadow of the wall restores it.
  camera.position.set(1000,y+120,100);camera.updateMatrixWorld(true);
  enc.update(camera,[new T.Vector3(1100,y+105,100)],2000);
  assert.deepEqual(enc.fadedGroups,[]);
  root.userData.setStairTransparent(false);root.userData.setStairTransparent(true);
});

import {buildCorePlan,visibleCoreWalls} from './world_core_nav.js';
import {resolveCore} from './building_core.js';
import {readFileSync} from 'node:fs';
import {coreFlights as coreFlightsZ,CORE as CORE_Z} from './building_core.js';
test('stair shaft: no two opaque boxes overlap (no coplanar faces to z-fight), enclosure walls vs drawn nav walls',()=>{
  const enc=stairwellEnclosure(CORE_Z,coreFlightsZ).filter(b=>b.kind==='wall').map(b=>({n:'enc '+b.group,x0:b.x0,x1:b.x1,y0:b.y0,y1:b.y1,z0:b.z0,z1:b.z1}));
  const plan=buildCorePlan(resolveCore(JSON.parse(readFileSync(new URL('./model.json',import.meta.url))).buildingCore)).walls;
  const nav=visibleCoreWalls(plan,{stairwell:true}).filter(w=>w.kind==='wall'&&w.y0>=CORE_Z.floorHeights[1]-1&&w.x0>=945&&w.x1<=1339&&w.z0<217).map(w=>({n:'nav',...w}));
  const all=[...enc.filter(b=>b.y0>=CORE_Z.floorHeights[1]-1),...nav],d=(a0,a1,b0,b1)=>Math.min(a1,b1)-Math.max(a0,b0),bad=[];
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
    const a=all[i],b=all[j];
    if(d(a.x0,a.x1,b.x0,b.x1)>0&&d(a.y0,a.y1,b.y0,b.y1)>0&&d(a.z0,a.z1,b.z0,b.z1)>0)bad.push(a.n+' '+JSON.stringify([a.x0,a.x1,a.z0,a.z1])+' x '+b.n+' '+JSON.stringify([b.x0,b.x1,b.z0,b.z1]));
  }
  assert.deepEqual(bad,[]);
});
