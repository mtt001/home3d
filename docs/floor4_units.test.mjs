import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
const data=read('./floor4_units.json'), model=read('./model.json');
test('4F units use centimetres and valid wall openings',()=>{
  assert.equal(data.units,'cm');
  assert.deepEqual(data.units4.map(u=>u.id),['4B','4A']);
  for(const u of data.units4) {
    assert.ok(u.outline.length>=4 && u.rooms.length>0);
    for(const r of u.rooms) assert.ok(r.name && r.area>0 && r.at.length===2 && r.est);
    for(const w of u.walls) {
      assert.ok(w.t>0 && w.h>0 && Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1])>0);
    }
    for(const o of u.openings) {
      const w=u.walls[o.wall], len=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]);
      assert.ok(o.offset>=0 && o.width>0 && o.offset+o.width<=len && o.sill>=0 && o.top>o.sill && o.top<=w.h);
    }
  }
});
test('B adjoins C and A meets the core without entering it',()=>{
  const b=data.units4[0], a=data.units4[1];
  assert.equal(b.outline[0][1],683);
  assert.ok(b.outline.every(([,z])=>z>=683));
  assert.ok(a.outline.some(([x,z])=>x===1142 && z===520));
  assert.ok(a.outline.every(([x,z])=>x>=945 && (z>=820 || x>=1142) && (z>=520 || x>=1339)));
  assert.equal(model.buildingCore.tower.east-model.buildingCore.tower.west,394);
});
test('existing C walls remain unchanged',()=>{
  assert.equal(createHash('sha256').update(JSON.stringify(model.walls)).digest('hex'),'c4a4b2193066a2a4452164ad414e3721d070af7afc0e2da5e202b11259f4e8af');
});
