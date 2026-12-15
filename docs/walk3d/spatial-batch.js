// Partition untextured triangles as they are emitted. A triangle belongs to
// exactly one tile, even when it crosses a tile boundary.
export class SpatialBatch {
  constructor(Batch,size=250){
    this.Batch=Batch;
    this.size=size;
    this.tiles=new Map();
  }
  tri(a,b,c,color){
    const x=Math.floor((a[0]+b[0]+c[0])/(3*this.size));
    const z=Math.floor((a[2]+b[2]+c[2])/(3*this.size));
    const key=x+','+z;
    let batch=this.tiles.get(key);
    if(!batch){batch=new this.Batch();this.tiles.set(key,batch);}
    batch.tri(a,b,c,color);
  }
  quad(a,b,c,d,color){
    this.tri(a,b,c,color);
    this.tri(a,c,d,color);
  }
  finish(opts={}){
    const objects=[];
    let material;
    for(const batch of this.tiles.values()){
      const obj=batch.finish(opts,material);
      material=obj.material;
      // Actual vertex bounds include triangles extending beyond their tile.
      obj.geometry.computeBoundingSphere();
      objects.push(obj);
    }
    this.tiles.clear();
    return objects;
  }
}

// Fog depth in Three.js is camera-space Z. Subtracting the sphere radius
// makes this conservative even at the edge of the view and during fast moves.
// Three.js independently tests each mesh's bounding sphere against the frustum.
export function updateSpatialVisibility(objects,camera,fogFar){
  const e=camera.matrixWorldInverse.elements;
  for(const obj of objects){
    const sphere=obj.geometry.boundingSphere,c=sphere.center;
    const depth=-(e[2]*c.x+e[6]*c.y+e[10]*c.z+e[14]);
    obj.visible=depth-sphere.radius<=fogFar;
  }
}
