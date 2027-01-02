// At the bin his knee and hands stay outside it, the rack and the glass: every frame, from every start.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('the whole trip, every frame: nothing of him in the bin or the rack',{skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},()=>{
  const out=execFileSync(process.execPath,[fileURLToPath(new URL('../tools/life_trash_probe.mjs',import.meta.url))],{encoding:'utf8',env:{...process.env,TRASH_FULL:'1'}});
  const r=JSON.parse(out.trim().split('\n').at(-1));
  assert.deepEqual([r.binBodyHits,r.binHandShellHits,r.bagBodyHits,r.rackBodyHits,r.rackHandHits],[0,0,0,0,0],JSON.stringify(r));
  assert.ok(r.lidMaxGap<=1.5&&r.lidMinGap>=-.5&&r.closeMaxGap<=1.5,JSON.stringify(r));
});
