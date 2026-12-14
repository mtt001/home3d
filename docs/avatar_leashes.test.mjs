import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isSafeLeashPath } from './avatar_leashes.js';

const roomA = { name:'客廳', points:[[0,0],[200,0],[200,200],[0,200]] };
const roomB = { name:'臥室', points:[[200,0],[400,0],[400,200],[200,200]] };

test('keeps leash paths inside one room and clear of walls', () => {
  assert.equal(isSafeLeashPath({x:30,y:80},{x:150,y:80},[roomA],[]), true);
  assert.equal(isSafeLeashPath({x:30,y:80},{x:150,y:80},[roomA],[{x0:90,y0:40,x1:90,y1:120}]), false);
  assert.equal(isSafeLeashPath({x:30,y:80},{x:150,y:80},[roomA],[{x0:175,y0:80,x1:190,y1:80}]), true);
  assert.equal(isSafeLeashPath({x:190,y:80},{x:210,y:80},[roomA,roomB],[]), false);
});

test('double leash control starts off and is reachable as a touch button', async () => {
  const events = await readFile(new URL('./fpv_events.js', import.meta.url), 'utf8');
  assert.match(events, /let leashesEnabled = false/);
  assert.match(events, /🐕　開啟雙牽繩/);
  assert.match(events, /leashButton\.addEventListener\('click'/);
  assert.match(events, /onLeashesToggle\?\./);
});
