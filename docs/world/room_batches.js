// Second pass over baked per-item geometry. Keep the originals in the
// raycaster between draws. A seat fade or a material swap splits the batch.
export function roomBatches(T,parent,rooms,cx,cy){
  const bins=new Map(),groups=[],hidden=[];
  const frustum=new T.Frustum(),matrix=new T.Matrix4(),center=new T.Vector3();
  function contains({points}){
    const x=center.x+cx,y=center.z+cy;
    let inside=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++){
      const [a,b]=points[i],[c,d]=points[j];
      if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
    }
    return inside;
  }
  for(const m of parent.children){
    if(!m.userData.furniture||!m.userData.journeyOwner||m.material.transparent||m.geometry.index)continue;
    m.geometry.computeBoundingBox();
    m.geometry.boundingBox.getCenter(center);
    const room=rooms.findIndex(contains);
    if(room<0)continue;
    const key=[room,m.material.uuid,m.renderOrder,m.castShadow,m.receiveShadow,m.layers.mask].join('/');
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(m);
  }
  for(const items of bins.values()){
    if(items.length<2)continue;
    const first=items[0],geometry=new T.BufferGeometry();
    for(const [key,attr] of Object.entries(first.geometry.attributes)){
      const a=new Float32Array(items.reduce((n,m)=>n+m.geometry.attributes[key].array.length,0));
      let offset=0;
      for(const m of items){
        const src=m.geometry.attributes[key].array;
        a.set(src,offset);offset+=src.length;
      }
      geometry.setAttribute(key,new T.BufferAttribute(a,attr.itemSize));
    }
    geometry.computeBoundingBox();
    const merged=new T.Mesh(geometry,first.material);
    merged.visible=false;merged.castShadow=first.castShadow;merged.receiveShadow=first.receiveShadow;
    merged.renderOrder=first.renderOrder;merged.layers.mask=first.layers.mask;
    merged.raycast=()=>{};
    parent.add(merged);
    groups.push({merged,items,material:first.material});
  }
  function begin(camera,shadows){
    if(!parent.visible)return;
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(parent.matrixWorld);
    frustum.setFromProjectionMatrix(matrix);
    for(const {merged,items,material} of groups){
      if(merged.material!==material||material.transparent)continue;
      let intact=true;
      for(const m of items)if(!m.visible||m.material!==material||m.layers.mask!==merged.layers.mask){intact=false;break;}
      if(!intact)continue;
      for(const m of items){hidden.push(m);m.visible=false;}
      merged.visible=(shadows&&merged.castShadow)||frustum.intersectsBox(merged.geometry.boundingBox);
    }
  }
  function end(){
    for(const m of hidden)m.visible=true;
    hidden.length=0;
    for(const g of groups)g.merged.visible=false;
  }
  return {begin,end};
}
