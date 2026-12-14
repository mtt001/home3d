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
      const loft = root.getObjectByName('sculpted-ribcage-waist-haunch-neck');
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
        assert.ok(Math.abs(gap-Math.PI*2/18)<.01, `${dog.name}: rear cap triangle must join adjacent rim vertices on the rear plane`);
        rearFanTriangles++;
      }
      assert.equal(rearFanTriangles,18, `${dog.name}: rounded torso end should close with adjacent-rim fan triangles`);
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

  test('chibi faces, directly painted markings, plush contours, and fitted harness', () => {
    const maggie=dogs.find(dog=>dog.id!=='狗-2'), sara=dogs.find(dog=>dog.id==='狗-2');
    for(const dog of [maggie,sara]) {
      const {root}=makeDogRig(THREE,dog), all=[];
      root.traverse(object=>all.push(object));
      const sources=all.flatMap(object=>[object.name,...(object.userData.mergedSources||[])]);
      const stats=geometryStats(root);
      assert.ok(stats.triangles<=8000,`${dog.name}: plush replacement stays within triangle budget`);
      assert.ok(stats.materials<=4,`${dog.name}: material budget`);
      for(const name of ['painted-chibi-skull','rounded-floppy-ear--1','rounded-floppy-ear-1','glossy-eye--1','glossy-eye-1','white-front-muzzle','small-round-nose','curved-happy-smile--1','curved-happy-smile-1','smooth-plush-tapered-tail'])
        assert.ok(sources.includes(name),`${dog.name}: ${name} should remain as real geometry`);
      assert.ok(sources.includes('fitted-side-v-strap--1')&&sources.includes('visible-side-v-accent--1'),`${dog.name}: side V strap and visible color accent`);
      assert.ok(sources.includes('center-chest-downstroke')&&sources.includes('front-chest-trim-buckle'),`${dog.name}: continuous front Y and visible center buckle`);
      const tailMesh=root.getObjectByName('tail-merged-smooth-plush-tapered-tail');
      assert.ok(tailMesh?.userData.mergedSources.includes('rounded-tail-tip'),`${dog.name}: rounded tail tip should be merged`);
      const tailPos=tailMesh.geometry.attributes.position, tailColors=tailMesh.geometry.attributes.color; let whiteTailTip=false;
      for(let i=0;i<tailPos.count;i++) if(Math.abs(tailPos.getX(i)+.5)<1.4&&Math.abs(tailPos.getY(i)-14.2)<1.4&&tailColors.getX(i)>.8&&tailColors.getY(i)>.75&&tailColors.getZ(i)>.65) whiteTailTip=true;
      assert.ok(whiteTailTip,`${dog.name}: tail tip should remain white`);
      assert.ok(!sources.includes('warm-ear-inner--1')&&!sources.includes('warm-ear-inner-1'),`${dog.name}: no hidden ear insert geometry`);
      assert.ok(!sources.some(name=>name.startsWith('round-chest-cheek-tuft-')),`${dog.name}: no detached chin spheres`);
      assert.ok(!sources.some(name=>/fur-lock|fringe|whisker|beard/i.test(name)),`${dog.name}: no sharp fur or needle fringe geometry`);
      assert.ok(!sources.includes('maggie-single-eye-tan-patch')&&!sources.includes('brown-left-face-mask')&&!sources.includes('brown-right-face-mask'),`${dog.name}: face markings must not be floating overlay ellipsoids`);
      for(const side of [-1,1]) {
        assert.ok(sources.includes(`eye-white-catchlight-${side}`)&&sources.includes(`eye-white-catchlight-small-${side}`),`${dog.name}: two eye highlights`);
        assert.ok(sources.includes(`soft-pink-blush-${side}`),`${dog.name}: visible blush geometry`);
      }
      const skull=root.getObjectByName('head-merged-painted-chibi-skull');
      assert.ok(skull?.userData.mergedSources.includes('painted-chibi-skull'),`${dog.name}: painted skull merged with smooth facial geometry`);
      let warm=0, white=0;
      const colors=skull.geometry.attributes.color;
      for(let i=0;i<colors.count;i++) {
        const r=colors.getX(i),g=colors.getY(i),b=colors.getZ(i);
        if(r>g*1.12&&g>b*1.08) warm++;
        if(r>.8&&g>.75&&b>.65) white++;
      }
      assert.ok(warm>20,`${dog.name}: tan facial/ear colors survive vertex-color merge`);
      assert.ok(white>100,`${dog.name}: white blaze/coat remains visible`);
      const skullVertexCount=29*19; let blendedFaceEdge=0;
      for(let i=0;i<Math.min(skullVertexCount,colors.count);i++) {
        const r=colors.getX(i),g=colors.getY(i),b=colors.getZ(i);
        if(r>g*1.02&&r<g*1.3&&g>b*1.05) blendedFaceEdge++;
      }
      assert.ok(blendedFaceEdge>0,`${dog.name}: painted face markings should have softened edge colors`);
      let brownEarVerts=0;
      const pos=skull.geometry.attributes.position;
      for(let i=0;i<colors.count;i++) {
        const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i), r=colors.getX(i), g=colors.getY(i), b=colors.getZ(i);
        if(Math.abs(x-2.8)<4.8&&Math.abs(y-5.1)<6.7&&Math.abs(z)>6.5&&Math.abs(z)<13.5&&r>g*1.08&&g>b*1.08) brownEarVerts++;
      }
      assert.ok(brownEarVerts>20,`${dog.name}: actual floppy-ear vertices should be brown (found ${brownEarVerts})`);
      assert.ok(root.getObjectByName('close-fitting-harness'),`${dog.name}: close-fitting-harness group name remains stable`);
    }
    const {root:maggieRoot}=makeDogRig(THREE,maggie), {root:saraRoot}=makeDogRig(THREE,sara);
    const maggieHarness=maggieRoot.getObjectByName('close-fitting-harness-merged-fitted-side-v-strap--1');
    const saraHarness=saraRoot.getObjectByName('close-fitting-harness-merged-fitted-side-v-strap--1');
    assert.equal(maggieHarness.material.color.getHex(),0x123b61,'瑪吉 harness is navy');
    assert.equal(saraHarness.material.color.getHex(),0xb7c84b,'莎拉 harness is lime');
    const maggieTrim=maggieRoot.getObjectByName('close-fitting-harness-merged-visible-side-v-accent--1');
    const saraTrim=saraRoot.getObjectByName('close-fitting-harness-merged-visible-side-v-accent--1');
    assert.equal(maggieTrim.material.color.getHex(),0x22b9a5,'瑪吉 side accent is teal');
    assert.equal(saraTrim.material.color.getHex(),0xef7693,'莎拉 side accent is pink');
    const saraSources=[]; saraRoot.traverse(object=>saraSources.push(...(object.userData.mergedSources||[]),object.name));
    const maggieSources=[]; maggieRoot.traverse(object=>maggieSources.push(...(object.userData.mergedSources||[]),object.name));
    assert.ok(saraSources.includes('white-forehead-blaze')===false,'莎拉 blaze is painted into skull, not a floating patch');
    assert.ok(!maggieSources.includes('white-forehead-blaze'),'瑪吉 has no Sarah-only overlay');
  });
}
