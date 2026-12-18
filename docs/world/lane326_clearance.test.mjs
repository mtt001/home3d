import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as lanes from './layers/lanes.js';
import * as routes from './journey_route.js';

const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
const segs=routes.prepareJourneyRoutes?.(data).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b]));
const halfLength=.90,halfWidth=.32,minGap=.30;

const axes=s=>[[s.tx,s.tz],[-s.tz,s.tx]];
const radius=(s,[x,z])=>halfLength*Math.abs(s.tx*x+s.tz*z)+halfWidth*Math.abs(-s.tz*x+s.tx*z);
const separated=(a,b)=>{
  const delta=[b.x-a.x,b.z-a.z];
  return [...axes(a),...axes(b)].some(axis=>Math.abs(delta[0]*axis[0]+delta[1]*axis[1])>=radius(a,axis)+radius(b,axis)+minGap-1e-9);
};

test('lane 326 scooter centers are unique and oriented footprints have clearance',()=>{
  const net=lanes.laneNetwork?.(data);
  assert.ok(net,'lane network must exist');
  const selected=[];
  for(const id of ['420466834','439390361']){
    const lane=net.lanes.find(l=>l.id===`road:${id}`);
    assert.ok(lane,`mapped lane road:${id} must exist`);
    selected.push(...(lanes.laneScooters?.(net,lane,segs)??[]).filter(s=>s.x>=-180&&s.x<=-15));
  }
  assert.ok(selected.length>0,'expected scooters in the lane 326 x-range');
  const centers=new Set();
  for(const s of selected){
    const center=`${s.x.toFixed(8)},${s.z.toFixed(8)}`;
    assert.ok(!centers.has(center),`duplicate scooter center ${center}`);
    centers.add(center);
    assert.ok(Math.abs(Math.hypot(s.tx,s.tz)-1)<1e-6,'scooter direction must have unit length');
  }
  for(let i=0;i<selected.length;i++)for(let j=i+1;j<selected.length;j++)
    assert.ok(separated(selected[i],selected[j]),`scooter footprints need ${minGap}m separation`);

  const bend=selected.filter(s=>s.x>=-30&&s.x<-18);
  assert.equal(bend.length,12);
  for(let i=0;i<12;i++){
    const center=-30+(i+.5)*.94;
    assert.equal(bend.filter(s=>Math.abs(s.x-center)+halfWidth<=.47).length,1,
      `one scooter within painted bay ${i+1}`);
  }
  assert.ok(selected.every(s=>bend.includes(s)||s.marked),'individual boxes outside the bend');
  assert.ok(new Set(bend.map(s=>s.color)).size>=10);
  const uphill=selected.filter(s=>s.x>=-160&&s.x<=-42&&s.marked);
  assert.ok(uphill.length>=9,`expected at least 9 uphill scooters, found ${uphill.length}`);
});

test('painted body, handlebars, trim and mirrors fit the tested envelope',()=>{
  const vertices=[];
  lanes.emitScooterTrim?.({
    tri:(a,b,c)=>vertices.push(a,b,c),
    quad:(a,b,c,d)=>vertices.push(a,b,c,d)
  },{x:0,y:0,z:0,tx:1,tz:0});
  assert.ok(vertices.some(([,y])=>y>1.2),'include mirrors');
  const {pos}=lanes.scooterParts?.();
  for(let i=0;i<pos.length;i+=3)vertices.push(pos.slice(i,i+3));
  for(const [x,,z] of vertices)assert.ok(Math.abs(x)<=halfLength&&Math.abs(z)<=halfWidth);
});
