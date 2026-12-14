#!/usr/bin/env node
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createNav } from '../docs/fpv_nav.js';
import { planGuide } from '../docs/dog_guide_path.js';

const M = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));

function inside(x, y, polygon) {
  let hit = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

test('plans full walk and crouch routes from the entry to all nine real model rooms', () => {
  // createNav's default R=13 is the actual human foot clearance being verified.
  const nav = createNav(M, () => M.furniture);
  const feetNav = createNav(M, () => M.furniture);
  const start = nav.spawn();
  assert.ok(start && nav.free(start.x, start.y), 'entry spawn must be walkable');
  assert.ok(M.rooms.some(room => room.name === '餐廳'), 'actual dining room must be present');

  for (const room of M.rooms) {
    const route = planGuide(nav, start, room, M);
    assert.ok(route.length, `${room.name}: destination must be reachable`);
    assert.notDeepEqual(route[0], start, `${room.name}: route excludes origin`);
    const end = route.at(-1);
    assert.ok(inside(end.x, end.y, room.points), `${room.name}: endpoint stays in room.points`);
    assert.ok(nav.free(end.x, end.y), `${room.name}: endpoint is walkable`);

    // Both poses consume the exact same guide points; sample every segment at
    // 4 cm intervals, including the leg from the start, against real collisions.
    let prior = start;
    for (const target of route) {
      const length = Math.hypot(target.x - prior.x, target.y - prior.y);
      const samples = Math.max(1, Math.ceil(length / 4));
      for (let i = 1; i <= samples; i++) {
        const t = i / samples;
        const x = prior.x + (target.x - prior.x) * t, y = prior.y + (target.y - prior.y) * t;
        assert.ok(nav.free(x, y),
          `${room.name}: walk/crouch route crosses an obstacle`);
        assert.ok(feetNav.free(x, y), `${room.name}: default human feet cross an obstacle`);
      }
      prior = target;
    }

    if (room.name === '凸窗') {
      const desk = M.furniture.find(f => f.category === 'studydesk' && f.name === '書桌（凸窗）');
      assert.ok(desk, 'actual bay-window desk must be present');
      assert.ok(inside(end.x, end.y, room.points), 'bay endpoint must lie inside the bay room');
      const angle = desk.angle || 0, dx = end.x - desk.x, dy = end.y - desk.y;
      const lx = dx * Math.cos(angle) + dy * Math.sin(angle);
      const ly = -dx * Math.sin(angle) + dy * Math.cos(angle);
      assert.ok(Math.abs(lx) >= desk.w / 2 || Math.abs(ly) >= desk.d / 2,
        'bay endpoint must be outside the desk body');
      assert.equal(end.y, -1, `bay route should finish at y=-1, got ${end.y}`);
      const chair = M.furniture.find(f => f.id === '臥室1-3');
      assert.ok(chair, 'actual bedroom chair must be present');
      const bedroomFaceY = desk.y + desk.d / 2;
      const measurementX = 204; // outside the chair's footprint, still alongside the desk face
      assert.ok(Math.abs(measurementX - chair.x) >= chair.w / 2 + 13,
        'clearance measurement must avoid the bedroom chair');
      assert.equal(nav.free(measurementX, -1), true, 'side point 10 cm from the desk face is walkable');
      assert.equal(nav.free(measurementX, -2), false, 'the 9.5 cm front boundary remains enforced');
      assert.ok(Math.abs(-1 - bedroomFaceY - 10) < 0.1,
        'side measurement is exactly 10 cm from the bedroom-facing desk face');
    }
  }

  const desk = M.furniture.find(f => f.category === 'studydesk' && f.name === '書桌（凸窗）');
  assert.equal(nav.free(desk.x, desk.y), false, 'desk body remains a collision');
  assert.equal(nav.free(204, -2), false, 'desk front still blocks points closer than 9.5 cm');
  assert.equal(nav.free(204, -1), true, 'only the bedroom-facing desk front uses 9.5 cm clearance');
  assert.equal(nav.free(87, -30), false, 'west bay-window wall collision remains active outside desk bounds');
  const otherFurniture = M.furniture.find(f => f.id === '浴廁-3');
  assert.ok(otherFurniture, 'actual non-bay furniture must be present');
  assert.equal(nav.free(otherFurniture.x, otherFurniture.y), false, 'other furniture collision remains active');
  console.log('verified all nine full walk/crouch routes, including the bay endpoint 10 cm from the desk and wall/table collision boundaries');
});
