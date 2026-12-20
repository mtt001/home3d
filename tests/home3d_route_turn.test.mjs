import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { createNav } from '../docs/fpv_nav.js';
import { findPath } from '../docs/fpv_path.js';
import { findMapPath } from '../docs/fpv_map_path.js';
import { turnTo, steerRoute, consumeRoute } from '../docs/fpv_route.js';

const model = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const gap = (a,b) => Math.abs(Math.atan2(Math.sin(a-b), Math.cos(a-b)));
const heading = (a,b) => Math.atan2(b.x-a.x, a.y-b.y);
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const start = {x:672, y:320}, end = {x:832, y:320};

test('a living room tap from an off-grid foot position starts on the clear chord', () => {
  const from = {x:656, y:404};
  const route = findPath(nav, from, {x:816, y:400});
  assert.ok(route.length > 30);
  for (const p of route) assert.ok(gap(heading(from, p), heading(from, route.at(-1))) < 1e-6);
});

test('a half-turn finishes before the first step, with no artificial pause straight ahead', () => {
  for (const hz of [15, 30, 60, 120]) {
    const dt = 1 / hz;
    const route = findPath(nav, start, end);
    let yaw = -Math.PI/2, n = 0;
    while (++n <= hz * 2) {
      const next = steerRoute(start, route, {yaw, speed:0, dt});
      assert.ok(gap(next.yaw, yaw) <= 4.5 * dt + 1e-8);
      if (next.distance) break;
      yaw = next.yaw;
    }
    assert.ok(n > .5 * hz && n < 1.1 * hz);
    assert.ok(gap(yaw, Math.PI/2) < .17);
    assert.ok(steerRoute(start, route, {yaw:Math.PI/2, speed:0, dt}).distance > 0);
    const wrapped = turnTo(Math.PI-.03, Math.PI-.03, -Math.PI+.03, dt);
    assert.ok(wrapped.yaw > Math.PI-.03 && wrapped.gap < .061);
  }
});

test('changing direction at a tight corner cannot spend a stride past the turn', () => {
  const corner = {x:start.x + 2, y:start.y};
  const route = [start, corner, {x:corner.x,y:corner.y-70}];
  const opts = {yaw:Math.PI/2, speed:150, dt:.1};
  const move = steerRoute(start, route, opts);
  assert.equal(move.distance, 2);
  const at = consumeRoute(start, route, move.distance);
  assert.deepEqual(at, corner);
  assert.equal(steerRoute(at, route, opts).distance, 0);
  const repeat = [corner, corner];
  consumeRoute(at, repeat, steerRoute(at, repeat, opts).distance);
  assert.equal(repeat.length, 0);
});

test('map routes reach distant rooms facing each walkable leg without cutting corners', () => {
  for (const room of model.rooms) {
    const centre = room.points.reduce((s,[x,y]) => ({x:s.x+x/room.points.length,y:s.y+y/room.points.length}),{x:0,y:0});
    let p=start, yaw=1, speed=0;
    const route=findMapPath(nav, p, centre, model);
    assert.ok(route.length, room.name);
    const goal=route.at(-1);
    for (let i=0; i<60*35 && route.length; i++) {
      const step=steerRoute(p, route, {yaw, speed, dt:1/60, maxSpeed:70});
      const q=consumeRoute(p, route, step.distance);
      assert.ok(nav.free(q.x,q.y), room.name);
      assert.ok(step.speed <= 70);
      if (distance(p,q)>.01) assert.ok(gap(heading(p,q),yaw)<.52, room.name);
      p=q; yaw=step.yaw; speed=step.speed;
    }
    assert.equal(route.length, 0, room.name);
    assert.ok(distance(p,goal)<.01);
  }
});

test('measured avatar turns before leaving the spot, even on a 180° reversal', {
  skip: !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE)
}, async () => {
  const { avatar } = await load();
  for (const hz of [30,60]) {
    const dt=1/hz;
    let p=start, yaw=-Math.PI/2, speed=0, walkDistance=0, first=-1;
    const pose=(bodyYaw,walking) => avatar.update({
      x:p.x,z:p.y,yaw:bodyYaw,walking,visible:true,dt,walkDistance
    });
    for(let i=0;i<hz;i++)pose(yaw,false);
    const route=findPath(nav,p,end);
    for(let i=0;i<3*hz && route.length;i++){
      const facing=-avatar.root.rotation.y;
      const step=steerRoute(p,route,{yaw,facing,speed,dt});
      const q=consumeRoute(p,route,step.distance);
      const moved=distance(p,q);
      if(moved>0){
        if(first<0)first=i;
        assert.ok(gap(facing,heading(p,q))<=.17);
      }
      walkDistance+=moved;
      p=q; yaw=step.yaw; speed=step.speed;
      pose(step.bodyYaw,moved>0);
      assert.ok(gap(-avatar.root.rotation.y,facing)<5.1*dt);
    }
    assert.ok(first/hz>.45 && first/hz<1);
    assert.deepEqual(p,end);
    assert.ok(gap(-avatar.root.rotation.y, Math.PI/2)<.005);
  }
});

test('a sub-centimetre clip of the feeding station guard is caught between samples', () => {
  const a={x:549.563664,y:411.130305},b={x:546.56,y:410.88};
  assert.ok(nav.free(a.x,a.y) && nav.free(b.x,b.y));
  assert.equal(nav.clearsFurniture(a,b),false);
  assert.equal(nav.clearsFurniture(b,a),false);
  assert.ok(nav.clearsFurniture({x:a.x,y:410},{x:b.x,y:410}));
  assert.ok(nav.clearsFurniture(start,end));
});
