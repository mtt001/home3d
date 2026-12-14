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
      const torso = root.getObjectByName('body');
      assert.equal(torso.position.y, 0, `${dog.name}: idle body baseline`);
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
      const tail = root.getObjectByName('tail');
      assert.ok(tail?.children.some(child => child.isMesh), `${dog.name}: animated tail group should contain its geometry`);
      assert.notEqual(tail.rotation.z, 0, `${dog.name}: idle tail should wag`);
      update(0.2, { ...pose, state: 'idle', speed: 0 });
      const idleBreath = torso.position.y;
      update(0.2, { ...pose, state: 'idle', speed: 0 });
      assert.notEqual(torso.position.y, idleBreath, `${dog.name}: idle breathing should change the body height`);
      update(0.2, { ...pose, state: 'eat', speed: 0 });
      assert.ok(root.getObjectByName('head').rotation.z < 0, `${dog.name}: eating should tilt the head down`);
      update(0.5, { ...pose, state: 'rest', speed: 0 });
      const restY = torso.position.y;
      assert.ok(restY < -dog.h * 0.08, `${dog.name}: rest should lower the body into a lying pose`);
      assert.ok(root.getObjectByName('front-near-hip').rotation.z < -0.7, `${dog.name}: rest should tuck the front legs`);
      update(0.5, { ...pose, state: 'rest', speed: 0 });
      assert.ok(Number.isFinite(restY) && Number.isFinite(torso.position.y), `${dog.name}: resting breath transform must remain finite`);
      assert.notEqual(torso.position.y, restY, `${dog.name}: resting body should breathe between updates`);
    }
  });

  test('body loft closes both tapered ends and its normals point outward', () => {
    for (const dog of dogs) {
      const { root } = makeDogRig(THREE, dog);
      const loft = root.getObjectByName('body-merged-sculpted-ribcage-waist-haunch-neck');
      assert.ok(loft?.isMesh, `${dog.name}: sculpted loft should be present`);
      const { position, normal } = loft.geometry.attributes;
      assert.ok(position.count > 0 && normal.count === position.count, `${dog.name}: loft normals should be computed`);
      let topDot = -Infinity;
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
        if (Math.abs(x) < dog.d * 0.02 && Math.abs(z) < dog.w * 0.02 && y > dog.h * 0.7) {
          topDot = Math.max(topDot, normal.getY(i));
        }
      }
      assert.ok(topDot > 0.5, `${dog.name}: top loft normals must face outward`);
      const xs = Array.from({ length: position.count }, (_, i) => position.getX(i));
      const rearX = Math.min(...xs), frontX = Math.max(...xs);
      assert.ok(rearX < -dog.d * 0.36, `${dog.name}: rear loft cap should reach its tapered endpoint`);
      assert.ok(frontX < dog.d * 0.32, `${dog.name}: front loft should end without a protruding snout`);
      const rearCap = Array.from({ length: position.count }, (_, i) => i).find(i => Math.abs(position.getX(i) - rearX) < 1e-4);
      const frontCap = Array.from({ length: position.count }, (_, i) => i).find(i => Math.abs(position.getX(i) - frontX) < 1e-4);
      assert.ok(normal.getX(rearCap) < -0.8, `${dog.name}: rear cap should face outward`);
      assert.ok(normal.getX(frontCap) > 0.8, `${dog.name}: front cap should face outward`);
      for (const feature of ['close-fitting-harness', 'tail']) {
        assert.ok(root.getObjectByName(feature), `${dog.name}: ${feature} should be present`);
      }
      let pinkTongue = false;
      root.traverse(object => {
        const colors = object.geometry?.attributes.color;
        if (!colors) return;
        for (let i = 0; i < colors.count; i++) {
          const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i);
          if (r > b * 1.2 && b > g * 1.4) pinkTongue = true;
        }
      });
      assert.ok(pinkTongue, `${dog.name}: pink tongue color should survive mesh merging`);
    }
  });

  test('Maggie has broad asymmetric cocoa body patches while Sarah coat stays white', () => {
    const maggie=dogs.find(dog=>dog.id!=='狗-2'), sara=dogs.find(dog=>dog.id==='狗-2');
    assert.ok(maggie && sara, 'real model dogs should include Maggie and Sarah');
    const {root:maggieRoot}=makeDogRig(THREE,maggie);
    const maggieLoft=maggieRoot.getObjectByName('body-merged-sculpted-ribcage-waist-haunch-neck');
    const {position:mp,color:mc}=maggieLoft.geometry.attributes;
    let rearSideBrown=0, oppositeShoulderBrown=0, whiteVertices=0, bodyVertices=0;
    for(let i=0;i<mp.count;i++) {
      const x=mp.getX(i),y=mp.getY(i),z=mp.getZ(i),r=mc.getX(i),g=mc.getY(i),b=mc.getZ(i);
      if(x < -maggie.d*.38 || x > maggie.d*.30 || y < maggie.h*.25) continue;
      bodyVertices++;
      if(r > g*1.20 && g > b*1.12) {
        if(x < -maggie.d*.13 && z > maggie.w*.08) rearSideBrown++;
        if(x > -maggie.d*.04 && x < maggie.d*.12 && z < -maggie.w*.06) oppositeShoulderBrown++;
      } else whiteVertices++;
    }
    assert.ok(rearSideBrown > 20, `Maggie main rear patch must read on the +Z side (${rearSideBrown})`);
    assert.ok(oppositeShoulderBrown > 5, `Maggie should have an asymmetric shoulder patch (${oppositeShoulderBrown})`);
    assert.ok(whiteVertices > bodyVertices*.55, 'Maggie body should remain predominantly white');
    assert.ok(maggieLoft.geometry.attributes.position.count > 500, 'Maggie body needs added longitudinal detail');

    const {root:saraRoot}=makeDogRig(THREE,sara);
    const saraLoft=saraRoot.getObjectByName('body-merged-sculpted-ribcage-haunch-neck-merged-sculpted-ribcage-waist-haunch-neck')
      || saraRoot.getObjectByName('body-merged-sculpted-ribcage-waist-haunch-neck');
    assert.ok(saraLoft, 'Sarah body loft should be present');
    const {color:sc}=saraLoft.geometry.attributes;
    const originalWhite=new THREE.Color(0xf7f4eb);
    const ringCount=11, radial=24;
    for(let j=0;j<ringCount;j++) for(let i=0;i<=radial;i++) {
      const index=j*(radial+1)+i, shade=.91+.11*Math.max(0,Math.cos(i/radial*Math.PI*2))+.025*Math.sin(i*2.4+j*4);
      const expected=originalWhite.clone().multiplyScalar(shade);
      assert.ok(Math.abs(sc.getX(index)-expected.r)<1e-6 && Math.abs(sc.getY(index)-expected.g)<1e-6 && Math.abs(sc.getZ(index)-expected.b)<1e-6,
        `Sarah body vertex ${index} should retain its original color`);
    }
  });
}
