import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyZoom,clampZoom,ZOOM_LIMITS,ZOOM_DEFAULTS} from './journey_zoom.js';
import {createJourneyGestures,installJourneyTouch} from './journey_touch.js';
const mem=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test('zoom distance is clamped per mode',()=>{
 assert.equal(clampZoom('follow',0.2),1.5);assert.equal(clampZoom('follow',99),12);
 assert.equal(clampZoom('wide',1),15);assert.equal(clampZoom('wide',900),250);
 assert.equal(clampZoom('wide',Number.NaN),ZOOM_DEFAULTS.wide);
 const z=createJourneyZoom({storage:mem()});
 for(let i=0;i<40;i++)z.by(.5,'follow');assert.equal(z.target('follow'),ZOOM_LIMITS.follow[0]);
 for(let i=0;i<40;i++)z.by(2,'wide');assert.equal(z.target('wide'),ZOOM_LIMITS.wide[1]);
 assert.equal(z.by(2,'first'),null);
});
test('zoom is remembered per mode and applied smoothly',()=>{
 const st=mem(),a=createJourneyZoom({storage:st});
 a.by(2,'follow');a.by(.5,'wide');
 const b=createJourneyZoom({storage:st});
 assert.ok(Math.abs(b.target('follow')-ZOOM_DEFAULTS.follow*2)<1e-9);
 assert.ok(Math.abs(b.target('wide')-ZOOM_DEFAULTS.wide/2)<1e-9);
 const view={target:[0,0,0],camera:[100,50,0]};
 const v=b.apply(view,'follow',1/60,true);assert.ok(Math.abs(v.camera[0]-200)<1e-6);
 a.by(2,'follow');const mid=a.apply(view,'follow',1/60,true);
 assert.ok(mid.camera[0]>100&&mid.camera[0]<12/3.4*100);
 assert.deepEqual(a.apply(view,'first'),view);
 // indoors the scale is held to the old gesture range
 assert.ok(a.apply(view,'follow',10,false).camera[0]<=200+1e-9);
});
test('pinch reports a factor and the shared zoom owns the distance',()=>{
 const seen=[],g=createJourneyGestures(f=>seen.push(f));
 g.down(1,0,0,0);g.down(2,10,0,0);g.move(2,100,0);
 assert.ok(seen.length===1&&seen[0]<1);
});
test('wheel zooms the active canvas and is ignored when inactive',()=>{
 const l={},canvas={addEventListener:(t,f)=>{l[t]=f;},removeEventListener(){}};
 let active=false;const z=createJourneyZoom({storage:mem()});
 z.installWheel(canvas,()=>active);
 const ev={deltaY:100,preventDefault(){},stopImmediatePropagation(){}};
 l.wheel(ev);assert.equal(z.target('follow'),ZOOM_DEFAULTS.follow);
 active=true;l.wheel(ev);assert.ok(z.target('follow')>ZOOM_DEFAULTS.follow);
});
