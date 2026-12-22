import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');

test('the walk reuses the plan the page already fetched',()=>{
  assert.match(read('../index.html'),/const M = [^\n]*model\.json[^\n]*\n[\s\S]{0,60}window\.homeModel = M;/);
  const loader=read('./journey_view.js').match(/async function loadModel\(\)\{[\s\S]*?\n\}/)[0];
  assert.ok(loader.indexOf('globalThis.homeModel')>0&&loader.indexOf('globalThis.homeModel')<loader.indexOf('await (await fetch(url))'));
});
