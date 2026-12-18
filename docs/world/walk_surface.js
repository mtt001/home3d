// World metres. Index the drawn top faces, not the risers or terrain below.
// Tie lifetime to streamed tiles and keep paw queries local to a 2 m cell.
const grids=new WeakMap();
const key=(x,z)=>Math.floor(x/2)*65536+Math.floor(z/2);
export function register(context,group,tops){
  if(!tops.length)return;
  let grid=grids.get(context);
  if(!grid)grids.set(context,grid=new Map());
  const touched=new Set();
  for(const face of tops){
    const xs=face.map(p=>p[0]),zs=face.map(p=>p[2]);
    for(let i=Math.floor((Math.min(...xs)-.02)/2);i<=Math.floor((Math.max(...xs)+.02)/2);i++)
      for(let j=Math.floor((Math.min(...zs)-.02)/2);j<=Math.floor((Math.max(...zs)+.02)/2);j++){
        const id=key(i*2,j*2);
        if(!grid.has(id))grid.set(id,new Set());
        grid.get(id).add(face);touched.add(id);
      }
  }
  group.userData.unregisterTreads=()=>{
    for(const id of touched){
      const cell=grid.get(id);
      if(!cell)continue;
      for(const face of tops)cell.delete(face);
      if(!cell.size)grid.delete(id);
    }
  };
}
export function surface(context,x,z,base){
  const faces=grids.get(context)?.get(key(x,z));
  if(!faces)return base;
  for(const face of faces){
    let pos=false,neg=false;
    for(let i=0;i<4;i++){
      const a=face[i],b=face[(i+1)%4],dx=b[0]-a[0],dz=b[2]-a[2];
      const cross=dx*(z-a[2])-dz*(x-a[0]),gap=.018*Math.hypot(dx,dz);
      if(cross>gap)pos=true;
      if(cross< -gap)neg=true;
      if(pos&&neg)break;
    }
    if(!(pos&&neg))base=Math.max(base,face[0][1]);
  }
  return base;
}
