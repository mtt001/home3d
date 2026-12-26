import test from 'node:test';
import assert from 'node:assert/strict';
import {createOrbit,followPose,createSightline} from './fpv_orbit.js';

class Canvas {
  listeners = {};
  captures = [];
  addEventListener(type, fn) { this.listeners[type] = fn; }
  setPointerCapture(id) { this.captures.push(id); }
  fire(type, event) { this.listeners[type]({type,...event}); }
}
const pointer = (pointerId, x, y, extra = {}) => ({pointerId, clientX:x, clientY:y, button:0, ...extra});

test('drag captures pointer and adjusts bounded yaw and pitch', () => {
  const canvas = new Canvas(); const orbit = createOrbit({canvas});
  canvas.fire('pointerdown', pointer(1, 10, 20)); canvas.fire('pointermove', pointer(1, 30, 40));
  assert.deepEqual(canvas.captures, [1]); assert.equal(orbit.state.yaw, 0.2); assert.equal(orbit.state.pitch, 0.2);
  canvas.fire('pointermove', pointer(1, 10000, 10000));
  assert.ok(Math.abs(orbit.state.yaw) <= Math.PI * 2); assert.ok(Math.abs(orbit.state.pitch) < Math.PI / 2);
});
test('pinch and wheel zoom clamp, reset restores defaults, disabled input is ignored', () => {
  const canvas = new Canvas(); let enabled = true; const orbit = createOrbit({canvas, enabled:() => enabled});
  canvas.fire('pointerdown', pointer(1, 0, 0)); canvas.fire('pointerdown', pointer(2, 10, 0));
  canvas.fire('pointermove', pointer(2, 20, 0)); assert.equal(orbit.state.scale, 2);
  canvas.fire('wheel', {deltaY:-100000, preventDefault(){}}); assert.equal(orbit.state.scale, 2.4);
  orbit.zoom(0.001); assert.equal(orbit.state.scale, 0.5);
  orbit.reset(); assert.deepEqual(orbit.state, {yaw:0,pitch:0,scale:1,panX:0,panY:0,kept:1});
  enabled = false; canvas.fire('pointerdown', pointer(3, 0, 0)); canvas.fire('pointermove', pointer(3, 100, 100));
  assert.deepEqual(orbit.state, {yaw:0,pitch:0,scale:1,panX:0,panY:0,kept:1}); assert.equal(canvas.captures.length, 2);
});

import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

test('TV and furniture seats keep the camera inside the living room during orbit and zoom',()=>{
  const {walls} = JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const canvas = new Canvas();
  let taps = 0;
  const orbit = createOrbit({canvas,onTap:()=>taps++});
  const point = {x:851.2,y:249.8};
  const view = safePoint => followPose({point,yaw:-Math.PI/2,seated:true,safePoint,orbit:orbit.state,walls});
  const start = view();
  canvas.fire('pointerdown',pointer(1,100,100));
  canvas.fire('pointerdown',pointer(2,300,100));
  canvas.fire('pointermove',pointer(2,230,100));
  assert.ok(view().y>start.y);
  canvas.fire('pointerup',pointer(1,100,100));
  canvas.fire('pointerup',pointer(2,230,100));
  canvas.fire('pointerdown',pointer(3,800,200));
  for(let i=1;i<=64;i++){
    canvas.fire('pointermove',pointer(3,800-i*10,200));
    for(const p of [view(),view({x:904,y:249.8})]) assert.ok(point.x+p.dx<945.2);
    if(i===13)assert.ok(Math.abs(view().dz)<5);
  }
  canvas.fire('pointerup',pointer(3,160,200));
  assert.equal(taps,0);
  orbit.reset();
  assert.deepEqual(view(),start);
  canvas.fire('wheel',{deltaY:-120});
  assert.ok(view().y<start.y);
});

