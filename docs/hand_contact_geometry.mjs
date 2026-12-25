export function inspect(T,root,sides){
  root.updateMatrixWorld(true);
  const mesh=root.getObjectByName('outfit-baked'),idx=mesh.geometry.index,parts=mesh.userData.parts;
  const v=()=>new T.Vector3(),cache=new Map();
  const point=i=>{
    if(!cache.has(i))cache.set(i,mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld));
    return cache.get(i);
  };
  function triangles(parts){
    const out=[];
    for(const p of parts)for(let k=p.indexStart;k<p.indexStart+p.indexCount;k+=3){
      const t=new T.Triangle(...[0,1,2].map(j=>point(idx.getX(k+j))));
      out.push({t,box:new T.Box3().setFromPoints([t.a,t.b,t.c])});
    }
    return out;
  }
  const cloth=triangles(parts.filter(p=>/continuous-trouser/.test(p.name)));
  const edges=new Map(),key=p=>p.toArray().map(n=>Math.round(n*1000)).join(',');
  for(const {t} of cloth)for(const [a,b] of [[t.a,t.b],[t.b,t.c],[t.c,t.a]]){
    const k=[key(a),key(b)].sort().join('|');edges.set(k,(edges.get(k)||0)+1);
  }
  const ray=new T.Ray(),hit=v(),dir=v(),near=v();
  function crosses(a,b,t){
    dir.subVectors(b,a);const len=dir.length();if(len<1e-8)return false;
    ray.set(a,dir.multiplyScalar(1/len));
    return !!ray.intersectTriangle(t.a,t.b,t.c,false,hit)&&hit.distanceTo(a)>1e-5&&hit.distanceTo(a)<len-1e-5;
  }
  const result={boundary:[...edges.values()].filter(n=>n===1).length,
    nonmanifold:[...edges.values()].filter(n=>n>2).length,hands:{}};
  for(const side of sides){
    const hand=triangles(parts.filter(p=>new RegExp('^outfit-(smooth-hand|hand-fingers|thumb|finger)-'+side+'(?:-|$)').test(p.name)));
    let crossings=0,min=Infinity;
    for(const {t,box} of hand){
      // Vertex distances are measured on the actual skinned surface.
      for(const p of [t.a,t.b,t.c]){
        let best=Infinity;
        for(const c of cloth){
          if(c.box.distanceToPoint(p)>=best)continue;
          best=Math.min(best,c.t.closestPointToPoint(p,near).distanceTo(p));
        }
        min=Math.min(min,best);
      }
      for(const c of cloth){
        if(!box.intersectsBox(c.box))continue;
        if([[t.a,t.b],[t.b,t.c],[t.c,t.a]].some(([a,b])=>crosses(a,b,c.t))||
          [[c.t.a,c.t.b],[c.t.b,c.t.c],[c.t.c,c.t.a]].some(([a,b])=>crosses(a,b,t)))crossings++;
      }
    }
    result.hands[side]={crossings,min};
  }
  return result;
}
