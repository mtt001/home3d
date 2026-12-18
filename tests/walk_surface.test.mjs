import test from 'node:test';
import assert from 'node:assert/strict';
import * as floor from '../docs/world/walk_surface.js';
import {streetObstacles} from '../docs/world/layers/streetscape.js';

test('walkers use the highest loaded tread, including seams but not beyond rotated corners',()=>{
  const ctx={},a={userData:{}},b={userData:{}};
  const top=h=>[[-1,h,0],[0,h,1],[1,h,0],[0,h,-1]];
  floor.register(ctx,a,[top(1)]);
  floor.register(ctx,b,[top(1.4).reverse()]);
  assert.equal(floor.surface(ctx,-.5,.51,0),1.4);
  assert.equal(floor.surface(ctx,.7,.7,0),0);
  assert.equal(floor.surface(ctx,0,0,2),2);
  assert.equal(floor.surface({},0,0,0),0);
  b.userData.unregisterTreads();
  assert.equal(floor.surface(ctx,0,0,0),1);
  a.userData.unregisterTreads();
  assert.equal(floor.surface(ctx,0,0,0),0);
});
test('trailhead posts block the walking line at the rendered placement',()=>{
  const props=streetObstacles({details:{points:[{class:'highway=trailhead',placement:[3,4],p:[0,0]}]}});
  assert.deepEqual(props,[{x:3,z:4,r:.32,kind:'highway=trailhead'}]);
});
