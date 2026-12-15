import test from 'node:test';
import assert from 'node:assert/strict';
import {CORE,coreFlights,CORE_WAYPOINTS,resolveCore} from './building_core.js';
test('core aligns with the surveyed plan',()=>{
  assert.equal(CORE.centerX,1142);
  assert.equal(CORE.width,394);
  assert.equal(CORE.east-CORE.west,CORE.width);
  assert.equal((CORE.east+CORE.west)/2,CORE.centerX);
  assert.equal(CORE.stair.endZ-CORE.north,262);
  assert.deepEqual(CORE.lobby.depthParts.reduce((a,b)=>a+b,0),527);
  assert.equal(CORE.lift.x1-CORE.lift.x0,180);
  assert.equal(CORE.lift.z1-CORE.lift.z0,170);
  assert.equal(CORE.lift.doorZ1-CORE.lift.doorZ0,80);
});
test('flights reach every floor with the specified riser counts',()=>{
  for(let f=0;f<3;f++){
    const flights=coreFlights(f), count=flights.reduce((n,a)=>n+a.risers,0);
    assert.equal(count,[24,16,16][f]);
    assert.ok(Math.abs(flights[1].y+flights[1].risers*flights[1].rise-CORE.floorHeights[f+1])<1e-8);
    for(const a of flights)assert.ok(Math.abs(a.xEnd-a.xStart)===(a.risers-1)*a.tread);
  }
  assert.deepEqual(coreFlights(3),[]);
});
test('named waypoints use the shared elevations',()=>{
  for(const name of ['lift4F','stair4F','lift1F','stair1F','courtyard','guardroom','frontGate'])
    assert.equal(CORE_WAYPOINTS[name].length,3);
  assert.equal(CORE_WAYPOINTS.lift4F[1],CORE.floorHeights[3]);
  assert.equal(CORE_WAYPOINTS.stair1F[1],CORE.floorHeights[0]);
  assert.equal(resolveCore({lift:{speed:180}}).lift.speed,180);
});