const three = process.env.HOME3D_THREE_MODULE;
test('seated head sightline fades walls and furniture locally and restores materials', {skip:!three}, async()=>{
  const T=await import(pathToFileURL(three).href);
  const camera=new T.PerspectiveCamera();
  camera.position.set(0,140,160);
  const shared=new T.MeshBasicMaterial();
  const box=(x,z)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(120,220,12),shared);
    mesh.position.set(x,110,z);
    mesh.updateMatrixWorld();
    return mesh;
  };
  const wall=box(0,70),cabinet=box(0,35),other=box(200,70);
  const sight=createSightline(T,camera);
  const update=()=>sight.update([wall,cabinet,other],new T.Vector3(),{seated:true});
  update();
  for(const obj of [wall,cabinet]){
    assert.ok(obj.material.transparent && obj.material.opacity<=.18);
    assert.equal(obj.material.depthWrite,false);
  }
  assert.equal(other.material,shared);
  assert.equal(shared.opacity,1);
  camera.position.set(160,140,0);
  update();
  assert.equal(wall.material,shared);
  camera.position.set(0,140,160);
  update();
  sight.restore();
  assert.equal(cabinet.material,shared);
  assert.equal(wall.material,shared);
});

test('two-finger pan moves within limits and reset clears it (owner 12/21)', () => {
  const canvas = {addEventListener(){}, setPointerCapture(){}};
  const orbit = createOrbit({canvas});
  orbit.pan(-100, 50);
  assert.equal(orbit.state.panX, 90); assert.equal(orbit.state.panY, 45);
  orbit.pan(-10000, 10000);
  assert.equal(orbit.state.panX, 300); assert.equal(orbit.state.panY, 220);
  orbit.reset(); assert.equal(orbit.state.panX, 0); assert.equal(orbit.state.panY, 0);
});
test('two fingers on the canvas pan by their midpoint while the HUD sleeps (owner 12/21)', () => {
  const canvas = new Canvas(); const orbit = createOrbit({canvas});
  canvas.fire('pointerdown', pointer(1, 100, 100, {isPrimary:true}));
  canvas.fire('pointerdown', pointer(2, 200, 100));
  canvas.fire('pointermove', pointer(1, 60, 140)); canvas.fire('pointermove', pointer(2, 160, 140));
  assert.equal(orbit.state.yaw, 0); assert.equal(orbit.state.pitch, 0);
  // the second move pans at the zoom the first move left, so allow that difference
  assert.ok(orbit.state.panX > 25 && orbit.state.panX < 40, String(orbit.state.panX));
  assert.ok(orbit.state.panY > 25 && orbit.state.panY < 40, String(orbit.state.panY));
  assert.ok(Math.abs(orbit.state.scale - 1) < 1e-9);
});
test('right-drag and shift-drag pan the follow view without orbiting or tapping (owner 12/21)', () => {
  const canvas = new Canvas(); const taps = []; const orbit = createOrbit({canvas, onTap:(x,y)=>taps.push([x,y])});
  canvas.fire('pointerdown', pointer(1, 100, 100, {button:2, isPrimary:true, pointerType:'mouse'}));
  canvas.fire('pointermove', pointer(1, 80, 120)); canvas.fire('pointerup', pointer(1, 80, 120));
  assert.equal(orbit.state.yaw, 0); assert.equal(orbit.state.pitch, 0);
  assert.ok(orbit.state.panX > 0 && orbit.state.panY > 0);
  orbit.reset();
  canvas.fire('pointerdown', pointer(2, 100, 100, {shiftKey:true, isPrimary:true, pointerType:'mouse'}));
  canvas.fire('pointermove', pointer(2, 130, 100));
  assert.equal(orbit.state.yaw, 0); assert.ok(orbit.state.panX < 0);
  canvas.fire('pointerdown', pointer(3, 10, 10, {button:2, isPrimary:true}));
  canvas.fire('pointerup', pointer(3, 10, 10, {button:2}));
  assert.deepEqual(taps, []);
});

