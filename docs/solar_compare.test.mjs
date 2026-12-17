import test from 'node:test';
import assert from 'node:assert/strict';
import {captureLight} from './solar_compare.js';
import {lighting} from './solar_math.js';
test('a comparison freezes the actual direct and diffuse weather samples',()=>{
 const live={dni:550,dhi:100},t=new Date('2026-06-21T00:00Z');
 const a=captureLight('2026-06-21',480,'sunny',false,live);
 live.dni=0;
 const b=captureLight(a.date,a.minute,'rain',true,live);
 assert.ok(lighting(t,a.reading).direct>lighting(t,b.reading).direct);
 assert.deepEqual(lighting(t,a.reading).vector,lighting(t,b.reading).vector);
 assert.notEqual(a.lamp,b.lamp);
});
test('a clockwise model north requires opposite correction in plan frame',()=>{
 const t=new Date('2026-06-21T02:00Z');
 const a=lighting(t,'sunny'),b=lighting(t,'sunny',.65,-90);
 assert.ok(Math.abs(a.vector[0]+b.vector[2])<1e-10);
});
