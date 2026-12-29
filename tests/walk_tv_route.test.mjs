import test from 'node:test';
import assert from 'node:assert/strict';
import {run} from '../tools/walk_start_probe.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
for(const hz of [30,60])test('TV approach keeps moving '+hz,{skip},async()=>{
 const r=(await run(hz)).find(x=>x.name==='tv-from-330-560');
 assert.ok(r.complete);
 // The final heel plants within 10 cm of the seat approach. Do not
 // hide the preceding bend behind a blanket time allowance.
 const start=r.frames.findIndex(f=>f[1]>=70);
 assert.ok(start>=0);
 const interior=r.frames.slice(start).filter(f=>Math.hypot(f[2]-r.goal.x,f[3]-r.goal.y)>10);
 assert.ok(interior.length);
 assert.ok(Math.min(...interior.map(f=>f[1]))>=70,'interior TV slowdown');
 assert.equal(r.collision,0);
 assert.equal(r.soleFlight,0);
 assert.ok(r.maxAnchorSlipPerFrame*hz<.1);
});
