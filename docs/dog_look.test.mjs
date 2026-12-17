import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const model = JSON.parse(await readFile(new URL('./model.json', import.meta.url), 'utf8'));
let THREE;
try {
  const specifier = process.env.THREE_MODULE || 'three';
  THREE = await import(specifier.startsWith('/') ? `file://${specifier}` : specifier);
} catch (error) {
  test('dog appearance (Three.js unavailable)', { skip: `Set THREE_MODULE to a local Three.js ES module; could not load ${process.env.THREE_MODULE || 'three'}: ${error.message}` }, () => {});
}

if (THREE) {
  const {makeDogRig}=await import('./dog_rig.js');
  const dogs = model.furniture.filter(item => item.category === 'dog');

  function part(root, name) {
    let found = null;
    root.traverse(object => {
      const info = object.userData?.parts?.find(entry => entry.name === name);
      if (info && !found) found = { object, info };
    });
    if (!found) return null;
    const { object, info } = found;
    const attr=object.geometry.attributes.position;
    const point=i=>new THREE.Vector3().fromBufferAttribute(attr,info.vertexStart+i);
    return {root:point(0),tip:point(info.vertexCount-1)};
  }

  test('Sara is smaller and both standing dogs have forward folded ears without photo textures', () => {
    assert.equal(dogs.length, 2);
    const rigs = dogs.map(dog => ({ dog, ...makeDogRig(THREE, dog) }));
    const boxes = rigs.map(({ root }) => {
      root.updateMatrixWorld(true);
      return new THREE.Box3().setFromObject(root);
    });
    const size = boxes.map(box => box.getSize(new THREE.Vector3()));
    assert.ok(size[1].x * size[1].y * size[1].z < size[0].x * size[0].y * size[0].z,
      '莎拉 visible standing geometry should be smaller than 瑪吉');

    for (const { dog, root } of rigs) {
      assert.ok(root.children.length > 0, `${dog.name}: standing rig should have visible geometry`);
      for (const side of [-1, 1]) {
        const ear = part(root, `folded-ear-${side}`);
        assert.ok(ear, `${dog.name}: folded ear ${side} should be named in parts metadata`);

        assert.ok(ear.tip.x > ear.root.x + dog.d*.06, `${dog.name}: ear ${side} should extend forward along the muzzle axis`);
        assert.ok(ear.tip.y < ear.root.y - dog.h*.12, `${dog.name}: ear ${side} should fold down from the top of the head`);
      }
      root.traverse(object => {
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          assert.ok(!material?.map, `${dog.name}: rig should not use photo textures`);
        }
        assert.ok(!object.isMesh || !object.userData?.photoTexture, `${dog.name}: mesh should not carry a photo texture`);
      });
    }
  });
}
