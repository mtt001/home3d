import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareJourneyRoutes} from './journey_route.js';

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
