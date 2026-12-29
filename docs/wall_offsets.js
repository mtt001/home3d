// Where two wall boxes share a face and are painted differently (the bedroom bay, the back balcony), the drawing
// flickered between the two colours. The named face wins; nothing is moved. Overlaps of one colour cannot be seen.
// The audit is tools/wall_faces.mjs.
export const wallOffsets = {
  wall28: {4: 1},
  wall20: {0: 1, 5: 1},
  wall21: {0: 1, 4: 1},
  header13: {0: 1, 5: 1},
  header14: {1: 1, 5: 1}
};

const materials = new WeakMap();
export function separateWallFaces(mesh,id){
  const faces=wallOffsets[id];
  if(!faces)return;
  const base=mesh.material;
  let cache=materials.get(base);
  if(!cache){cache=new Map();materials.set(base,cache);}
  mesh.material=Array.from({length:6},(_,i)=>{
    const rank=faces[i];
    if(!rank)return base;
    if(!cache.has(rank)){
      const mat=base.clone();
      mat.onBeforeCompile=base.onBeforeCompile;
      mat.customProgramCacheKey=base.customProgramCacheKey;
      mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-rank;
      cache.set(rank,mat);
    }
    return cache.get(rank);
  });
}

export function cloneWallMaterial(material){
  if(Array.isArray(material))return material.map(cloneWallMaterial);
  const copy=material.clone();
  copy.onBeforeCompile=material.onBeforeCompile;
  copy.customProgramCacheKey=material.customProgramCacheKey;
  return copy;
}

export function eachWallMaterial(material,fn){
  if(Array.isArray(material))material.forEach(fn);
  else fn(material,0);
}
