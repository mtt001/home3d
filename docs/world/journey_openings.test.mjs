import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {laneNetwork,laneObstacles,routeSegments,routeCuts} from './layers/lanes.js';

test('the route crosses a procedural lane wall through an opening',()=>{
  const data=JSON.parse(readFileSync(new URL('../walk3d/stream250/base.json',import.meta.url)));
  const props=laneObstacles(laneNetwork(data),routeSegments({data}));
  // Route 1 at 901 s. The wall continues on the rest of the frontage.
  const walls=props.filter(p=>p.kind==='lane_wall').map(p=>Math.hypot(p.x+395.04,p.z+853.94));
  const nearest=Math.min(...walls);
  assert.ok(nearest>.5&&nearest<6);
});

test('a shallow approach needs shoulder clearance before crossing a rail',()=>{
  const lane={pts:[{x:0,z:0,nx:0,nz:1},{x:2,z:0,nx:0,nz:1}]};
  const approach=[[[0,2.3],[4,2.9]]];
  assert.equal(routeCuts(lane,0,1,3,approach,.46),true);
  assert.equal(routeCuts(lane,0,1,3,[[[0,2],[4,2]]],.46),false);
});
