import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
const make=access=>createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
test('lift departure and stairs return, with full outdoor route',()=>{
 const j=make('lift'),types=j.segments.map(s=>s.type),out=types.indexOf('outdoor-route');
 assert.ok(types.indexOf('lift')<out);assert.ok(types.lastIndexOf('stairs')>out);
 assert.deepEqual(j.segments.at(-1).points.at(-1),j.segments[0].points[0]);
 assert.ok(Math.abs(j.seek(j.total).t-1)<1e-9);
});
test('stairs option and playback',()=>{
 const j=make('stairs');assert.equal(j.segments.filter(s=>s.type==='stairs').length,2);
 assert.ok(!j.segments.some(s=>s.type==='lift'));j.play();assert.ok(j.update(.1).time>0);j.pause();
});
