import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareHomeRoads} from './layers/roads.js';
import {lobbyLayout,lobbyLayer} from './layers/lobby.js';
import {CORE} from '../building_core.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {homeFootprint,createTransform} from './world.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const transform=createTransform(homeFootprint(data),data.grid,CORE.entrance.grade);
const cross=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
function intersectionArea(a,b){
  let p=a;const sign=Math.sign(cross(...b));
  for(let i=0;i<3&&p.length;i++){
    const u=b[i],v=b[(i+1)%3],out=[];
    for(let j=0;j<p.length;j++){
      const s=p[j],t=p[(j+1)%p.length],d=sign*cross(u,v,s),e=sign*cross(u,v,t);
      if(d>=0)out.push(s);
      if((d>=0)!==(e>=0))out.push(s.map((x,k)=>x+(t[k]-x)*d/(d-e)));
    }
    p=out;
  }
  return Math.abs(p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[2]-a[2]*b[0];},0))/2;
}

test('real Jinhu Road and alley surfaces do not overlap at the home junction',()=>{
  const {tiles,far}=prepareHomeRoads(data.roads,(x,z)=>gridHeight(data.grid,x,z),transform.anchor,transform);
  assert.ok(far.some(r=>r.br));
  const cells=new Map();let count=0;
  for(const entries of tiles.values())for(const [tri,color] of entries){
    if(![0x63686c,0x858989,0xc1ab86].includes(color))continue;
    const x=tri.reduce((n,p)=>n+p[0],0)/3,z=tri.reduce((n,p)=>n+p[2],0)/3;
    if(Math.hypot(x-transform.anchor[0],z-transform.anchor[1])>35)continue;
    count++;
    const xs=tri.map(p=>p[0]),zs=tri.map(p=>p[2]),keys=[];
    for(let i=Math.floor(Math.min(...xs)/3);i<=Math.floor(Math.max(...xs)/3);i++)
      for(let j=Math.floor(Math.min(...zs)/3);j<=Math.floor(Math.max(...zs)/3);j++)keys.push(i+','+j);
    const seen=new Set();
    for(const key of keys)for(const other of cells.get(key)??[]){
      if(seen.has(other))continue;seen.add(other);
      assert.ok(intersectionArea(tri,other)<1e-5,'overlapping asphalt');
    }
    for(const key of keys){if(!cells.has(key))cells.set(key,[]);cells.get(key).push(tri);}
  }
  assert.ok(count>500);
});

test('lobby furnishings follow core levels and leave the journey path clear',()=>{
  const {boxes,pots}=lobbyLayout(),floor=CORE.floorHeights[0];
  assert.ok(pots.length>=3);
  for(const b of boxes){
    assert.ok(b.lo.every((v,i)=>v<b.hi[i]));
    // Furniture on the east wall leaves the lift-to-entry route clear.
    if(['wood','fabric','mail','screen'].includes(b.finish)&&b.lo[2]>=390)
      assert.ok(b.lo[0]>=1099||b.lo[0]===1152||b.lo[0]<=966/* mailbox bank on the west wall */);
  }
  assert.ok(boxes.some(b=>b.finish==='mail'&&b.lo[1]>floor));
  assert.ok(!boxes.some(b=>b.lo[0]<225&&b.hi[0]>0&&b.lo[2]<-760&&b.hi[2]>-950));
  const layer=lobbyLayer(),[tile]=layer.region({transform});
  assert.ok(tile.bounds.every(Number.isFinite));
});
