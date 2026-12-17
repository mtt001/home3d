import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {buildLowerFloors, lowerFloorView} from '../docs/lower_floors.js';
import {homeShellLayer} from '../docs/world/layers/home_shell.js';

const path = process.env.HOME3D_THREE_MODULE;
const T = path && await import(pathToFileURL(path).href);
const south = {x:1021, y:700, z:4255, targetY:0, near:true};

test('automatic lower facade respects the section, interior and explicit glass', () => {
  for (const near of [true, false]) {
    const pose = {...south, near};
    assert.equal(lowerFloorView(pose).exterior, true);
    assert.equal(lowerFloorView({...pose, tower:true}).visible, true);
    for (const flags of [{overview:true}, {interior:true}, {tower:true, explicitGlass:true}]) {
      assert.deepEqual(lowerFloorView({...pose, ...flags}), {visible:true, exterior:false});
    }
  }
  assert.equal(lowerFloorView({...south, y:5000}).exterior, false);
});

test('near → far → near always has one opaque tiled base, including tower and outdoor walk',
  {skip:!T && 'Set HOME3D_THREE_MODULE'}, t => {
    // Storefront lettering and lobby finishes only need a drawing surface.
    const ctx = new Proxy({}, {get:(target, key) => target[key] ?? (() => {})});
    globalThis.document = {createElement:() => ({getContext:() => ctx})};
    t.after(() => { delete globalThis.document; });
    const scene = new T.Scene();
    const base = buildLowerFloors(T, scene, 0, 0);
    const walls = root => root.children.filter(o => o.isInstancedMesh);
    const pink = walls(base).find(o => o.material.color.getHex() === 0xc1a7af);
    const original = pink.material;
    let tower = false;
    const context = {THREE:T, transform:{planToWorld:()=>[0,0], altitude:0, gradeCm:0}};
    const layer = homeShellLayer({isTowerMode:()=>tower});
    const shell = layer.build(context);
    scene.add(shell);
    shell.userData.setDetail();
    for (const mode of ['world','tower','outdoor']) {
      tower = mode === 'tower';
      context.journeyActive = mode === 'outdoor';
      for (const near of [true,false,true]) {
        base.userData.setView({...south, tower, near, outside:context.journeyActive});
        shell.userData.setDetail();
        scene.onBeforeRender();
        const visible = [];
        scene.traverseVisible(o => { if (o.name === base.name) visible.push(o); });
        assert.equal(visible.length, 1);
        const meshes = walls(visible[0]);
        assert.ok(meshes.some(o => o.material.customProgramCacheKey() === 'facade-60cm-pink-grey-tile-v2'));
        for (const {material:m} of meshes) {
          assert.deepEqual([m.transparent,m.opacity,m.depthWrite], [false,1,true]);
        }
      }
    }
    base.userData.setCoreFocus(true);
    assert.equal(pink.material.opacity, .035);
    base.userData.setCoreFocus(false);
    base.userData.setView({...south, overview:true});
    assert.equal(pink.material, original);
    assert.deepEqual([original.transparent,original.opacity,original.depthWrite], [true,.4,false]);
    layer.dispose(shell);
  });
