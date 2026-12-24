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

// The bathroom and balcony share a partition. The north wall even spans
// both finishes on the same face. Classify each surface point, not the wall.
export function createWallTileMaterials(T,base,rooms,cx=0,cy=0){
  if(!base?.clone||!T?.Vector4)return null;
  const limits=name=>{
    const pts=rooms.find(r=>r.name===name)?.points;
    if(pts?.length!==4)return null;
    const x=pts.map(p=>p[0]-cx),z=pts.map(p=>p[1]-cy);
    if(new Set(x).size!==2||new Set(z).size!==2)return null;
    return new T.Vector4(Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z));
  };
  const bath=limits('浴廁'),balcony=limits('後陽台');
  if(!bath||!balcony)return null;
  const finishes=new Map();
  function decorate(source){
    const material=source.clone();
    material.onBeforeCompile=(shader,renderer)=>{
      source.onBeforeCompile?.call(source,shader,renderer);
      shader.uniforms.tileBath={value:bath};
      shader.uniforms.tileBalcony={value:balcony};
      const vars='\nvarying vec3 vTileWorld;\nvarying vec3 vTileNormal;\n';
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>'+vars)
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vTileWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
          vTileNormal=normalize(mat3(modelMatrix)*objectNormal);`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>'+vars+`
        uniform vec4 tileBath, tileBalcony;
        bool insideTileRoom(vec2 p,vec4 box){
          return all(greaterThanEqual(p,box.xy)) && all(lessThanEqual(p,box.zw));
        }`).replace('#include <color_fragment>',`#include <color_fragment>
        {
          vec2 sampleAt=vTileWorld.xz+vTileNormal.xz*0.5;
          bool bathFace=insideTileRoom(sampleAt,tileBath);
          if(abs(vTileNormal.y)<0.1 && (bathFace||insideTileRoom(sampleAt,tileBalcony))){
            float along=abs(vTileNormal.x)>abs(vTileNormal.z)?vTileWorld.z:vTileWorld.x;
            vec2 cell=vec2(along,vTileWorld.y)/(bathFace?20.0:13.0);
            vec2 edge=abs(fract(cell+0.5)-0.5);
            float gap=1.0-smoothstep(0.003,0.016,min(edge.x,edge.y));
            vec3 tile=bathFace?vec3(0.94,0.95,0.93):vec3(0.48,0.30,0.19);
            if(bathFace && abs(vTileWorld.y-102.0)<10.0)
              tile=abs(vTileWorld.y-102.0)<8.0?vec3(0.065):vec3(1.0);
            diffuseColor.rgb*=mix(tile,bathFace?vec3(0.68):vec3(0.26,0.18,0.12),gap);
          }
        }`);
    };
    material.customProgramCacheKey=()=>source.customProgramCacheKey()+'-room-face-tiles-v2';
    return material;
  }
  // Exclude these few walls from static batching: their shader uses modelMatrix.
  const keepLocalTransform=()=>{};
  return {
    forWall(wall,source=base){
      if(!wallRoomSide(wall,rooms))return null;
      if(!finishes.has(source))finishes.set(source,decorate(source));
      return {material:finishes.get(source),keepLocalTransform};
    },
    copyFinish(from,to){
      if(![...finishes.values()].includes(from))return;
      to.onBeforeCompile=from.onBeforeCompile;
      to.customProgramCacheKey=from.customProgramCacheKey;
    }
  };
}
