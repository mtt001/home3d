// Face priorities from the wall-box audit (tools/wall_faces.mjs).
export const wallOffsets = {
  "wall0": {
    "2": 1
  },
  "wall2": {
    "1": 3,
    "2": 3,
    "4": 3
  },
  "wall1": {
    "2": 2
  },
  "wall13": {
    "2": 14
  },
  "wall3": {
    "0": 4,
    "2": 4,
    "4": 4
  },
  "wall5": {
    "2": 6
  },
  "wall6": {
    "2": 7
  },
  "wall7": {
    "2": 8,
    "4": 8
  },
  "wall22": {
    "0": 23,
    "2": 23
  },
  "wall8": {
    "2": 9
  },
  "wall28": {
    "2": 29,
    "4": 29
  },
  "wall29": {
    "2": 30
  },
  "wall9": {
    "0": 10,
    "2": 10
  },
  "wall10": {
    "1": 11,
    "2": 11,
    "4": 11
  },
  "wall26": {
    "2": 27,
    "4": 27
  },
  "wall11": {
    "0": 12,
    "2": 12,
    "5": 12
  },
  "wall12": {
    "1": 13,
    "2": 13,
    "5": 13
  },
  "wall27": {
    "2": 28
  },
  "wall14": {
    "0": 15,
    "2": 15
  },
  "wall15": {
    "0": 16,
    "2": 16,
    "4": 16
  },
  "wall20": {
    "0": 21,
    "5": 21
  },
  "header13": {
    "0": 40,
    "2": 40,
    "5": 40
  },
  "wall16": {
    "1": 17,
    "2": 17,
    "4": 17
  },
  "wall21": {
    "0": 22,
    "4": 22
  },
  "header14": {
    "1": 41,
    "2": 41,
    "5": 41
  },
  "wall18": {
    "2": 19
  },
  "pier15": {
    "2": 42
  },
  "wall24": {
    "2": 25
  }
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
