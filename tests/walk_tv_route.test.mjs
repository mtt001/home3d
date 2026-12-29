import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../tools/walk_start_probe.mjs';
for(const hz of [30,60])test('TV approach keeps moving '+hz,async()=>{
 const r=(await run(hz)).find(x=>x.name==='tv-from-330-560');
 assert.ok(r.complete);
 const interior=r.frames.slice(hz,Math.max(hz,r.frames.length-Math.ceil(.6*hz)));
 assert.ok(interior.length);
 assert.ok(Math.min(...interior.map(f=>f[1]))>=70,'interior TV slowdown');
 assert.equal(r.collision,0);
 assert.equal(r.soleFlight,0);
 assert.ok(r.maxAnchorSlipPerFrame*hz<.1);
});