test('a fixed shot is turned from where it stands, the same way round as the follow camera',async()=>{
  const {orbitShot,followPose}=await import('./fpv_orbit.js');
  const shot={eye:{x:165,y:128,z:0},aim:{x:0,y:62,z:0}},still=orbitShot(shot,{});
  for(const k of ['x','y','z'])assert.ok(Math.abs(still.eye[k]-shot.eye[k])<1e-6,k);
  const small=orbitShot(shot,{yaw:.05}).eye;
  assert.ok(Math.hypot(small.x-shot.eye.x,small.z-shot.eye.z)<10,'no jump');
  const near=orbitShot(shot,{scale:2}).eye;
  assert.ok(Math.abs(Math.hypot(near.x,near.y-62,near.z)*2-Math.hypot(165,66))<1e-6);
  const follow=yaw=>{const v=followPose({point:{x:0,y:0},yaw:0,seated:false,orbit:{yaw,pitch:0,scale:1},walls:[]});return Math.atan2(v.dx,v.dz);};
  const turned=orbitShot({eye:{x:0,y:128,z:165},aim:shot.aim},{yaw:.2}).eye;
  assert.ok(Math.sign(Math.atan2(turned.x,turned.z))===Math.sign(follow(.2)-follow(0)));
});
test('the remembered zoom sizes the plain follow view only, never counts as a hand on the camera',()=>{
  const canvas={addEventListener(){}},orbit=createOrbit({canvas}),at={point:{x:0,y:0},yaw:0,walls:[]};
  const reach=()=>{const p=followPose({...at,orbit:orbit.state});return Math.hypot(p.dx,p.dz);};
  const plain=reach();
  orbit.keep(2);
  assert.equal(orbit.state.scale,1,'no hand on the camera');
  assert.ok(Math.abs(reach()-plain/2)<1e-6);assert.equal(orbit.total,2);
  orbit.zoom(3);
  assert.equal(orbit.state.scale,2.4,'a directed view sizes by the hand alone: it can still be pulled in');
  assert.ok(Math.abs(orbit.total-2.4)<1e-9,'what is remembered stays within the limits');
  assert.notEqual(orbit.state.scale,1,'a pinch always counts, also at the limit');
  orbit.letGo();assert.equal(orbit.total,2,'left alone it goes back to his size');
  orbit.reset();assert.equal(orbit.total,1,'⟲ forgets it');
  orbit.keep(NaN);assert.equal(orbit.total,1);
});
test('the 鏡頭 menu finds its zoom buttons by name, not by place',()=>{
  const menu=readFileSync(new URL('./home_menu.js',import.meta.url),'utf8'),bar=readFileSync(new URL('./fpv_orbit.js',import.meta.url),'utf8');
  for(const name of ['拉近','拉遠']){
    assert.ok(menu.includes(`['${name}','.fpv-orbit button[aria-label="${name}"]']`));
    assert.ok(bar.includes(`'${name}',()=>orbit.zoom`));
  }
});
test('a two-finger pan moves by the zoom that is actually shown, which stops at its limit',()=>{
  const canvas=new Canvas(),orbit=createOrbit({canvas});
  orbit.keep(2);orbit.zoom(2);   // 4 asked for, 2.4 shown
  orbit.pan(-48,0);
  assert.equal(orbit.total,2.4);
  assert.ok(Math.abs(orbit.state.panX-48*.9/2.4)<1e-9,String(orbit.state.panX));
});
test('a pan keeps what he looks at under the fingers, near or far (iPad 12/26)',()=>{
  let cm=.35;const orbit=createOrbit({canvas:new Canvas(),rate:()=>cm});
  orbit.pan(-100,40);assert.ok(Math.abs(orbit.state.panX-35)<1e-9);assert.ok(Math.abs(orbit.state.panY-14)<1e-9);
  orbit.reset();orbit.zoom(2);orbit.pan(-100,0);
  assert.ok(Math.abs(orbit.state.panX-35)<1e-9,'the distance already holds the zoom');
  for(const none of [NaN,0,Infinity]){orbit.reset();cm=none;orbit.pan(-100,0);assert.equal(orbit.state.panX,90);}
});
