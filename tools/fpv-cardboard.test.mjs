import assert from 'node:assert/strict';
import test from 'node:test';
import {createFPVCardboard} from '../docs/fpv_cardboard.js';

class Vector2 { constructor(x=0,y=0){this.x=x;this.y=y;} }
class Vector4 { constructor(x=0,y=0,z=0,w=0){Object.assign(this,{x,y,z,w});} }
class StereoCamera { constructor(){this.cameraL={eye:'left'};this.cameraR={eye:'right'};this.eyeSep=0;} update(camera){this.source=camera;} }
const query = (matches) => ({matches, addEventListener(){}, removeEventListener(){}});
function setup({coarse=true, landscape=true, xr=false}={}) {
  const queries={coarse:query(coarse),landscape:query(landscape)};
  globalThis.matchMedia = text => text.includes('coarse') ? queries.coarse : queries.landscape;
  globalThis.window = {addEventListener(){},removeEventListener(){}};
  globalThis.document = {createElement:() => ({style:{},setAttribute(){},addEventListener(name,fn){this[name]=fn;},remove(){}})};
  const hiddenA={hidden:false}, hiddenB={hidden:true};
  const host={append(){},querySelectorAll(){return [hiddenA,hiddenB];}};
  const calls=[]; let viewport=new Vector4(2,3,800,600), scissor=new Vector4(1,2,700,500), scissorTest=false;
  const renderer={autoClear:false,xr:{enabled:false},getSize:v=>Object.assign(v,{x:800,y:600}),getViewport:v=>Object.assign(v,viewport),getScissor:v=>Object.assign(v,scissor),getScissorTest:()=>scissorTest,
    setViewport(...a){viewport= a[0] instanceof Vector4 ? a[0] : new Vector4(...a);calls.push(['viewport',...a]);},setScissor(...a){scissor=a[0] instanceof Vector4?a[0]:new Vector4(...a);calls.push(['scissor',...a]);},setScissorTest(v){scissorTest=v;},render(_scene,camera){calls.push(['render',camera.eye]);}};
  const camera={aspect:1.5,updateProjectionMatrix(){this.updated=true;}};
  const api=createFPVCardboard({THREE:{StereoCamera,Vector2,Vector4},renderer,scene:{},camera,host,isFPVActive:()=>true,isXRPresenting:()=>xr});
  return {api,renderer,camera,calls,hiddenA,hiddenB,get scissorTest(){return scissorTest;},get viewport(){return viewport;},setLandscape(v){queries.landscape.matches=v;}};
}

test('Cardboard is gated to touch landscape FPV and renders stereo halves',()=>{
  const h=setup(); assert.equal(h.api.isActive(),false);
  assert.equal(h.api.setActive(true),true); assert.equal(h.hiddenA.hidden,true); assert.equal(h.hiddenB.hidden,true);
  assert.equal(h.api.render(),true);
  assert.deepEqual(h.calls.filter(c=>c[0]==='render').map(c=>c[1]),['left','right']);
  assert.equal(h.calls.filter(c=>c[0]==='viewport')[0][1],0);
  assert.equal(h.calls.filter(c=>c[0]==='viewport')[1][1],400);
  assert.equal(h.camera.aspect,800/600);
  h.api.setActive(false);
  assert.equal(h.camera.aspect,1.5); assert.equal(h.renderer.autoClear,false); assert.equal(h.renderer.xr.enabled,false);
  assert.equal(h.scissorTest,false); assert.deepEqual([h.viewport.x,h.viewport.y,h.viewport.z,h.viewport.w],[2,3,800,600]);
  assert.equal(h.hiddenA.hidden,false); assert.equal(h.hiddenB.hidden,true);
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
