import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');

// Run the actual sizing function and FPV callback with CSS-only fullscreen.
// No resize, ResizeObserver or native fullscreenchange is fired by the test.
function fixture(w, h) {
  const bindings = html.slice(html.indexOf('  onActiveChange(active) {'), html.indexOf('  }});\nconst xrSession')) + '  }';
  const size = html.slice(html.indexOf('let lastWidth=0', 'let exteriorWallsTransparent =', 'buildAll();'), html.indexOf("addEventListener('resize', resizeBurst"));
  const canvas = {clientWidth: w - 16, clientHeight: h - 150};
  const camera = { updateProjectionMatrix() { this.changed = (this.changed || 0) + 1; } };
  const changes = [];
  const renderer = { xr:{}, setSize(x, y) { changes.push([x,y]); }, getPixelRatio: () => 1 };
  const document = {
    getElementById:()=>({}), querySelectorAll:()=>[],
    body: {classList: {toggle(name,active) {
      if (name!=='fpv-active') return;
      canvas.clientWidth = active ? w : w-16;
      canvas.clientHeight = active ? h : h-150;
    }}}
  };
  const update = Function('document','renderer','camera','canvas','globalThis', `
    const ownerCamera=null, homePerformance={}, fpv={}, labels=[], fpvLocked=[];
    let fpvLabelVisibility; function syncWalkWalls(){}
    ${size}
    resize();
    return ({${bindings}}).onActiveChange;
  `)(document,renderer,camera,canvas,{});
  return {update,changes,camera,renderer};
}

test('CSS-only FPV reprojects at the real stage aspect on entry and on exit', () => {
  for (const [w,h] of [[1376,1032],[1133,744],[390,844],[844,390]]) {
    const {update,changes,camera}=fixture(w,h);
    const saved = camera.aspect;
    update(true);
    assert.equal(camera.aspect, w/h);
    update(true);
    update(false);
    assert.equal(camera.aspect, saved);
    assert.deepEqual(changes,[[w-16,h-150],[w,h],[w-16,h-150]]);
    assert.equal(camera.changed,3);
  }
});

test('an immersive XR frame retains its own viewport', () => {
  const {renderer,changes,update} = fixture(1376,1032);
  renderer.xr.isPresenting=true;
  update(true);
  assert.equal(changes.length,1);
});

test('returning from a walk enters after the initial camera and room layer are ready', () => {
  const entry=html.indexOf('fpv.setActive(true, {worldReturn:true})');
  for (const prerequisite of ['const homePerformance =', 'view(initialView);','let lastWidth=0', 'let exteriorWallsTransparent =', 'buildAll();'])
    assert.ok(entry>html.lastIndexOf(prerequisite) && html.includes(prerequisite), prerequisite);
});
