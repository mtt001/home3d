// Low-detail context model for the building below apartment 4C.
// Plan coordinates are centimetres from the building's northwest corner.
import { buildStorefronts } from './storefronts.js';
import { buildBuildingCore } from './building_core.js';

export function buildLowerFloors(THREE, scene, cx, cy) {
  const root = new THREE.Group();
  root.name = '4C lower floors';
  scene.add(root);
  const storefronts = buildStorefronts(THREE, root, cx, cy);
  const core = buildBuildingCore(THREE, root, cx, cy);
  root.userData.core = core;

  const makeMat = color => new THREE.MeshLambertMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false });
  const brick = makeMat('#b9a9a8');
  const upperBrick = makeMat('#c1a7af');
  // 10 x 5 cm running-bond tile joints, evaluated in world space so every
  // instanced wall keeps the same physical tile size without extra geometry.
  const applyBrickShader = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTileWorldPos; varying vec3 vTileWorldNormal;');
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 localPos = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nlocalPos = instanceMatrix * localPos;\n#endif\nvec4 worldPos = modelMatrix * localPos;\nvTileWorldPos = worldPos.xyz; vTileWorldNormal = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTileWorldPos; varying vec3 vTileWorldNormal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 tilePos = abs(vTileWorldNormal.z) > abs(vTileWorldNormal.x) ? vTileWorldPos.xy : vTileWorldPos.zy;
      vec2 tileCell = vec2(10.0, 5.0);
      float tileRow = floor(tilePos.y / tileCell.y);
      vec2 tileUv = vec2(mod(tilePos.x + mod(tileRow, 2.0) * 5.0, tileCell.x), mod(tilePos.y, tileCell.y));
      float joint = step(tileUv.x, 0.65) + step(tileUv.y, 0.55);
      diffuseColor.rgb *= mix(0.68, 1.0, 1.0 - clamp(joint, 0.0, 1.0) * 0.62);
    `);
  };
  brick.onBeforeCompile = applyBrickShader;
  upperBrick.onBeforeCompile = applyBrickShader;
  upperBrick.customProgramCacheKey = () => 'lower-upper-pink-grey-tile-v1';
  const slabMat = makeMat('#c9aa8c');
  const upperBand = makeMat('#857d89');
  const glass = new THREE.MeshLambertMaterial({ color: '#24383d', transparent: true, opacity: 0.22, depthWrite: false });
  const trim = makeMat('#392d2a');
  const stoneJoint = makeMat('#cbbfc0');
  const stairMat = makeMat('#997c80');
  const upperStairMat = makeMat('#b89ea6');
  const upperFrameMat = makeMat('#746d78');
  const latticeMat = makeMat('#70584d');
  const silverMat = makeMat('#aeb5b5');
  const shutterMat = makeMat('#174b32');
  const boxes = new Map();
  const add = (w, h, d, mat, x, y, z, rotation = 0) => {
    if (w <= 0 || h <= 0 || d <= 0) return;
    const list = boxes.get(mat) || [];
    const angles = Array.isArray(rotation) ? rotation : [0, 0, rotation];
    list.push([w, h, d, x - cx, y, z - cy, angles]); boxes.set(mat, list);
  };
  let facadeMat = brick;
  const wallX = (x1, x2, z, y, h, t = 16, mat = facadeMat) => add(x2 - x1, h, t, mat, (x1 + x2) / 2, y + h / 2, z);
  const wallZ = (x, z1, z2, y, h, t = 16, mat = facadeMat) => add(t, h, z2 - z1, mat, x, y + h / 2, (z1 + z2) / 2);
  const slab = (x1, x2, z1, z2, y, thickness = 14, mat = slabMat) => add(x2 - x1, thickness, z2 - z1, mat, (x1 + x2) / 2, y - thickness / 2, (z1 + z2) / 2);
  const bandX = (x1, x2, z, y, depth = 26, height = 22) => add(x2 - x1, height, depth, upperBand, (x1 + x2) / 2, y, z);
  const bandZ = (x, z1, z2, y, depth = 26, height = 22) => add(depth, height, z2 - z1, upperBand, x, y, (z1 + z2) / 2);
  // Deep-set glazing, masonry surround, sill, head and frame all remain box instances.
  const windowSouth = (x, y, z, w, h, balcony = false) => {
    add(w, h, 7, glass, x, y, z + 9);
    add(10, h + 24, 24, upperFrameMat, x - w / 2 - 5, y, z + 14);
    add(10, h + 24, 24, upperFrameMat, x + w / 2 + 5, y, z + 14);
    add(w + 30, 12, 34, upperFrameMat, x, y - h / 2 - 3, z + 16);
    add(w + 30, 15, 34, upperBand, x, y + h / 2 + 7, z + 13);
    add(8, h, 12, upperFrameMat, x, y, z + 20);
    if (balcony) {
      add(w + 72, 12, 110, upperBand, x, y - h / 2 - 18, z + 68);
      // Substantial balcony cheeks and a low solid parapet replace the repeated open rail.
      add(14, 90, 102, upperBrick, x - w / 2 - 26, y - h / 2 + 26, z + 68);
      add(14, 90, 102, upperBrick, x + w / 2 + 26, y - h / 2 + 26, z + 68);
      add(w - 10, 72, 12, upperBrick, x, y - h / 2 + 12, z + 116);
    }
  };
  const windowNorth = (x, y, z, w, h) => {
    add(w, h, 7, glass, x, y, z - 9);
    add(10, h + 24, 24, upperFrameMat, x - w / 2 - 5, y, z - 14);
    add(10, h + 24, 24, upperFrameMat, x + w / 2 + 5, y, z - 14);
    add(w + 30, 12, 34, upperFrameMat, x, y - h / 2 - 3, z - 16);
    add(w + 30, 15, 34, upperBand, x, y + h / 2 + 7, z - 13);
    add(8, h, 12, upperFrameMat, x, y, z - 20);
  };
  const windowSide = (x, y, z, w, h) => {
    const west=x<100, faceX=x+(west?-9:9), frameX=x+(west?-14:14);
    add(7, h, w, glass, faceX, y, z);
    add(10, h, 18, silverMat, frameX, y, z-w/2);
    add(10, h, 18, silverMat, frameX, y, z+w/2);
    add(18, 10, w+12, silverMat, frameX, y-h/2, z);
    add(18, 10, w+12, silverMat, frameX, y+h/2, z);
    add(24, h + 24, 10, upperFrameMat, x + (west?-14:14), y, z - w / 2 - 5);
    add(24, h + 24, 10, upperFrameMat, x + (west?-14:14), y, z + w / 2 + 5);
    add(34, 12, w + 30, upperFrameMat, x + (west?-16:16), y - h / 2 - 3, z);
    add(34, 15, w + 30, upperBand, x + (west?-13:13), y + h / 2 + 7, z);
    add(12, h, 8, upperFrameMat, x + (west?-20:20), y, z);
  };

  // Survey elevations: 1F -1020, 2F -600, 3F -300; 4C datum is 0.
  const floorY = [-1020, -600, -300];
  const floorHeights = [420, 300, 299.8];
  const footprints = [
    [[0, 2536, 0, 1714], [945, 1339, -340, 0]],
    [[0, 2536, 0, 1714], [945, 1339, -210, 0]],
    [[0, 2042, 0, 1510], [945, 1339, -50, 0]],
  ];
  for (let level = 0; level < 3; level++) {
    facadeMat = level === 0 ? brick : upperBrick;
    const y = floorY[level], h = floorHeights[level], top = y + h;
    const [body] = footprints[level];
    const [x1, x2, z1, z2] = body;
    if (level === 2) {
      // 3F steps back on the north-east wing; keep all perimeter pieces on this outline.
      wallX(0, 1339, 0, y, h); wallX(1339, 2042, 420, y, h);
      wallX(0, 2042, 1510, y, h);
    } else if (level === 0) {
      wallX(x1, 945, z1, y, h); wallX(1339, x2, z1, y, h);
    } else wallX(x1, x2, z1, y, h);
    if (level !== 2) {
      if (level === 0) { wallZ(x1, 0, 360, y, h); wallZ(x1, 1745, z2, y, h); }
      else if (x1 === 0) {
        // Open the west wall around broad grouped aluminum casements.
        const centers=[300,700,1110,1510], half=155; let cursor=z1;
        for(const c of centers){const a=Math.max(cursor,c-half),b=Math.min(z2,c+half);if(a>cursor)wallZ(x1,cursor,a,y,h);cursor=Math.max(cursor,b);}
        if(cursor<z2)wallZ(x1,cursor,z2,y,h);
      } else wallZ(x1, z1, z2, y, h);
      wallZ(x2, z1, z2, y, h);
    } else {
      { const centers=[300,700,1110,1400],half=155;let cursor=0;for(const c of centers){const a=Math.max(cursor,c-half),b=Math.min(1510,c+half);if(a>cursor)wallZ(0,cursor,a,y,h);cursor=Math.max(cursor,b);}if(cursor<1510)wallZ(0,cursor,1510,y,h); }
      wallZ(2042, 420, 1510, y, h);
      wallZ(1339, 0, 420, y, h);
    }

    if (level === 0) {
      // Detailed street-facing shopfronts replace the generic glazing and sign boxes.
      // Recessed north lobby and central stair tower keep the original footprint/entry.
      wallX(945, 1030, -340, y, h); wallX(1170, 1339, -340, y, h);
      wallZ(945, -200, 0, y, h); wallZ(1339, -340, 0, y, h);
      add(132, 220, 5, glass, 1100, y + 110, -350);
      for (const x of [1031, 1065, 1100, 1135, 1169]) add(4, 220, 12, trim, x, y + 110, -360);
      add(10, 230, 14, trim, 1031, y + 110, -360); add(10, 230, 14, trim, 1169, y + 110, -360);
      add(140, 8, 20, slabMat, 1100, y + 224, -350);
      for (const [a, b, z] of [[0,945,0],[1339,2536,0],[0,2536,1714]]) wallX(a,b,z,-1065,45,18,slabMat);
      wallZ(0,0,1714,-1065,45,18,slabMat); wallZ(2536,0,1714,-1065,45,18,slabMat);
      for (let n=0;n<3;n++) add(190,15,48,slabMat,1100,-1057.5+n*15,-330+n*48);
      // West-side retail glazing, stonework and planters are built in storefronts.js.
      // Small, selective window air conditioners on street-facing shop piers.
      for (const x of [335, 1000, 1770, 2260]) {
        add(96, 48, 42, slabMat, x, y + 350, 1726);
        add(72, 7, 4, trim, x, y + 350, 1748);
      }
    } else {
      // North and south elevations: framed openings, deep sills and restrained balconies.
      wallX(x1, x2, z2, y, h);
      const southXs = level === 1 ? [210, 560, 900, 1280, 1660, 2050, 2350] : [210, 560, 900, 1280, 1660, 1900];
      for (const x of southXs) windowSouth(x, y + h * 0.53, z2, level === 1 ? 190 : 205, 164, [560,1280,2050].includes(x));
      if (level !== 2) wallX(x1, x2, z1, y, h);
      const northXs = level === 2 ? [180, 500, 820, 1510, 1810] : [180, 500, 820, 1510, 1810, 2110, 2390];
      for (const x of northXs) windowNorth(x, y + h * 0.53, z1 + (level === 2 && x > 1339 ? 420 : 0), 148, 154);
      if (level === 1) for (const x of northXs) {
        for (let dx = -66; dx <= 66; dx += 22) add(3, 154, 7, silverMat, x + dx, y + h * 0.53, -17);
        for (const dy of [-68, -34, 0, 34, 68]) add(148, 3, 7, silverMat, x, y + h * 0.53 + dy, -17);
      }
      // West/east elevations have smaller paired casements, with occasional metal grilles.
      for (const x of [x1, x2]) for (const zz of (level === 2 ? (x === x1 ? [300, 700, 1110, 1400] : [700, 1110, 1400]) : [300, 700, 1110, 1510])) {
        windowSide(x, y + h * 0.53, zz, x === 0 ? 310 : 142, 154);
      }
      // A few compact AC units and external conduits keep the older street character.
      for (const x of [x1, x2]) {
        const face = x < 100 ? -20 : 20;
        const acZ = 700 + level * 90 + (level === 2 && x > 1339 ? 420 : 0);
        add(68, 38, 54, slabMat, x + face, y + h * 0.78, acZ);
        const pipeZ = zz => zz + (level === 2 && x > 1339 ? 420 : 0);
        add(12, h - 70, 12, latticeMat, x + face * 1.5, y + h / 2, pipeZ(240));
        for (const zz of [430, 1120]) add(8, 6, 28, latticeMat, x + face * 1.5, y + h * 0.3, pipeZ(zz));
      }
    }
    if(level>0){
      // Restrained dark brown stone joints tie the broad west elevation together.
      for(const yy of [y+28,y+h-26]) add(8,7,level===2?1510:1714,upperBand,-8,yy,level===2?755:857);
      for(const zz of [500,900,1600]) add(8,h-16,5,stoneJoint,-8,y+h/2,zz);
    }

    // The north lobby/stair stack, aligned to x=1142 centre and 394 cm width.
    const towerLeft = 945, towerRight = 1339, towerNorth = level === 0 ? -340 : -50;
    if (level > 0) {
      wallX(towerLeft, towerRight, towerNorth, y, h, 20, upperStairMat);
      wallZ(towerLeft, towerNorth, 0, y, h, 20, upperStairMat);
      wallZ(towerRight, towerNorth, 0, y, h, 20, upperStairMat);
      // Vertical stair windows and heavy side piers.
      for (const yy of [y + 62, y + 168, y + 274]) {
        add(94, 68, 8, glass, 1142, yy, towerNorth - 14);
        add(10, 82, 18, upperFrameMat, 1090, yy, towerNorth - 20); add(10, 82, 18, upperFrameMat, 1194, yy, towerNorth - 20);
        add(104, 9, 20, upperBand, 1142, yy + 39, towerNorth - 18);
      }
      add(42, h + 26, 26, upperBand, 965, y + h/2, towerNorth - 14);
      add(42, h + 26, 26, upperBand, 1319, y + h/2, towerNorth - 14);
    }
    if (level === 0) {
      // Pitched entrance pediment centered on the ground-floor lobby door.
      add(230, 18, 24, slabMat, 1084, y + h - 14, -372, -0.34);
      add(230, 18, 24, slabMat, 1200, y + h - 14, -372, 0.34);
      add(18, 72, 24, stairMat, 1142, y + h - 40, -372);
    }
    // Continuous cream horizontal string courses across the lower facade.
    if (level === 2) {
      bandX(0, 2042, 1515, top - 16, 34, 24);
      bandX(0, 1339, -5, top - 16, 34, 24); bandX(1339, 2042, 415, top - 16, 34, 24);
      bandZ(-5, 0, 1510, top - 16, 34, 24); bandZ(2047, 420, 1510, top - 16, 34, 24);
      bandZ(1339, 0, 420, top - 16, 34, 24);
    } else {
      bandX(x1, x2, z2 + 5, top - 16, 34, 24);
      bandX(x1, x2, z1 - 5, top - 16, 34, 24);
      bandZ(x1 - 5, z1, z2, top - 16, 34, 24);
      bandZ(x2 + 5, z1, z2, top - 16, 34, 24);
    }
    // Cut the core opening out of the surrounding floor plates.
    const plate = (a,b,c,d) => {
      const l=Math.max(a,945),r=Math.min(b,1339),n=Math.max(c,-50),s=Math.min(d,739);
      if(l>=r||n>=s){slab(a,b,c,d,top,14,slabMat);return;}
      if(a<l)slab(a,l,c,d,top,14,slabMat);
      if(r<b)slab(r,b,c,d,top,14,slabMat);
      if(c<n)slab(l,r,c,n,top,14,slabMat);
      if(s<d)slab(l,r,s,d,top,14,slabMat);
    };
    if (level > 0 && level < 2) slab(x1, x2, z2, z2 + 138, top, 10, slabMat);
    if (level === 2) { plate(0,1339,0,1510); plate(1339,2042,420,1510); }
    else plate(x1,x2,z1,z2);
  }

  // North-west courtyard street: planted green awning with folded valance and brackets.
  const awningGreen = makeMat('#536f58');
  add(550, 16, 220, awningGreen, 450, -744, -100, [0.11, 0, 0]);
  // Repeated scallops create a folded, wavy valance without high polygon count.
  for (let i = 0; i < 11; i++) add(50, 34, 12, awningGreen, 200 + i * 50, -782 + (i % 2) * 5, -205);
  add(500, 220, 12, shutterMat, 450, -900, -12); // north shop rolling shutter
  for (const x of [205, 695]) {
    add(10, 72, 10, latticeMat, x, -670, -54);
    add(12, 8, 120, slabMat, x, -710, -92);
  }
  // Courtyard lattice panels and narrow metal service pipes.
  for (const x of [40, 250, 2280, 2470]) {
    add(10, 180, 150, latticeMat, x, -910, -6);
    for (let yy = -990; yy < -825; yy += 28) add(12, 4, 158, latticeMat, x, yy, -6);
    add(10, 370, 10, latticeMat, x + 22, -820, -18);
  }

  // Batch all repeated box details by material to keep draw calls low.
  for (const [material, parts] of boxes) {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, parts.length);
    const dummy = new THREE.Object3D();
    parts.forEach(([w, h, d, x, y, z, angles], i) => {
      dummy.position.set(x, y, z); dummy.rotation.set(...angles); dummy.scale.set(w, h, d); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.renderOrder = material === glass ? 2 : 1;
    root.add(mesh);
  }
  const tile = createTowerTile(THREE);
  const walls = root.children.filter(o => o.material === brick || o.material === upperBrick)
    .map(o => [o, o.material]);
  const materials = [brick, upperBrick, slabMat, upperBand, glass, trim, stoneJoint, stairMat, upperStairMat, upperFrameMat, latticeMat, silverMat, awningGreen, shutterMat];
  let transparentState = true;
  let exteriorOverride = false;
  let coreFocus = false;
  const applyMaterialState = () => {
    const transparent = transparentState && !exteriorOverride;
    for (const [mesh, original] of walls) mesh.material = exteriorOverride && !coreFocus ? tile : original;
    for (const material of materials) {
      material.transparent = transparent;
      material.opacity = coreFocus ? (material === glass ? 0.02 : 0.035) : transparent ? (material === glass ? 0.22 : material === upperStairMat || material === stairMat ? 0.16 : 0.4) : 1;
      if(coreFocus){material.transparent=true;material.depthWrite=false;}
      material.depthWrite = !transparent;
      material.needsUpdate = true;
    }
    storefronts.userData.setTransparent(transparent);
    core.userData.setStairTransparent?.(transparent || coreFocus);
  };
  root.userData.setTransparent = enabled => { transparentState = !!enabled; applyMaterialState(); };
  root.userData.setExterior = on => {
    if (exteriorOverride === !!on) return;
    exteriorOverride = !!on;
    applyMaterialState();
  };
  root.userData.setView = view => {
    const {visible, exterior, solid} = lowerFloorView({...view, wasSolid:root.userData.solidExterior});
    root.userData.solidExterior = solid;
    root.userData.useWorldBase = !view.xr && !visible;
    if (!view.xr) root.visible = visible;
    root.userData.setExterior(exterior);
  };
  root.userData.setCoreFocus = on => { coreFocus=!!on; core.visible=true; if(!on)core.userData.setPlanView(false); storefronts.visible=!on; applyMaterialState(); };
  return root;
}

// Keep the scene copy for views that own their material or section state.
// The streamed shell supplies the base when the outdoor walk hides the home.
export function lowerFloorView({near, tower, overview, outside, interior, explicitGlass, x, y, z, targetY,
  world, street, journeyOutdoor, journeyInterior, coreFocus, xr, wasSolid}) {
  // A low orbit may be looking up from the street. A high orbit centred on
  // the apartment must keep its cutaway. Hysteresis prevents threshold chatter.
  const oblique = Math.hypot(x - 1021, z - 755) > Math.abs(y - targetY) * (wasSolid ? .92 : 1);
  const beyond = x < 0 || x > 2536 || z < -340 || z > 1714;
  const walk = !!(outside || journeyOutdoor);
  const solid = !!(!xr && !overview && !coreFocus && !journeyInterior && (walk ||
    (!interior && !explicitGlass && (tower || street || (world && beyond && (y < 0 || oblique))))));
  const exterior = solid || (!explicitGlass && (tower || (!overview && !interior && beyond && (oblique || !near))));
  return {visible: !outside && !!(near || tower || overview || explicitGlass || interior || solid), exterior, solid};
}

export function createTowerTile(THREE) {
  const wall = new THREE.MeshLambertMaterial({ color: '#c1a7af' });
  // World-space, low-cost 60 cm tile joints. The grid is evaluated per fragment, without a texture.
  wall.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacadeWorld;');
    shader.vertexShader = shader.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 localPos = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nlocalPos = instanceMatrix * localPos;\n#endif\nvec4 worldPos = modelMatrix * localPos;\nvFacadeWorld = worldPos.xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFacadeWorld;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      vec2 tileUv = vFacadeWorld.xz / 60.0;
      vec2 tileCell = abs(fract(tileUv) - 0.5);
      float tileJoint = 1.0 - smoothstep(0.465, 0.49, max(tileCell.x, tileCell.y));
      float tileVariation = 0.975 + 0.025 * fract(sin(dot(floor(tileUv), vec2(17.13, 41.71))) * 43758.5);
      diffuseColor.rgb *= mix(0.78, tileVariation, tileJoint);`);
  };
  wall.customProgramCacheKey = () => 'facade-60cm-pink-grey-tile-v2';
  return wall;
}
