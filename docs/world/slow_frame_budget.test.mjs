import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src=readFileSync(new URL('./world.js',import.meta.url),'utf8');
const stream=+src.match(/STREAM_BUDGET_MS=(\d+)/)[1],slow=+src.match(/SLOW_FRAME_S=([\d.]+)/)[1];
// Evaluate the shipped budget lines, not a copy of them.
const lines=src.match(/frameBudget=dt>\.04[^\n]*\n[^]*?frameBudget=Math\.min\(frameBudget,4\);/)[0];
const budget=new Function('dt','interactive','defer','STREAM_BUDGET_MS','SLOW_FRAME_S','performance','quietUntil','responsive','world',
  'let frameBudget;'+lines.replace(/const (interactive|defer)=/g,'var $1_=')+'return frameBudget;');
const run=(dt,interactive=true)=>budget(dt,interactive,false,stream,slow,{now:()=>0},0,true,{context:{}});

test('healthy and moderately slow frames keep the 4 ms input-friendly slice',()=>{
  for(const dt of [1/60,1/30,.06])assert.equal(run(dt),4);
});
test('a throttled or very slow page finishes loading with a longer slice',()=>{
  assert.equal(run(.1),40);   // advance() caps dt at .1 s
});
