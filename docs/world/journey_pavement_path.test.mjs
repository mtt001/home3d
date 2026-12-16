import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareJourneyRoutes} from './journey_route.js';
import {laneNetwork,walkStripSide,STRIP} from './layers/lanes.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const dist=(p,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
};
const sidewalk=p=>{
  let best=Infinity,on=false;
  for(const sw of world.sidewalks)for(const [i] of sw.spans){
    const d=dist(p,sw.p[i],sw.p[i+1]);best=Math.min(best,d);if(d<=sw.w/2)on=true;
  }
  return {best,on};
};
// Crossings are legitimate off-pavement stretches: only zebra crossings (plus the ramp either side) may leave the pavement.
const ZEBRA_REACH=6;
const nearZebra=p=>world.crosswalks.some(c=>c.p.slice(1).some((b,i)=>dist(p,c.p[i],b)<=ZEBRA_REACH));
const sampleEvery=(points,step,limit)=>{
  const out=[points[0]];let acc=0,next=step;
  for(let k=1;k<points.length&&next<=limit;k++){
    const a=points[k-1],b=points[k],l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    while(next<=acc+l&&next<=limit){const u=(next-acc)/l;out.push([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]);next+=step;}
    acc+=l;
  }
  return out;
};

test('the outdoor path stays on the sidewalk wherever one exists within 6 m (off-pavement only at zebra crossings)',()=>{
  const routes=prepareJourneyRoutes(world);
  for(const [id,route] of routes.entries()){
    const samples=sampleEvery(route.p,1,400).filter(p=>sidewalk(p).best<=6);
    assert.ok(samples.length>50,`route ${id} has pavement within the first 400 m`);
    const bad=samples.filter(p=>!sidewalk(p).on&&!nearZebra(p));
    const onOrCrossing=(samples.length-bad.length)/samples.length;
    assert.ok(onOrCrossing>=.9,`route ${id}: ${(onOrCrossing*100).toFixed(1)}% on pavement or zebra (${bad.length} stray samples)`);
  }
});

// Right after the gate the route runs down 金湖路326巷, a lane with no mapped sidewalk: it must walk on the painted pedestrian strip.
test('the first 120 m after the gate are >= 95% on pavement or the painted pedestrian strip',()=>{
  const net=laneNetwork(world),routes=prepareJourneyRoutes(world);
  const paths=routes.map(r=>r.p),segs=paths.flatMap(p=>p.slice(1).map((b,i)=>[p[i],b]));
  const onStrip=p=>{
    for(const lane of net.lanes)for(let i=0;i<lane.pts.length-1;i++){
      const A=lane.pts[i],B=lane.pts[i+1],dx=B.x-A.x,dz=B.z-A.z,l2=dx*dx+dz*dz||1,t=(p[0]-A.x)*dx/l2+(p[1]-A.z)*dz/l2;
      if(t<0||t>1)continue;
      const lat=(p[0]-A.x-dx*t)*A.nx+(p[1]-A.z-dz*t)*A.nz,side=Math.sign(lat);
      if(Math.abs(lat)>lane.w/2||Math.abs(lat)<lane.w/2-.46-STRIP.width-.3)continue;
      if(walkStripSide(lane,i,segs)===side)return true;
    }
    return false;
  };
  for(const [id,route] of routes.entries()){
    const samples=sampleEvery(route.p,1,120);
    const stray=samples.filter(p=>!sidewalk(p).on&&!onStrip(p));
    const ok=(samples.length-stray.length)/samples.length;
    assert.ok(ok>=.95,`route ${id}: ${(ok*100).toFixed(1)}% (${stray.length} stray, first ${JSON.stringify(stray[0])})`);
  }
});
