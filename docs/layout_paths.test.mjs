import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measure,paths} from './layout_paths.js';
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
test('moving one chair creates a longer and narrower entry route without changing either layout',()=>{
  const moved=M.furniture.map(f=>f.id==='客廳掃描-5'?{...f,x:860,y:405}:f);
  const snapshot=JSON.stringify([M,moved]);
  const a=measure(M,M.furniture,paths[0]),b=measure(M,moved,paths[0]);
  assert.ok(b.length>a.length+10&&b.width<a.width);
  assert.deepEqual(a.line[0],b.line[0]);assert.deepEqual(a.line.at(-1),b.line.at(-1));
  assert.equal(JSON.stringify([M,moved]),snapshot);
});
test('blocked window is not silently redirected, moving the armchair opens the passage',()=>{
  const r=measure(M,M.furniture,paths[1]);
  assert.equal(r.line.length,0);assert.ok(r.reason);
  assert.ok(measure(M,M.furniture.filter(f=>f.id!=='客廳-1'),paths[1]).length>400);
});
test('fetch returns to origin, blocked endpoints report the obstruction',()=>{
  const r=measure(M,M.furniture,paths[2]);
  assert.deepEqual(r.line[0],r.line.at(-1));assert.ok(r.length>320);
  assert.equal(measure(M,M.furniture,['',800,277,679,162]).reason,'終點被擋住');
});
