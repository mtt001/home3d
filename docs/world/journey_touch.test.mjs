import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyGestures,touchFollowView} from './journey_touch.js';
test('tap toggles once, drag or cancellation never toggles',()=>{
 const g=createJourneyGestures();
 g.down(1,0,0,0);assert.equal(g.up(1,100),true);
 g.down(2,0,0,200);g.move(2,50,0);assert.equal(g.up(2,300),false);
 assert.ok(g.view(301).yaw>0);assert.ok(g.view(30000).yaw>0,'the orbit stays until reset');g.resetOrbit();assert.equal(g.view(3000).yaw,0);
 g.down(3,0,0,4000);assert.equal(g.up(3,4050,true),false);
});
test('pinch clamps distance and cannot become a tap',()=>{
 const g=createJourneyGestures();
 g.down(1,0,0,0);g.down(2,10,0,0);g.move(2,100,0);
 assert.equal(g.view(0).zoom,.65);assert.equal(g.up(2,20),false);assert.equal(g.up(1,30),false);
 const v=touchFollowView({camera:[10,10,0],target:[0,0,0]},{yaw:Math.PI/2,zoom:2});
 assert.ok(Math.abs(v.camera[0])<1e-6);assert.equal(v.camera[2],20);
});

test('one-finger drag orbits: yaw free, elevation clamped to 10..80 degrees, offset kept, reset restores',()=>{
 const g=createJourneyGestures();
 g.down(1,0,0,0);g.move(1,200,300);g.up(1,100);
 const v=g.view(0);assert.ok(v.yaw>.5&&v.pitch>.5);
 const base={camera:[300,200,0],target:[0,0,0]};
 const e=a=>{const o=touchFollowView(base,{yaw:0,zoom:1,pitch:a}).camera;return Math.atan2(o[1],Math.hypot(o[0],o[2]))*180/Math.PI;};
 assert.ok(Math.abs(e(0)-Math.atan2(200,300)*180/Math.PI)<1e-6);   // no pitch: the automatic camera, untouched
 assert.equal(Math.round(e(5)),80);assert.equal(Math.round(e(-5)),10);   // clamped
 const w=touchFollowView(base,{yaw:2,zoom:1,pitch:.2}).camera;assert.ok(Math.abs(Math.hypot(...w)-Math.hypot(300,200))<1e-6,'distance kept');
 // later frames (the owner turns): the same offset is applied to the new automatic camera
 const turned=touchFollowView({camera:[0,200,300],target:[0,0,0]},{yaw:v.yaw,zoom:1,pitch:0});
 assert.ok(Math.hypot(turned.camera[0],turned.camera[2])>299);
 g.resetOrbit();assert.deepEqual([g.view(0).yaw,g.view(0).pitch],[0,0]);
});
test('a mouse drag orbits and the touch handler ignores other buttons',async()=>{
 const {installJourneyTouch}=await import('./journey_touch.js');
 const handlers={};
 const canvas={style:{},setPointerCapture(){},addEventListener(t,f){handlers[t]=f;}};
 let toggled=0;const t=installJourneyTouch(canvas,()=>true,()=>toggled++);
 const ev=(type,x,y,extra={})=>({type,pointerType:'mouse',pointerId:1,button:0,clientX:x,clientY:y,preventDefault(){},stopImmediatePropagation(){},...extra});
 handlers.pointerdown(ev('pointerdown',0,0));handlers.pointermove(ev('pointermove',120,40));handlers.pointerup(ev('pointerup',120,40));
 assert.ok(t.orbited);assert.equal(toggled,0);
 // a mouse click without a drag does nothing (it never paused); a touch tap still pauses
 t.resetOrbit();handlers.pointerdown(ev('pointerdown',5,5));handlers.pointerup(ev('pointerup',5,5));assert.equal(toggled,0);
 const tev=(type)=>ev(type,5,5,{pointerType:'touch',pointerId:2});
 handlers.pointerdown(tev('pointerdown'));handlers.pointerup(tev('pointerup'));assert.equal(toggled,1);
 // the right button is not ours
 handlers.pointerdown(ev('pointerdown',0,0,{button:2}));handlers.pointermove(ev('pointermove',50,50));assert.equal(t.orbited,false);
});
