import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyZoom,clampZoom,ZOOM_LIMITS,ZOOM_DEFAULTS,keepZoomInFlat,FLAT_ZOOM_ROOM} from './journey_zoom.js';
import {createJourneyGestures,installJourneyTouch} from './journey_touch.js';
const mem=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};};
test('zoom distance is clamped per mode',()=>{
 assert.equal(clampZoom('follow',0.2),1.5);assert.equal(clampZoom('follow',999),150);
 assert.ok(ZOOM_LIMITS.follow[1]>=150);
 const z=createJourneyZoom({storage:mem()});
 for(let i=0;i<40;i++)z.by(.5,'follow');assert.equal(z.target('follow'),ZOOM_LIMITS.follow[0]);
 for(let i=0;i<40;i++)z.by(2,'follow');assert.equal(z.target('follow'),ZOOM_LIMITS.follow[1]);
 assert.equal(z.by(2,'first'),null);
});
test('zoom is remembered per mode and applied smoothly',()=>{
 const st=mem(),a=createJourneyZoom({storage:st});
 a.by(2,'follow');
 const b=createJourneyZoom({storage:st});
 assert.ok(Math.abs(b.target('follow')-ZOOM_DEFAULTS.follow*2)<1e-9);
 const view={target:[0,0,0],camera:[100,50,0]};
 const v=b.apply(view,'follow',1/60,true);assert.equal(v.camera[0],200);
 a.by(2,'follow');const mid=a.apply(view,'follow',1/60,true);
 assert.ok(mid.camera[0]>100&&mid.camera[0]<150/3.4*100);
 assert.deepEqual(a.apply(view,'first'),view);
 // indoors the scale is held to the old gesture range
 assert.ok(a.apply(view,'follow',10,false).camera[0]<=200+1e-9);
});
test('legacy far zoom migrates and zoom factors remain multiplicative',()=>{
 const st=mem();st.setItem('home3d.journey.zoom.v1',JSON.stringify({wide:80}));
 const z=createJourneyZoom({storage:st});assert.equal(z.target('follow'),80);
 z.by(1.25);assert.equal(z.target('follow'),100);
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

test('a saved zoom-out never puts the 客廳出發 camera outside the 4F façade (first-walk help sheet)',()=>{
 const z=createJourneyZoom({storage:mem()});z.by(3);z.by(3);
 for(let i=0;i<200;i++)z.apply({target:[0,0,0],camera:[0,0,1]},'follow',1/60,false);
 const base={target:[740,75,350],camera:[784,210,23]};
 const zoomed=z.apply(base,'follow',1/60,false);
 assert.ok(zoomed.camera[2]<0,'the 2x zoom alone stands north of the façade');
 const kept=keepZoomInFlat(zoomed,base);
 assert.ok(kept.camera[2]>=Math.min(FLAT_ZOOM_ROOM.z[0],base.camera[2])-.5&&kept.camera[2]<=base.camera[2]+.5,'stops inside the flat, at most at the unzoomed camera');
 assert.deepEqual(kept.target,base.target);
 // Inside the room the zoom is kept; a stage camera outside the flat (the landing, the lift) is never touched.
 const near={target:[400,75,400],camera:[420,200,200]};
 assert.deepEqual(keepZoomInFlat({target:near.target,camera:[440,325,0+60]},near).camera,[440,325,60]);
 const landing={target:[1000,75,500],camera:[1110,235,700]},far={target:landing.target,camera:[1220,395,900]};
 assert.equal(keepZoomInFlat(far,landing),far);
});

test('the reset button brings a far zoom back to the standard distance, also for the next visit',()=>{
 const st=mem(),z=createJourneyZoom({storage:st});
 for(let i=0;i<9;i++)z.by(1.25);
 assert.ok(z.target('follow')>20);
 z.reset();
 assert.equal(z.target('follow'),ZOOM_DEFAULTS.follow);
 assert.equal(createJourneyZoom({storage:st}).target('follow'),ZOOM_DEFAULTS.follow);
});
