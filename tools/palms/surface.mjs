// Closest point on the skinned trouser surface, for offline contact evidence.
export function trouserSurface(avatar,T){
 const mesh=avatar.root.getObjectByName('outfit-baked'),g=mesh.geometry,index=g.index;
 const parts=mesh.userData.parts.filter(p=>/continuous-trouser/.test(p.name));
 const V=()=>new T.Vector3(),vertices=Array.from({length:g.attributes.position.count},V);
 const ids=[],tris=[];
 for(const p of parts){
  for(let j=p.vertexStart;j<p.vertexStart+p.vertexCount;j++)ids.push(j);
  for(let j=p.indexStart;j<p.indexStart+p.indexCount;j+=3)tris.push([index.getX(j),index.getX(j+1),index.getX(j+2)]);
 }
 const tri=new T.Triangle(),point=V(),normal=V(),delta=V();
 return {
  update(){
   for(const j of ids)mesh.getVertexPosition(j,vertices[j]).applyMatrix4(mesh.matrixWorld);
  },
  closest(p,out){
   let best=Infinity,sign=1;
   for(const [a,b,c] of tris){
    tri.set(vertices[a],vertices[b],vertices[c]).closestPointToPoint(p,point);
    const dist=point.distanceToSquared(p);
    if(dist<best){
     best=dist;out.copy(point);tri.getNormal(normal);
     sign=Math.sign(delta.copy(p).sub(point).dot(normal))||1;
    }
   }
   return sign*Math.sqrt(best);
  }
 };
}
