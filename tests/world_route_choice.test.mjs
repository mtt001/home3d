import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createOutdoorRoute,project,home,nearSummit,hikeDistances} from '../docs/walk3d/outdoor.js';
import {mapProjection,routeProfile} from '../docs/walk3d/terrain_minimap.js';
import {validateWalkRoutes} from '../tools/validate_walk_routes.mjs';
import {createWalkSpace,repairWalkPath,placeWalkDog} from '../docs/walk3d/dog_walk.js';

const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)));
const world=read('../docs/walk3d/world.json'),source=read('./fixtures/walk-routes.source.json');
const text=p=>readFileSync(new URL(p,import.meta.url),'utf8');

test('route controls retain source distances and a separate accessible range overlay',()=>{
  const html=text('../docs/walk3d/walk3d.html'),js=text('../docs/walk3d/walk3d.js');
  assert.match(html,/data-r="0"[^>]*>[^<]*<small>4\.1 公里<\/small>/);
  assert.match(html,/data-r="1"[^>]*>[^<]*<small>3\.7 公里<\/small>/);
  assert.equal(hikeDistances[1],3684);
  assert.match(html,/id="seek-track"[\s\S]*id="seek-fill"[\s\S]*id="seek-thumb"/);
  assert.match(html,/type="range" id="seek" aria-label=/);
  assert.match(html,/#seek\{[^}]*opacity:0/);
  assert.match(html,/#seek-control:focus-within/);
  assert.match(js,/setProperty\('--seek-color'/);
  assert.match(js,/setProperty\('--seek-progress'/);
});

test('portable source sync checks every projected vertex and sidewalk stop',()=>{
  assert.equal(validateWalkRoutes(source,world),3);
  assert.equal(source.routes[1].total,3684);
  assert.deepEqual(hikeDistances,source.routes.slice(0,2).map(r=>r.total));
  const changed=structuredClone(source);
  changed.routes[1].coords[10][0]+=.001;
  assert.throws(()=>validateWalkRoutes(changed,world),/centerline 10/);
  const badStop=structuredClone(world);
  badStop.routes[1].wps[1][1]+=1;
  assert.throws(()=>validateWalkRoutes(source,badStop),/waypoint AIT/);
});

test('both core routes use sidewalk geometry, ordered stops and the same home',()=>{
  const start=project(home[1],home[0],world.origin);
  for(const id of [0,1]){
    const route=createOutdoorRoute(world,id);
    for(const p of [route.sample(0),route.sample(route.total)])
      assert.ok(Math.hypot(p[0]-start[0],p[1]-start[1])<1e-6);
    assert.deepEqual(route.stops.map(s=>s.name),[...source.routes[id].wps.map(w=>w[0]),'家']);
    assert.ok(route.stops.every((s,i)=>!i||s.d>route.stops[i-1].d));
    for(let i=1;i<route.points.length-1;i++){
      if(id===0&&route.stops.some(s=>s.name==='白鷺鷥山頂'&&s.d===route.distances[i]))continue;
      assert.deepEqual(route.points[i],world.routes[id].p[i]);
    }
    assert.equal(nearSummit(route.stops,route.stops.find(s=>s.name==='白鷺鷥山頂')?.d??0),id===0);
  }
  assert.throws(()=>createOutdoorRoute(world,2),/未知/);
});

test('shared projection contains both routes and remains identical across selection',()=>{
  const routes=[0,1].map(i=>createOutdoorRoute(world,i));
  const points=routes.flatMap(r=>r.points);
  const a=mapProjection(points,480,336,24),b=mapProjection(points,480,336,24);
  for(const p of points){
    const [x,y]=a(p);
    assert.deepEqual(a(p),b(p));
    assert.ok(x>=24-1e-8&&x<=456+1e-8&&y>=24-1e-8&&y<=312+1e-8);
  }
  assert.ok(routeProfile({p:routes[1].points},world.grid).at(-1).distance>3500);
});

test('AIT route keeps both dogs on clear ground in either direction at stops and intervals',()=>{
  const route=createOutdoorRoute(world,1),space=createWalkSpace(world);
  const repaired=repairWalkPath(route.points,world,space),points=repaired.points;
  const distances=[0];
  for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+
    Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const total=distances.at(-1);
  function sample(d){
    d=Math.max(0,Math.min(total,d));
    let i=1;
    while(i<distances.length-1&&distances[i]<d)i++;
    const t=(d-distances[i-1])/(distances[i]-distances[i-1]||1);
    return {x:points[i-1][0]+t*(points[i][0]-points[i-1][0]),
      z:points[i-1][1]+t*(points[i][1]-points[i-1][1])};
  }
  const checks=[0,total,...route.stops.map(s=>distances[repaired.indices[
    Math.max(0,route.distances.findIndex(d=>d>=s.d))]])];
  for(let d=0;d<total;d+=73)checks.push(d);
  for(const sign of [1,-1])for(const distance of checks){
    const a=placeWalkDog({sample,total,distance,sign,index:0,space});
    const b=placeWalkDog({sample,total,distance,sign,index:1,space,other:a});
    assert.ok(a&&b,'missing dog at '+distance);
    assert.ok(space.safe(a.x,a.z)&&space.safe(b.x,b.z));
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=.48);
  }
});
