import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareJourneyRoutes} from './journey_route.js';
import {createSidewalkPaths} from './layers/streetscape.js';
import {createTransform,homeFootprint} from './world.js';
import {createTerrainContext} from './layers/terrain.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const KERB=new Set(['residential','service','secondary','tertiary','unclassified']);
const near=(p,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);
};
function dense(points,step=2){
  const out=[];let walked=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/step));
    for(let k=0;k<n;k++)out.push({p:[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n],d:walked+len*k/n});
    walked+=len;
  }
  return {samples:out,length:walked};
}
const heading=(s,i,k)=>{
  const a=s[Math.max(0,i-k)].p,b=s[Math.min(s.length-1,i+k)].p;return Math.atan2(b[1]-a[1],b[0]-a[0]);
};

test('outdoor routes walk the kerb side of sidewalk-less roads, never the centreline',()=>{
  const routes=prepareJourneyRoutes(data);
  for(const id of [0,1]){
    const {samples,length}=dense(routes[id].p);
    let checked=0;
    samples.forEach((s,i)=>{
      // Ramps at the ends, junction vertices and turns are allowed to cross the road.
      if(s.d<10||s.d>length-10)return;
      const d=Math.abs(Math.atan2(Math.sin(heading(samples,i,4)-heading(samples,i,1)),Math.cos(heading(samples,i,4)-heading(samples,i,1))));
      if(d>.17)return;
      let h=heading(samples,i,2);
      for(const road of data.roads){
        if(road.br||!KERB.has(road.k)||road.w<3||road.p.some(v=>Math.hypot(v[0]-s.p[0],v[1]-s.p[1])<10))continue;
        for(let j=1;j<road.p.length;j++){
          const a=road.p[j-1],b=road.p[j],dist=near(s.p,a,b);
          if(dist>=road.w/2-1.2)continue;
          const cos=Math.abs(Math.cos(h)*(b[0]-a[0])+Math.sin(h)*(b[1]-a[1]))/(Math.hypot(b[0]-a[0],b[1]-a[1])||1);
          if(cos<.9)continue;
          const onSidewalk=data.sidewalks.some(w=>w.road_id===road.id&&w.p.some((q,m)=>m&&near(s.p,w.p[m-1],q)<w.w/2));
          assert.ok(onSidewalk,`route ${id} at ${s.d.toFixed(0)} m hugs ${road.n||road.id} centreline (${dist.toFixed(2)} m)`);
        }
      }
      checked++;
    });
    assert.ok(checked>100);
  }
});

test('the lane from home keeps ~0.8 m from the kerb on route 1',()=>{
  const {samples,length}=dense(prepareJourneyRoutes(data)[0].p,1);
  const lane=data.roads.filter(r=>r.n==='金湖路326巷');
  const mid=samples.filter(s=>s.d>10&&s.d<190);
  assert.ok(mid.length>150);
  for(const s of mid){
    const d=Math.min(...lane.flatMap(r=>r.p.slice(1).map((b,i)=>near(s.p,r.p[i],b))));
    // west of the parked cars he steps up on to the concrete apron, 3.2 to 5.2 m from the line (journey_pavement.js)
    assert.ok(d>=1.8&&d<=(s.p[0]<-165.5?4:2.6),`lane offset ${d.toFixed(2)} at ${s.d.toFixed(0)} m`);
  }
  assert.ok(length>3000);
});

test('journey sidewalkPath API serves the edge-walked path',()=>{
  const transform=createTransform(homeFootprint(data),data.grid,0);
  const terrain=createTerrainContext({MeshLambertMaterial:class{},DoubleSide:2},data,transform);
  const path=createSidewalkPaths(data,terrain.ground)(0);
  const lane=data.roads.filter(r=>r.n==='金湖路326巷');
  const p=path[Math.floor(path.length/ 2)];
  assert.ok(path.length>2&&p.every(Number.isFinite));
  const first=path.find(([x,,z])=>Math.hypot(x+60,z+22)<15);
  const d=Math.min(...lane.flatMap(r=>r.p.slice(1).map((b,i)=>near([first[0],first[2]],r.p[i],b))));
  assert.ok(d>1.5,'sidewalkPath is on the lane edge, not its centreline');
});
