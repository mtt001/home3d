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
  if(!cache.has(1)){
    const mat=base.clone();
    mat.onBeforeCompile=base.onBeforeCompile;mat.customProgramCacheKey=base.customProgramCacheKey;
    mat.polygonOffset=true;mat.polygonOffsetFactor=-1;mat.polygonOffsetUnits=-1;
    cache.set(1,mat);
  }
  // Two draws, not six: the plain faces first, the ones in front last.
  const box=mesh.geometry=mesh.geometry.clone(), index=box.index.array, plain=[], front=[];
  for(let i=0;i<index.length;i++)(faces[i/6|0]?front:plain).push(index[i]);
  index.set([...plain,...front]);
  box.clearGroups();box.addGroup(0,plain.length,0);box.addGroup(plain.length,front.length,1);
  mesh.material=[base,cache.get(1)];
}

// A mesh's own copy, for fading. A material's clone() leaves the shader hooks behind, and the outer walls
// have always been drawn that way; finish(from,to) puts back what a copy must keep (the tiles).
export function cloneWallMaterial(material,finish){
  if(Array.isArray(material))return material.map((m,i)=>{
    const copy=m.clone();finish?.(material[0],copy);return copy;
  });
  const copy=material.clone();finish?.(material,copy);return copy;
}

export function eachWallMaterial(material,fn){
  if(Array.isArray(material))material.forEach(fn);
  else fn(material,0);
}
