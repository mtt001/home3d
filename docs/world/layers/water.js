// The walking scene uses a fixed lake level and a small offset for other water.
export const waterLevel=w=>w.n==='大湖'?15.6:w.e+.25;

function inside(x,z,p) {
  let hit=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}

function edgeDistance(x,z,[a,b],[c,d]) {
  const dx=c-a,dz=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a-t*dx,z-b-t*dz);
}

function bounds(p) {
  return p.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(b,z)],
    [Infinity,Infinity,-Infinity,-Infinity]);
}

// Copy the DEM before terrain context creation. Flatten all vertices in
// shoreline-touching triangles, matching the walking scene's water treatment.
export function waterTerrainGrid(data) {
  const source=data.grid,g={...source,h:source.h.slice()};
  for(const w of data.water){
    const [l,t,r,b]=bounds(w.p),margin=g.step*Math.SQRT2;
    const level=waterLevel(w)-.06;
    for(let j=0;j<g.nz;j++)for(let i=0;i<g.nx;i++){
      const x=g.x0+i*g.step,z=g.z0+j*g.step;
      if(x<l-margin||x>r+margin||z<t-margin||z>b+margin)continue;
      if(inside(x,z,w.p)||w.p.some((p,k)=>edgeDistance(x,z,p,w.p[(k+1)%w.p.length])<=margin))
        g.h[j*g.nx+i]=level;
    }
  }
  return g;
}

export function waterLayer() {
  return {
    id:'water',minDist:0,maxDist:900,
    region:context=>context.data.water.map((w,i)=>({key:String(i),bounds:bounds(w.p),water:w})),
    build({THREE:T},tile) {
      const w=tile.water;
      const shape=new T.Shape(w.p.map(([x,z])=>new T.Vector2(x,-z)));
      const geometry=new T.ShapeGeometry(shape).rotateX(-Math.PI/2);
      const material=new T.MeshPhongMaterial({
        color:w.n.includes('游泳池')?0x41d7e9:0x368ea5,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
        shininess:72,specular:0x97d4d9,side:T.DoubleSide
      });
      const mesh=new T.Mesh(geometry,material);
      mesh.position.y=waterLevel(w);
      return mesh;
    },
    dispose(mesh){mesh.geometry.dispose();mesh.material.dispose();}
  };
}
