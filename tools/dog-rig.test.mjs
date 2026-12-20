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
  const source = (await readFile(new URL('../docs/dog_rig.js', import.meta.url), 'utf8'))
    .replace("'./dog_naturals.js'", JSON.stringify(new URL('../docs/dog_naturals.js', import.meta.url).href))
    .replace("'./motion_polish.js'", JSON.stringify(new URL('../docs/motion_polish.js', import.meta.url).href));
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

  // Static pieces are baked per moving segment; userData.parts says where each one lives.
  // part(root,name) rebuilds that piece as a standalone mesh-like {isMesh,geometry,part,mesh}.
  function part(root, name) {
    let found = null;
    root.traverse(object => {
      const info = object.userData?.parts?.find(entry => entry.name === name);
      if (info && !found) found = { object, info };
    });
    if (!found) return null;
    const { object, info } = found, source = object.geometry;
    const geometry = new THREE.BufferGeometry();
    for (const key of ['position', 'normal', 'color']) {
      const attribute = source.attributes[key], size = attribute.itemSize;
      geometry.setAttribute(key, new THREE.Float32BufferAttribute(
        attribute.array.slice(info.vertexStart * size, (info.vertexStart + info.vertexCount) * size), size));
    }
    const index = [];
    for (let i = info.indexStart; i < info.indexStart + info.indexCount; i++) index.push(source.index.getX(i) - info.vertexStart);
    geometry.setIndex(index);
    return { isMesh: true, geometry, info, mesh: object };
  }

  test('each dog is drawn with 7 meshes and one shared material', () => {
    for (const dog of dogs) {
      const { root } = makeDogRig(THREE, dog);
      const stats = geometryStats(root);
      assert.ok(stats.meshes <= 7, `${dog.name}: ${stats.meshes} meshes exceeds 7 (4 hips + head + body + tail)`);
      assert.equal(stats.materials, 1, `${dog.name}: one baked vertex-colour material`);
    }
  });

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
      // raised 2026-12-19 by Lead for owner's 精細 request
      assert.ok(stats.triangles <= 14000, `${dog.name}: ${stats.triangles} triangles exceeds 14000`);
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
      const loft = part(root, 'sculpted-ribcage-waist-haunch-neck');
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

  test('both dogs retain their individual markings and harness colors', () => {
    const maggie=dogs.find(dog=>dog.id!=='狗-2'), sara=dogs.find(dog=>dog.id==='狗-2');
    assert.ok(maggie && sara, 'model should include 瑪吉 and 莎拉');
    for(const dog of [maggie,sara]) {
      const {root}=makeDogRig(THREE,dog);
      const coat=part(root,'sculpted-ribcage-waist-haunch-neck');
      assert.ok(coat?.isMesh, `${dog.name}: continuous coat should be present`);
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
        assert.ok(brownByRegion.rear>20, `瑪吉 rear flank patch should contain brown surface vertices (${brownByRegion.rear})`);
        assert.ok(brownByRegion.shoulder>20, `瑪吉 opposite shoulder patch should contain brown surface vertices (${brownByRegion.shoulder})`);
        assert.ok(dark>40, `瑪吉 should contain both brown body patches (${dark} brown vertices)`);
        assert.ok(whiteAwayFromSpots>200, `瑪吉 coat outside both patches should remain white (${whiteAwayFromSpots} vertices)`);
      } else {
        assert.ok(dark>24, '莎拉 has a visible brown patch around the tail attachment');
        const {position}=coat.geometry.attributes;
        for(let i=0;i<color.count;i++) {
          if(color.getX(i)>color.getY(i)*1.22 && color.getY(i)>color.getZ(i)*1.12) {
            assert.ok(position.getX(i)<-.25*dog.d && position.getY(i)>.54*dog.h,
              '莎拉 keeps a white torso outside the upper rump');
          }
        }
      }
      // Every vertex must belong to the continuous body, with no separate tufts.
      const {index,attributes}=coat.geometry;
      const neighbors=Array.from({length:attributes.position.count},()=>[]);
      for(let i=0;i<index.count;i+=3) {
        const a=index.getX(i), b=index.getX(i+1), c=index.getX(i+2);
        neighbors[a].push(b,c);
        neighbors[b].push(a,c);
        neighbors[c].push(a,b);
      }
      const connected=new Set([0]);
      for(const vertex of connected) for(const adjacent of neighbors[vertex]) connected.add(adjacent);
      assert.equal(connected.size,neighbors.length, `${dog.name}: coat must be one connected surface`);
      assert.ok(neighbors.length>=1000, `${dog.name}: retain fine coat shading`);
      assert.ok(root.getObjectByName('close-fitting-harness'), `${dog.name}: harness should remain visible`);
      assert.equal(part(root,'ribcage-ellipse-webbing')?.info.group,'harness', `${dog.name}: webbing should be baked into the body mesh`);
      assert.equal(part(root,'front-near-hip-leg')?.mesh.parent.name,'front-near-hip', `${dog.name}: paw belongs to the moving leg`);
      const pad=part(root,'front-near-hip-dark-paw-pad');
      assert.ok(pad, `${dog.name}: dark paw pad should be present under each foot`);
      assert.equal(pad.info.color,0x201b18,`${dog.name}: paw pad keeps its dark colour`);
      assert.equal(pad.info.roughness,.44,`${dog.name}: paw pad keeps its gloss`);
    }
    const {root:maggieRoot}=makeDogRig(THREE,maggie), {root:saraRoot}=makeDogRig(THREE,sara);
    function countColors(mesh, positionMatches, colorMatches) {
      const {position,color}=mesh.geometry.attributes;
      let count=0;
      for(let i=0;i<position.count;i++) {
        if(positionMatches(position.getX(i),position.getY(i),position.getZ(i)) &&
          colorMatches(color.getX(i),color.getY(i),color.getZ(i))) count++;
      }
      return count;
    }
    const warm=(r,g,b)=>r>g*1.22 && g>b*1.12;
    const white=(r,g,b)=>r>.72 && g>.67 && b>.54;
    const maggieHead=maggieRoot.getObjectByName('head-merged-cranium');
    const saraHead=saraRoot.getObjectByName('head-merged-cranium');
    function eyePatch(mesh,dog,side) {
      return countColors(mesh,(x,y,z)=>x>dog.d*.045 && x<dog.d*.109 &&
        y>dog.h*.075 && y<dog.h*.22 && z*side>dog.w*.14,warm);
    }
    const maggieNear=eyePatch(maggieHead,maggie,-1), maggieFar=eyePatch(maggieHead,maggie,1);
    assert.ok(maggieNear>maggieFar+12, '瑪吉 has an asymmetrical tan eye patch');
    for(const side of [-1,1]) {
      assert.ok(eyePatch(saraHead,sara,side)>18, '莎拉 has a brown mask around each eye');
    }
    assert.ok(countColors(saraHead,(x,y,z)=>x>-sara.d*.045 && y>sara.h*.17 && Math.abs(z)<sara.w*.064,white)>14,
      '莎拉 retains a light blaze down the center of her brow');
    const maggieTail=part(maggieRoot,'curved-white-tail');
    const saraTail=part(saraRoot,'curved-white-tail');
    assert.equal(countColors(maggieTail,()=>true,warm),0,'瑪吉 retains a white tail');
    const rootHeight=saraRoot.getObjectByName('tail').position.y;
    assert.ok(countColors(saraTail,(_,y)=>y+rootHeight>sara.h*.75,warm)>=16,
      '莎拉 must have a full ring of brown fur above the back, visible from the side');
    assert.equal(countColors(saraTail,(_,y)=>y>sara.h*.16,warm),0,'莎拉 retains a white tail tip');
    // The harness colours are baked into vertex colours; the pieces keep their source colour.
    const harness=part(maggieRoot,'ribcage-ellipse-webbing'), breastM=part(maggieRoot,'breast-webbing');
    const trim=part(maggieRoot,'harness-contrasting-trim');
    const saraHarness=part(saraRoot,'breast-webbing'), saraTrim=part(saraRoot,'ribcage-ellipse-webbing');
    assert.equal(breastM.info.color,0x123b61,'瑪吉 should have deep navy webbing');
    assert.equal(harness.info.color,0x123b61,'瑪吉 rib webbing is navy');
    assert.equal(trim.info.color,0x22b9a5,'瑪吉 should have contrasting teal trim');
    assert.equal(saraHarness.info.color,0xb7c84b,'莎拉 should have yellow-green webbing');
    assert.equal(saraTrim.info.color,0xef7693,'莎拉 should have pink ribcage webbing');
    // ...and the vertex colours really are those colours (linear working space).
    const hexOf=(piece,i=0)=>{const c=piece.geometry.attributes.color;return new THREE.Color().setRGB(c.getX(i),c.getY(i),c.getZ(i)).getHex();};
    for(const [piece,hex] of [[breastM,0x123b61],[trim,0x22b9a5],[saraHarness,0xb7c84b],[saraTrim,0xef7693]]) {
      for(let i=0;i<piece.geometry.attributes.color.count;i+=7) assert.equal(hexOf(piece,i),hex,`${piece.info.name}: harness vertex colour`);
      assert.ok(piece.info.roughness<.9,'harness keeps its smoother webbing finish');
    }
    for(const root of [maggieRoot,saraRoot]) {
      const triangles=root.getObjectByName('body').children.find(c=>c.isMesh).userData.parts
        .filter(entry=>entry.group==='harness').reduce((n,entry)=>n+entry.indexCount/3,0);
      assert.ok(triangles>150,'each harness includes both fitted loops and their connections');
    }
    assert.ok(breastM.mesh.userData.mergedSources.includes('breast-webbing'));
    // The pink and red details (tongue, glossy eyes, nose) keep their colour and gloss.
    const tongue=part(maggieRoot,'visible-pink-tongue'), nose=part(maggieRoot,'leather-nose');
    assert.ok(tongue&&nose,'face details are baked parts');
    assert.equal(nose.info.roughness,.44,'nose keeps its gloss');
    assert.equal(tongue.info.roughness,.94,'tongue stays matte like the coat');
  });

  test('wire coat baked parts belong only to 瑪吉 within the mesh budget', () => {
    const maggie = dogs.find(dog => dog.name === '瑪吉');
    const sara = dogs.find(dog => dog.name === '莎拉');
    assert.ok(maggie && sara, 'model should include 瑪吉 and 莎拉');
    const maggieRoot = makeDogRig(THREE, maggie).root;
    const saraRoot = makeDogRig(THREE, sara).root;
    for (const name of ['wire-coat-body', 'wire-coat-face']) {
      assert.ok(part(maggieRoot, name)?.isMesh, `瑪吉: ${name} should be present`);
      assert.equal(part(saraRoot, name), null, `莎拉: ${name} should be absent`);
    }
    assert.ok(geometryStats(maggieRoot).meshes <= 7, '瑪吉 should use at most 7 meshes');
    assert.ok(geometryStats(saraRoot).meshes <= 7, '莎拉 should use at most 7 meshes');
  });
}
