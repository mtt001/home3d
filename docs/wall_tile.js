/** Procedural ceramic finishes for the room-facing side of existing wall boxes. */
export function roomAt(rooms, x, z) {
  for (const room of rooms ?? []) {
    const points = room?.points;
    if (!Array.isArray(points) || points.length < 3) continue;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, zi] = points[i], [xj, zj] = points[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return room.name;
  }
  return null;
}

export function wallRoomSide(wall, rooms) {
  const dx = wall.x1 - wall.x0, dz = wall.y1 - wall.y0, length = Math.hypot(dx, dz);
  if (!(length > 0) || !Number.isFinite(wall.t)) return null;
  const nx = -dz / length, nz = dx / length;
  const x = (wall.x0 + wall.x1) / 2, z = (wall.y0 + wall.y1) / 2;
  const offset = wall.t / 2 + 2;
  const plus = roomAt(rooms, x + nx * offset, z + nz * offset);
  const minus = roomAt(rooms, x - nx * offset, z - nz * offset);
  if (plus === minus) return null;
  const target = plus === '浴廁' || plus === '後陽台' ? plus :
    minus === '浴廁' || minus === '後陽台' ? minus : null;
  if (!target) return null;
  // BoxGeometry material groups are +X, -X, +Y, -Y, +Z, -Z.
  return { room: target, face: plus === target ? 4 : 5 };
}

function installTileShader(THREE, material, kind) {
  if (!material || typeof material.onBeforeCompile !== 'function') return null;
  const tileFace = { value: new THREE.Vector3() };
  material.userData ??= {};
  material.userData.wallTileFace = tileFace;
  const tileSize = kind === 'bath' ? 20 : 13;
  const grout = kind === 'bath' ? 'vec3(0.70, 0.72, 0.71)' : 'vec3(0.31, 0.20, 0.13)';
  const tile = kind === 'bath' ? 'vec3(0.94, 0.95, 0.93)' : 'vec3(0.48, 0.30, 0.19)';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vTileWorld;\nvarying vec3 vTileNormal;'
    ).replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvec4 tileWorld = modelMatrix * vec4(transformed, 1.0);\nvTileWorld = tileWorld.xyz;\nvTileNormal = normalize(mat3(modelMatrix) * objectNormal);'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vTileWorld;\nvarying vec3 vTileNormal;\nuniform vec3 uTileFace;'
    ).replace(
      '#include <color_fragment>',
      `#include <color_fragment>
if (dot(normalize(vTileNormal), normalize(uTileFace)) > 0.9) {
float tileAlong = abs(vTileNormal.x) > abs(vTileNormal.z) ? vTileWorld.z : vTileWorld.x;
vec2 tileCell = vec2(tileAlong, vTileWorld.y) / ${tileSize.toFixed(1)};
vec2 tileEdge = min(fract(tileCell), 1.0 - fract(tileCell));
float tileGrout = 1.0 - smoothstep(0.035, 0.075, min(tileEdge.x, tileEdge.y));
vec3 tileColor = mix(${tile}, ${grout}, tileGrout);
${kind === 'bath' ? `
float band = smoothstep(91.0, 93.0, vTileWorld.y) * (1.0 - smoothstep(111.0, 113.0, vTileWorld.y));
float bandLine = smoothstep(90.0, 91.0, vTileWorld.y) * (1.0 - smoothstep(92.0, 93.0, vTileWorld.y))
  + smoothstep(111.0, 112.0, vTileWorld.y) * (1.0 - smoothstep(113.0, 114.0, vTileWorld.y));
tileColor = mix(tileColor, vec3(0.12), band);
tileColor = mix(tileColor, vec3(0.94), bandLine);` : ''}
diffuseColor.rgb *= tileColor;`
      + '\n}'
    );
    shader.uniforms.uTileFace = tileFace;
  };
  material.customProgramCacheKey = () => `home-wall-tile-${kind}-v1`;
  material.needsUpdate = true;
  return material;
}

export function createWallTileMaterials(THREE, baseMaterial, rooms) {
  if (!THREE?.MeshLambertMaterial || !baseMaterial?.clone) return null;
  if (typeof THREE.Vector3 !== 'function') return null;
  const bath = installTileShader(THREE, baseMaterial.clone(), 'bath');
  const balcony = installTileShader(THREE, baseMaterial.clone(), 'balcony');
  if (!bath || !balcony) return null;
  return {
    forWall(wall) {
      const side = wallRoomSide(wall, rooms);
      if (!side) return null;
      const dx = wall.x1 - wall.x0, dz = wall.y1 - wall.y0, length = Math.hypot(dx, dz);
      const sign = side.face === 4 ? 1 : -1;
      return {
        material: side.room === '浴廁' ? bath : balcony,
        normal: { x: sign * -dz / length, y: 0, z: sign * dx / length }
      };
    }
  };
}
