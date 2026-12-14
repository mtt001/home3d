import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
    assert.deepEqual(Object.fromEntries(dogs.map(({ id, name }) => [id, name])), {
      '狗-1': '瑪吉',
      '狗-2': '莎拉',
    }, 'model dog ids should map to the canonical names');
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
      for (const state of ['idle', 'stand', 'walk', 'rest', 'sit', 'down', 'stretch', 'eat', 'chase']) {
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
      update(0.5, { ...pose, state: 'down', speed: 0 });
      update(0.5, { ...pose, state: 'down', speed: 0 });
      const restY = torso.position.y;
      assert.ok(restY < -dog.h * 0.15, `${dog.name}: down should lower the chest close to the ground`);
      assert.ok(root.getObjectByName('front-near-hip').rotation.z > 1.1, `${dog.name}: down should rotate the front legs forward`);
      assert.ok(root.getObjectByName('head').rotation.z > 0, `${dog.name}: down should keep the head raised`);
      update(0.5, { ...pose, state: 'down', speed: 0 });
      assert.ok(Number.isFinite(restY) && Number.isFinite(torso.position.y), `${dog.name}: down breath transform must remain finite`);
      assert.notEqual(torso.position.y, restY, `${dog.name}: down body should breathe between updates`);
      const downY=torso.position.y;
      update(0.08,{...pose,state:'walk',speed:45});
      assert.ok(torso.position.y>downY,`${dog.name}: moving out of down should smoothly raise the body`);
    }
  });

  test('down, sit, and stretch keep every BufferGeometry paw on the floor', () => {
    const measure=(root,group)=>{
      root.updateMatrixWorld(true);let minY=Infinity,maxX=-Infinity;
      group.traverse(mesh=>{if(!mesh.isMesh)return;const p=mesh.geometry.attributes.position,point=new THREE.Vector3();for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);minY=Math.min(minY,point.y);maxX=Math.max(maxX,point.x);}});
      return {minY,maxX};
    };
    for(const dog of dogs)for(const state of ['down','sit','stretch']){
      const {root,update}=makeDogRig(THREE,dog),hips=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip'].map(name=>root.getObjectByName(name));
      for(let i=0;i<12;i++)update(.1,{state,speed:0});
      const paws=hips.map(hip=>measure(root,hip));
      for(let i=0;i<4;i++)assert.ok(paws[i].minY>=-.01&&paws[i].minY<=1,`${dog.name} ${state} ${hips[i].name}: paw geometry minY=${paws[i].minY.toFixed(3)} must be on floor within 1 cm`);
      for(let i=0;i<2;i++){
        const shoulder=hips[i].getWorldPosition(new THREE.Vector3()).x;
        assert.ok(paws[i].maxX-shoulder>(state==='sit'?3:8),`${dog.name} ${state}: front paw must extend ahead of shoulder`);
      }
      if(state==='down'){
        update(.1,{state:'stand',standImmediate:true});
        assert.ok(Math.abs(root.getObjectByName('body').rotation.z)<1e-9,`${dog.name}: guided stand must reset the torso immediately`);
        assert.ok(Math.abs(hips[0].rotation.z)<1e-9,`${dog.name}: guided stand must reset the forelegs immediately`);
      }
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
      const index=loft.geometry.index;
      let rearFanTriangles=0;
      for(let offset=0;offset<index.count;offset+=3) {
        const vertices=[index.getX(offset),index.getX(offset+1),index.getX(offset+2)];
        const points=vertices.map(i=>[position.getX(i),position.getY(i),position.getZ(i)]);
        if(!points.every(point=>Math.abs(point[0]-rearX)<1e-5)) continue;
        const rim=points.filter(point=>Math.hypot((point[1]-dog.h*.52)/(dog.h*.025),point[2]/(dog.w*.035))>.5);
        if(rim.length!==2) continue;
        const angles=rim.map(point=>Math.atan2(point[2]/(dog.w*.035),(point[1]-dog.h*.52)/(dog.h*.025)));
        let gap=Math.abs(angles[0]-angles[1]); gap=Math.min(gap,Math.PI*2-gap);
        assert.ok(Math.abs(gap-Math.PI*2/24)<.01, `${dog.name}: rear cap triangle must join adjacent rim vertices on the rear plane`);
        rearFanTriangles++;
      }
      assert.equal(rearFanTriangles,24, `${dog.name}: rear center fan should contain 24 same-plane adjacent-rim triangles`);
      assert.ok(frontX < dog.d * 0.55, `${dog.name}: front loft should end without a protruding snout`);
      const rearCap = Array.from({ length: position.count }, (_, i) => i).find(i => Math.abs(position.getX(i) - rearX) < 1e-4);
      const frontCap = Array.from({ length: position.count }, (_, i) => i).find(i => Math.abs(position.getX(i) - frontX) < 1e-4);
      assert.ok(Number.isFinite(normal.getX(rearCap)) && Number.isFinite(normal.getX(frontCap)), `${dog.name}: merged loft and coat normals should remain finite`);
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

  test('瑪吉 has two feathered body spots and 莎拉 geometry and materials stay unchanged', () => {
    const maggie=dogs.find(dog=>dog.id!=='狗-2'), sara=dogs.find(dog=>dog.id==='狗-2');
    assert.ok(maggie && sara, 'model should include 瑪吉 and 莎拉');
    for(const dog of [maggie,sara]) {
      const {root}=makeDogRig(THREE,dog);
      const coat=root.getObjectByName('body-merged-sculpted-ribcage-waist-haunch-neck');
      assert.ok(coat?.isMesh, `${dog.name}: merged torso and fur should be present`);
      const {color}=coat.geometry.attributes;
      let pale=0, dark=0, whiteAwayFromSpots=0;
      const brownByRegion={rear:0,shoulder:0};
      for(let i=0;i<color.count;i++) {
        const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
        const x=coat.geometry.attributes.position.getX(i)/dog.d;
        const z=coat.geometry.attributes.position.getZ(i)/(dog.w*.32);
        if(r>.62 && g>.58 && b>.52 && r<1.08) pale++;
        if(r>g*1.22 && g>b*1.12) dark++;
        if(r>.78 && g>.72 && b>.62 && Math.hypot((x+.235)/.115,(z-.60)/.53)>1.25
          && Math.hypot((x-.035)/.105,(z+.60)/.38)>1.25) whiteAwayFromSpots++;
        if(r>g*1.12 && g>b*1.08) {
          if(Math.hypot((x+.235)/.115,(z-.60)/.53)<.84) brownByRegion.rear++;
          if(Math.hypot((x-.035)/.105,(z+.60)/.38)<.84) brownByRegion.shoulder++;
        }
      }
      assert.ok(pale>200, `${dog.name}: coat vertex shading should remain ivory/cream`);
      if(dog===maggie) {
        assert.ok(brownByRegion.rear>20, `瑪吉 rear flank patch should contain brown loft or tuft vertices (${brownByRegion.rear})`);
        assert.ok(brownByRegion.shoulder>20, `瑪吉 opposite shoulder patch should contain brown loft or tuft vertices (${brownByRegion.shoulder})`);
        assert.ok(dark>40, `瑪吉 should contain both brown body patches (${dark} brown vertices)`);
        assert.ok(whiteAwayFromSpots>200, `瑪吉 coat outside both patches should remain white (${whiteAwayFromSpots} vertices)`);
      } else assert.equal(dark,0, '莎拉 torso and rough tufts remain white');
      assert.ok(coat.userData.mergedSources.includes('layered-rough-coat-locks'), `${dog.name}: distributed coat locks should be merged into the white torso`);
      assert.ok(coat.geometry.attributes.position.count >= 1000, `${dog.name}: coat locks should contribute visible geometry`);
      assert.ok(root.getObjectByName('close-fitting-harness'), `${dog.name}: harness should remain visible`);
      assert.ok(root.getObjectByName('close-fitting-harness-merged-ribcage-ellipse-webbing'), `${dog.name}: webbing should be merged`);
      assert.ok(root.getObjectByName('front-near-hip-merged-front-near-hip-upper'), `${dog.name}: feet and fur remain grouped by moving limb`);
      assert.ok(root.getObjectByName('front-near-hip-dark-paw-pad'), `${dog.name}: dark paw pad should be present under each foot`);
    }
    const {root:saraBaseline}=makeDogRig(THREE,sara);
    const saraHash=createHash('sha256');
    saraBaseline.traverse(object=>{
      if(!object.isMesh)return;
      saraHash.update(object.name);
      for(const [name,attribute] of Object.entries(object.geometry.attributes)) {
        saraHash.update(name);
        saraHash.update(Buffer.from(attribute.array.buffer,attribute.array.byteOffset,attribute.array.byteLength));
      }
      if(object.geometry.index) saraHash.update(Buffer.from(object.geometry.index.array.buffer,object.geometry.index.array.byteOffset,object.geometry.index.array.byteLength));
      for(const material of Array.isArray(object.material)?object.material:[object.material]) if(material) {
        saraHash.update(JSON.stringify({name:material.name,color:material.color?.getHex(),roughness:material.roughness,metalness:material.metalness,vertexColors:material.vertexColors}));
      }
    });
    assert.equal(saraHash.digest('hex'),'aed9058661fe7b4f0bb05935ed53d6831aa84fc05b622f1c20548db6d77819be','莎拉 geometry and material data should remain byte-identical');
    const {root:maggieRoot}=makeDogRig(THREE,maggie), {root:saraRoot}=makeDogRig(THREE,sara);
    const headMesh=root=>root.children[0].getObjectByName('head-merged-cranium');
    const warmVertices=mesh=>{
      let count=0; const color=mesh.geometry.attributes.color;
      for(let i=0;i<color.count;i++) if(color.getX(i)>color.getY(i)*1.12 && color.getY(i)>color.getZ(i)*1.08) count++;
      return count;
    };
    const maggieHead=headMesh(maggieRoot), saraHead=headMesh(saraRoot);
    assert.ok(warmVertices(maggieHead)>15, '瑪吉 should retain the pale tan ear and single eye patch');
    assert.ok(warmVertices(maggieHead)<600, '瑪吉 should have only light tan accents on an otherwise white coat');
    assert.ok(maggieHead.userData.mergedSources.includes('maggie-single-eye-tan-patch'), '瑪吉 has one eye patch merged into her head');
    assert.ok(saraHead.userData.mergedSources.includes('broad-white-forehead-blaze'), '莎拉 broad blaze remains distinct in the merged facial model');
    assert.ok(saraHead.userData.mergedSources.includes('brown-left-face-mask') && saraHead.userData.mergedSources.includes('brown-right-face-mask'), '莎拉 mask markings remain on both sides');
    assert.ok(warmVertices(saraHead)>100, '莎拉 should have a symmetrical brown facial mask and brown ears');
    assert.ok(!maggieRoot.getObjectByName('brown-left-face-mask'), '瑪吉 should not have 莎拉 mask markings');
    assert.ok(!maggieRoot.getObjectByName('broad-white-forehead-blaze'), '瑪吉 should not have a 莎拉-only blaze overlay');
    const saraTail=saraRoot.getObjectByName('tail-merged-curved-white-tail');
    assert.ok(saraTail?.geometry.attributes.color.count>0, '莎拉 raised curled tail should retain its pale tail-base color geometry');
    assert.ok(saraTail.userData.mergedSources.includes('tiny-tan-tail-base'), '莎拉 tail-base tan patch remains localized to her tail');
    const harness=maggieRoot.getObjectByName('close-fitting-harness-merged-ribcage-ellipse-webbing');
    const trim=maggieRoot.getObjectByName('close-fitting-harness-merged-harness-contrasting-trim');
    const saraHarness=saraRoot.getObjectByName('close-fitting-harness-merged-ribcage-ellipse-webbing');
    const saraTrim=saraRoot.getObjectByName('close-fitting-harness-merged-harness-contrasting-trim');
    assert.equal(harness.material.color.getHex(),0x123b61,'瑪吉 should have deep navy webbing');
    assert.equal(trim.material.color.getHex(),0x22b9a5,'瑪吉 should have contrasting teal trim');
    assert.equal(saraHarness.material.color.getHex(),0xb7c84b,'莎拉 should have yellow-green webbing');
    assert.equal(saraTrim.material.color.getHex(),0xef7693,'莎拉 should have pink trim');
    assert.ok(harness.geometry.index.count/3>100 && saraHarness.geometry.index.count/3>100, 'broad harness bands and fitted shoulder straps should be modeled');
  });
}
