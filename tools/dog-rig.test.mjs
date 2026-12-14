import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const model = JSON.parse(await readFile(new URL('../docs/model.json', import.meta.url), 'utf8'));
let THREE;
try {
  const specifier = process.env.THREE_MODULE || 'three';
  THREE = await import(specifier.startsWith('/') ? `file://${specifier}` : specifier);
} catch (error) {
  test('dog rig geometry and animation (Three.js unavailable)', { skip: `Set THREE_MODULE to a local Three.js ES module; could not load ${process.env.THREE_MODULE || 'three'}: ${error.message}` }, () => {});
}

if (THREE) {
  const source = await readFile(new URL('../docs/dog_rig.js', import.meta.url), 'utf8');
  const { makeDogRig } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const dogs = model.furniture.filter(item => item.category === 'dog');

  function geometryStats(root) {
    let meshes = 0, triangles = 0;
    const materials = new Set();
    root.traverse(object => {
      if (!object.isMesh) return;
      meshes++;
      const geometry = object.geometry;
      const count = geometry.index?.count ?? geometry.attributes.position?.count ?? 0;
      triangles += geometry.groups?.length
        ? geometry.groups.reduce((sum, group) => sum + Math.floor(group.count / 3), 0)
        : Math.floor(count / 3);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) if (material) materials.add(material);
    });
    return { meshes, triangles, materials: materials.size };
  }

  test('real model dogs stay within geometry and material budgets', () => {
    assert.equal(dogs.length, 2, 'real model.json should contain two dogs');
    const measurements = dogs.map(dog => {
      const { root } = makeDogRig(THREE, dog);
      const stats = geometryStats(root);
      console.log(`${dog.name}: meshes=${stats.meshes}, triangles=${stats.triangles}, materialObjects=${stats.materials}`);
      return { dog, stats };
    });
    for (const { dog, stats } of measurements) {
      assert.ok(stats.triangles <= 8000, `${dog.name}: ${stats.triangles} triangles exceeds 8000`);
      assert.ok(stats.materials <= 4, `${dog.name}: ${stats.materials} material objects exceeds 4`);
    }
  });

  test('all states update safely without moving the supplied pose or adding meshes', () => {
    for (const dog of dogs) {
      const { root, update } = makeDogRig(THREE, dog);
      const pose = { x: 123, y: 456, heading: 0.73 };
      const meshesBefore = geometryStats(root).meshes;
      for (const state of ['idle', 'walk', 'rest', 'eat', 'chase']) {
        update(0.21, { ...pose, state, speed: state === 'walk' || state === 'chase' ? 45 : 0 });
        assert.equal(root.position.x, pose.x, `${dog.name} ${state}: x`);
        assert.equal(root.position.z, pose.y, `${dog.name} ${state}: plan y maps to z`);
        assert.equal(root.rotation.y, -pose.heading, `${dog.name} ${state}: heading`);
        root.traverse(object => {
          for (const value of [object.position.x, object.position.y, object.position.z,
            object.rotation.x, object.rotation.y, object.rotation.z,
            object.scale.x, object.scale.y, object.scale.z]) {
            assert.ok(Number.isFinite(value), `${dog.name} ${state}: non-finite transform`);
          }
        });
        assert.equal(geometryStats(root).meshes, meshesBefore, `${dog.name} ${state}: mesh count changed`);
      }
      update(0.5, { ...pose, state: 'idle', speed: 0 });
      assert.notEqual(root.getObjectByName('tail').rotation.z, 0, `${dog.name}: idle tail should wag`);
      const torso = root.getObjectByName('body');
      const initialY = torso.position.y;
      update(0.5, { ...pose, state: 'rest', speed: 0 });
      const restY = torso.position.y;
      update(0.5, { ...pose, state: 'rest', speed: 0 });
      assert.ok(Number.isFinite(restY) && Number.isFinite(torso.position.y), `${dog.name}: resting breath transform must remain finite`);
      assert.notEqual(torso.position.y, restY, `${dog.name}: resting body should breathe between updates`);
      assert.equal(initialY, 0, `${dog.name}: idle body baseline`);
    }
  });
}
