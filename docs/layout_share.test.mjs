import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeLayout, encodeLayout, MAX_FRAGMENT_LENGTH} from './layout_share.js';

const model = JSON.parse(readFileSync(new URL('./model.json',import.meta.url),'utf8'));
const baseline = model.furniture.map(item => ({...item,visible:true}));
const categories = [...new Set([...baseline.map(item => item.category),'chair','table','desk','sofa','bed','storage','tvstand','fridge','aquarium','plant','toilet','shower','counter'])];

test('82 default furnishings round trip into a short model-relative link', () => {
  const hash = encodeLayout(baseline,baseline,model.version,categories);
  assert.ok(hash.length < 150);
  assert.equal(decodeLayout(hash,baseline,model.version,categories).furniture.length,82);
});

test('one or two small changes stay short and new catalog furniture applies', () => {
  const moved = baseline.map(item => ({...item}));
  moved[0].x += 12;
  moved[1].y -= 8;
  const movedHash = encodeLayout(moved,baseline,model.version,categories);
  assert.ok(movedHash.length < 650);
  assert.deepEqual(decodeLayout(movedHash,baseline,model.version,categories).furniture,moved);
  const added = {...moved[0],id:'new-10001',category:'chair',name:'新椅子',x:300,y:400,w:45,d:50,h:90};
  moved.push(added);
  const hash = encodeLayout(moved,baseline,model.version,categories);
  assert.ok(hash.length < 900);
  assert.deepEqual(decodeLayout(hash,baseline,model.version,categories).furniture,moved);
});

test('deletions and requested ordering survive the diff round trip', () => {
  const revised = baseline.filter((_,index) => index !== 1).map(item => ({...item}));
  revised.reverse();
  assert.deepEqual(decodeLayout(encodeLayout(revised,baseline,model.version,categories),baseline,model.version,categories).furniture,revised);
});

test('rejects stale models, oversized hashes, unknown categories, injectable strings and prototype keys', () => {
  const valid = encodeLayout(baseline,baseline,model.version,categories);
  assert.throws(() => decodeLayout(valid,baseline,'other-version',categories));
  const unknown = baseline.map(item => ({...item})); unknown[0].category = 'unknowncategory';
  assert.throws(() => encodeLayout(unknown,baseline,model.version,categories),/分類未知/);
  assert.throws(() => decodeLayout(`#layout=${'a'.repeat(MAX_FRAGMENT_LENGTH)}`,baseline,model.version,categories),/過長/);
  for (const field of ['name','id','category']) {
    const changed = baseline.map(item => ({...item}));
    changed[0][field] = '<svg onload=alert(1)>';
    assert.throws(() => encodeLayout(changed,baseline,model.version,categories));
  }
  const invalid = JSON.parse(valid === '' ? '{}' : atob(valid.slice(8).replace(/-/g,'+').replace(/_/g,'/')));
  invalid.upserted = [JSON.parse('{"id":"x","category":"chair","name":"x","x":1,"y":1,"w":1,"d":1,"h":1,"__proto__":{"polluted":true}}')];
  const malformed = `#layout=${btoa(JSON.stringify(invalid)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}`;
  assert.throws(() => decodeLayout(malformed,baseline,model.version,categories),/原型/);
});
