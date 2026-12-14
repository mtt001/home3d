import assert from 'node:assert/strict';
import test from 'node:test';
import {createFPVCardboard} from '../docs/fpv_cardboard.js';

class Vector2 { constructor(x=0,y=0){this.x=x;this.y=y;} }
class Vector4 { constructor(x=0,y=0,z=0,w=0){Object.assign(this,{x,y,z,w});} }
let lastStereo;
class StereoCamera { constructor(){this.cameraL={eye:'left'};this.cameraR={eye:'right'};this.eyeSep=0;this.aspect=1;lastStereo=this;} update(camera){this.source=camera;this.aspectSeen=this.aspect;this.focusSeen=camera.focus;} }
const query = (matches) => ({matches, addEventListener(){}, removeEventListener(){}});
function setup({coarse=true, landscape=true, xr=false, asTouch=false}={}) {
  const queries={coarse:query(coarse),landscape:query(landscape)};
  globalThis.matchMedia = text => text.includes('orientation') ? queries.landscape : text.includes('min-width') ? query(true) : queries.coarse;
  globalThis.window = {addEventListener(){},removeEventListener(){}};
  globalThis.document = {createElement:() => ({style:{},setAttribute(){},addEventListener(name,fn){this[name]=fn;},remove(){}})};
  const makeClassList=()=>{const classes=new Set();return {contains:x=>classes.has(x),add:x=>classes.add(x),remove:x=>classes.delete(x)}};
  document.documentElement={classList:{contains:name=>name==='as-touch'&&asTouch}};
  const hiddenA={hidden:false,className:'fpv-hud',classList:makeClassList()}, hiddenB={hidden:true,className:'fpv-mini-map',classList:makeClassList()};
  const host={children:[],append(...children){this.children.push(...children);},querySelectorAll(){return [hiddenA,hiddenB];}};
  let immersive=xr;
  const calls=[]; let viewport=new Vector4(2,3,800,600), scissor=new Vector4(1,2,700,500), scissorTest=false, width=800,height=600, sourceCamera;
  const renderer={autoClear:false,xr:{enabled:false},getSize:v=>Object.assign(v,{x:width,y:height}),getViewport:v=>Object.assign(v,viewport),getScissor:v=>Object.assign(v,scissor),getScissorTest:()=>scissorTest,
    setViewport(...a){viewport= a[0] instanceof Vector4 ? a[0] : new Vector4(...a);calls.push(['viewport',...a]);},setScissor(...a){scissor=a[0] instanceof Vector4?a[0]:new Vector4(...a);calls.push(['scissor',...a]);},setScissorTest(v){scissorTest=v;},render(_scene,camera){calls.push(['render',camera.eye,sourceCamera.focus]);}};
  const camera={aspect:1.5,focus:10,matrixUpdates:0,updateProjectionMatrix(){this.updated=true;},updateMatrixWorld(){this.matrixUpdates++;}};
  sourceCamera=camera;
  const api=createFPVCardboard({THREE:{StereoCamera,Vector2,Vector4},renderer,scene:{},camera,host,isFPVActive:()=>true,isXRPresenting:()=>immersive});
  return {api,renderer,camera,calls,host,hiddenA,hiddenB,get scissorTest(){return scissorTest;},get viewport(){return viewport;},setLandscape(v){queries.landscape.matches=v;},setXR(v){immersive=v;},resize(w,h){width=w;height=h;}};
}

test('Cardboard is gated to touch landscape FPV and renders stereo halves',()=>{
  const h=setup(); assert.equal(h.api.isActive(),false);
  assert.equal(h.api.setActive(true),true); assert.equal(h.hiddenA.hidden,true); assert.equal(h.hiddenB.hidden,true);
  assert.equal(h.hiddenA.classList.contains('cardboard-hidden'),true,'CSS display rules cannot override split-view hiding');
  const css=h.host.children[0].textContent;
  assert.match(css,/fpv-cardboard-toggle\{bottom:max\(96px/,'tablet toggle sits above the quick HUD row');
  assert.match(css,/bottom:max\(64px/,'phone landscape toggle sits above the quick HUD row');
  assert.match(css,/fpv-cardboard-exit\{bottom:max\(12px/,'exit stays at the bottom edge');
  assert.equal(h.api.render(),true);
  assert.deepEqual(h.calls.filter(c=>c[0]==='render').map(c=>c[1]),['left','right']);
  assert.equal(h.api.isActive(),true);
  assert.equal(h.camera.matrixUpdates,1); assert.equal(h.camera.focus,10);
  assert.equal(lastStereo.aspectSeen,0.5); assert.equal(lastStereo.focusSeen,300);
  assert.deepEqual(h.calls.filter(c=>c[0]==='render').map(c=>c[2]),[10,10],'source focus is restored immediately after stereo update');
  assert.equal(h.camera.aspect,1.5,'Cardboard does not leave a stale aspect on the source camera');
  assert.equal(h.calls.filter(c=>c[0]==='viewport')[0][1],0);
  assert.equal(h.calls.filter(c=>c[0]==='viewport')[1][1],400);
  assert.equal(h.renderer.autoClear,false);
  assert.equal(h.scissorTest,false,'scissor state is restored after each eye pair');
  assert.equal(h.calls.filter(c=>c[0]==='viewport').length,3,'the original viewport is restored after the pair');
  assert.equal(h.calls.filter(c=>c[0]==='scissor').length,3,'the original scissor is restored after the pair');
  h.api.setActive(false);
  assert.equal(h.camera.aspect,1.5); assert.equal(h.renderer.autoClear,false); assert.equal(h.renderer.xr.enabled,false);
  assert.equal(h.scissorTest,false); assert.deepEqual([h.viewport.x,h.viewport.y,h.viewport.z,h.viewport.w],[2,3,800,600]);
  assert.equal(h.hiddenA.hidden,false); assert.equal(h.hiddenB.hidden,true);
  assert.equal(h.hiddenA.classList.contains('cardboard-hidden'),false);
});

test('portrait, non-touch, and immersive XR cannot enable Cardboard',()=>{
  assert.equal(setup({landscape:false}).api.setActive(true),false);
  assert.equal(setup({coarse:false}).api.setActive(true),false);
  assert.equal(setup({xr:true}).api.setActive(true),false);
});

test('orientation change exits and restores the presentation state',()=>{
  const h=setup(); h.api.setActive(true); h.setLandscape(false); h.api.refresh();
  assert.equal(h.api.isActive(),false); assert.equal(h.camera.aspect,1.5); assert.equal(h.hiddenA.hidden,false);
});

test('as-touch device simulation enables the toggle through shared touch parity',()=>{
  const h=setup({coarse:false,asTouch:true});
  assert.equal(h.api.isActive(),false);
  assert.equal(h.api.setActive(true),true);
});

test('XR transition exits split view and resize uses the current renderer size',()=>{
  const h=setup(); h.api.setActive(true); h.resize(900,400); h.api.render();
  assert.equal(h.camera.aspect,1.5,'resize does not overwrite the application camera aspect');
  h.setXR(true); h.api.refresh();
  assert.equal(h.api.isActive(),false,'XR transition closes Cardboard mode');
});
