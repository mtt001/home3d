// Close the small residual gap in the transported lid field, then keep the lids in front of the globe.
// Work in the fully closed pose. The spatial grid limits tests to nearby eye triangles.
export function closeLids(g){
  const {position:p,aBlink:b,aDetail:d,aZone:zone}=g.attributes,ix=g.index.array;
  const smooth=(a,c,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(c-a)));return t*t*(3-2*t)};
  for(let i=0;i<p.count;i++){
    if(d.getW(i)>.5&&p.getZ(i)>.32&&Math.abs(Math.abs(d.getX(i))-.176)<.08&&Math.abs(d.getY(i)-.127)<.045&&b.getY(i)<0){
      b.setY(i,b.getY(i)-.0075* smooth(.05,.45,zone.getX(i)));
    }
  }
  const cell=.005,key=(x,y)=>x+','+y,smile=g.attributes.aSmile;
  for(const expression of [.60,.83,.95,1.3]){
    const grid=new Map(),point=i=>{
      const w=expression*(1-.05*Math.max(-1,Math.min(1,p.getX(i)/.05)));
      return [p.getX(i)+b.getX(i)+smile.getX(i)*w,p.getY(i)+b.getY(i)+smile.getY(i)*w,
        p.getZ(i)+b.getZ(i)+smile.getZ(i)*w];
    };
    for(let t=0;t<g.userData.levels.near[1];t+=3){
      const ids=[ix[t],ix[t+1],ix[t+2]];
      if(!ids.every(i=>d.getW(i)<-1.5))continue;
      const v=ids.map(point),xs=v.map(a=>a[0]),ys=v.map(a=>a[1]);
      for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++)
        for(let y=Math.floor(Math.min(...ys)/cell);y<=Math.floor(Math.max(...ys)/cell);y++){
          const k=key(x,y);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(v);
        }
    }
    for(let i=0;i<p.count;i++){
      if(d.getW(i)<=.5||p.getZ(i)<.32||Math.abs(Math.abs(d.getX(i))-.176)>.08||Math.abs(d.getY(i)-.127)>.045)continue;
      const [x,y,z]=point(i),tris=grid.get(key(Math.floor(x/cell),Math.floor(y/cell)))||[];
      let front=-Infinity;
      for(const [a,c,e] of tris){
        const ux=c[0]-a[0],uy=c[1]-a[1],vx=e[0]-a[0],vy=e[1]-a[1],det=ux*vy-uy*vx;
        if(Math.abs(det)<1e-12)continue;
        const s=((x-a[0])*vy-(y-a[1])*vx)/det,t=(ux*(y-a[1])-uy*(x-a[0]))/det;
        if(s>=0&&t>=0&&s+t<=1)front=Math.max(front,a[2]+s*(c[2]-a[2])+t*(e[2]-a[2]));
      }
      if(front>z-.006)b.setZ(i,b.getZ(i)+Math.max(0,front-z+.004));
    }
  }
}
