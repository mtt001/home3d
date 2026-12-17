// Unindexed triangle batches only. Keep one draw per tile and the original
// vertex data. Spatially contiguous runs (a wall, curb or lane) often lie
// entirely outside the camera even when a 250 m tile touches the frustum.
export function clipStaticBatch(T,mesh){
  const g=mesh.geometry,p=g.attributes.position,step=192*3;
  if(!g.isBufferGeometry||!T.Frustum||g.index||mesh.isInstancedMesh||p.count<step*4)return mesh;
  const parts=[],v=new T.Vector3(),matrix=new T.Matrix4(),planes=new T.Frustum();
  for(let start=0;start<p.count;start+=step){
    const box=new T.Box3(),end=Math.min(start+step,p.count);
    for(let i=start;i<end;i++)box.expandByPoint(v.fromBufferAttribute(p,i));
    parts.push({box:box.expandByScalar(.05),start,end,show:true});
  }
  const data=p.count>=65535?new Uint32Array(p.count):new Uint16Array(p.count);
  for(let i=0;i<p.count;i++)data[i]=i;
  const index=new T.BufferAttribute(data,1).setUsage(T.DynamicDrawUsage);
  g.setIndex(index);
  // Collision/picking must see the complete mesh, even behind the camera.
  const raycast=mesh.raycast;
  mesh.raycast=function(ray,hits){
    const drawn=g.drawRange.count;
    g.setIndex(null);g.setDrawRange(0,Infinity);
    try{return raycast.call(this,ray,hits);}
    finally{g.setIndex(index);g.setDrawRange(0,drawn);}
  };
  const previous=mesh.onBeforeRender;
  let count=p.count;
  mesh.onBeforeRender=function(renderer,scene,camera,...args){
    g.setDrawRange(0,Infinity);
    previous?.call(this,renderer,scene,camera,...args);
    if(!g.drawRange.count)return; // existing distant facade LOD
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.matrixWorld);
    planes.setFromProjectionMatrix(matrix);
    let changed=false;
    for(const part of parts){
      const show=renderer?.xr?.isPresenting||planes.intersectsBox(part.box);
      if(show!==part.show){part.show=show;changed=true;}
    }
    if(changed){
      count=0;
      for(const part of parts)if(part.show){
        for(let i=part.start;i<part.end;i++)data[count++]=i;
      }
      index.needsUpdate=true;
    }
    g.setDrawRange(0,count);
  };
  return mesh;
}
