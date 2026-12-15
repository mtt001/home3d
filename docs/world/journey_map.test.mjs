import test from 'node:test';
import assert from 'node:assert/strict';
import {mapProjection,pickMapRoute} from './journey_map.js';
import {createJourney} from './journey.js';
test('map picks the nearest route segment and ignores empty space',()=>{
 const p=[[0,0],[100,0],[100,100]],project=mapProjection(p,440,320);
 const point=pickMapRoute(p,project,project([50,0]));
 assert.ok(Math.abs(point[0]-50)<1e-6);assert.equal(point[1],0);
 assert.equal(pickMapRoute(p,project,[0,319],5),null);
});
test('map seek maps the selected location to journey time',()=>{
 const j=createJourney({route:{p:[[0,0],[100,0],[100,100]],total:200},
   toScene:(x,y,z)=>[x*100,y*100,z*100],toWorld:(x,y,z)=>[x/100,y/100,z/100],ground:()=>0});
 const out=j.segments.find(s=>s.type==='outdoor-route');j.seek(out.start+1);
 const t=j.outdoorTime([100,50]);assert.ok(t>out.start&&t<out.start+out.duration);
 const s=j.seek(t);assert.ok(Math.abs(s.position[2]/100-50)<.001);
});
