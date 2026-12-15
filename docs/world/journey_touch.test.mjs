import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGestures,touchFollowView} from './journey_touch.js';
test('tap toggles once, drag or cancellation never toggles',()=>{
 const g=createJourneyGestures();
 g.down(1,0,0,0);assert.equal(g.up(1,100),true);
 g.down(2,0,0,200);g.move(2,50,0);assert.equal(g.up(2,300),false);
 assert.ok(g.view(301).yaw>0);assert.equal(g.view(3000).yaw,0);
 g.down(3,0,0,4000);assert.equal(g.up(3,4050,true),false);
});
test('pinch clamps distance and cannot become a tap',()=>{
 const g=createJourneyGestures();
 g.down(1,0,0,0);g.down(2,10,0,0);g.move(2,100,0);
 assert.equal(g.view(0).zoom,.65);assert.equal(g.up(2,20),false);assert.equal(g.up(1,30),false);
 const v=touchFollowView({camera:[10,10,0],target:[0,0,0]},{yaw:Math.PI/2,zoom:2});
 assert.ok(Math.abs(v.camera[0])<1e-6);assert.equal(v.camera[2],20);
});
