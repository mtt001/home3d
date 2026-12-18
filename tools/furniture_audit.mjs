// Preview only. Pass the live furniture groups before per-frame instancing.
// Coordinates in cm. Boxes are conservative for rotated and batched geometry.
export function captureFurniture(T,items,groups){
  return items.map(({id,name,category:cat,elev=0})=>{
    const group=groups.get(id),box=new T.Box3(),parts=[],v=new T.Vector3();
    group.updateWorldMatrix(true,true);
    group.traverse(o=>{
      if(!o.isMesh)return;
      const attr=o.geometry.attributes.position;
      for(let i=0;i<(o.isInstancedMesh?o.count:1);i++){
        const b=new T.Box3(),m=new T.Matrix4();
        if(o.isInstancedMesh)o.getMatrixAt(i,m);
        m.premultiply(o.matrixWorld);
        for(let k=0;k<attr.count;k++)b.expandByPoint(v.fromBufferAttribute(attr,k).applyMatrix4(m));
        box.union(b);
        parts.push([...b.min.toArray(),...b.max.toArray()]);
      }
    });
    if(!parts.length)throw new Error('Empty mesh: '+id);
    return {id,name,cat,elev,b:[...box.min.toArray(),...box.max.toArray()],parts};
  });
}

function depth(a,b){
  return Math.min(...[0,1,2].map(i=>Math.min(a[i+3],b[i+3])-Math.max(a[i],b[i])));
}
export function audit(items,threshold=1){
  const broad=[],pairs=[],raised=[];
  for(const [n,a] of items.entries()){
    if(a.b[1]>threshold)raised.push([a.id,a.b[1]]);
    for(const b of items.slice(n+1)){
      if(depth(a.b,b.b)<=threshold)continue;
      broad.push([a.id,b.id]);
      let max=0;
      for(const x of a.parts)for(const y of b.parts)max=Math.max(max,depth(x,y));
      if(max>threshold)pairs.push([a.id,b.id,max]);
    }
  }
  return {broad,pairs,raised};
}
