// Deck ramps for the outdoor walk. The footbridges are drawn as raised decks (about 1.2 m above the bank, with a
// vertical lip at each end) and the walk height follows the deck exactly, so the owner and the dogs popped 1 m up in a
// single frame on stepping on and off. This adds a small lift on top of the ground height along the walked path: at a
// ledge (a jump of more than LEDGE between neighbouring samples) the height climbs or falls on a ramp of RAMP_SLOPE
// per metre that ends exactly at the lip, so the owner mounts the deck on a short ramp that starts before the lip.
// Stair treads (15 cm) are never ledges and stay as they are.
// Everything is world metres; lift(x,z) is a pure function of the position (the ramp is the highest of
// `lip height - slope * distance` over the ramp samples near the point, never below the ground), so seeks, the way
// back and the dogs beside the owner all agree and the height stays continuous.
export const RAMP_SLOPE=1,SPACING=.05,LEDGE=.3,REACH=2.5;
export function createDeckLift(path,ground){
  const zero=()=>0;
  if(!Array.isArray(path)||path.length<2||typeof ground!=='function')return zero;
  const xs=[],zs=[],raw=[];
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(len/SPACING));
    for(let k=i===1?0:1;k<=n;k++){
      const x=a[0]+(b[0]-a[0])*k/n,z=a[1]+(b[1]-a[1])*k/n;
      xs.push(x);zs.push(z);raw.push(ground(x,z));
    }
  }
  const n=raw.length,ds=[0],ramp=new Array(n).fill(-Infinity);
  for(let i=1;i<n;i++)ds.push(Math.hypot(xs[i]-xs[i-1],zs[i]-zs[i-1]));
  for(let k=1;k<n;k++){
    const jump=raw[k]-raw[k-1];
    if(Math.abs(jump)<=LEDGE)continue;
    // An isolated discontinuity only: a very steep but continuous slope changes by about as much on both sides.
    if(Math.abs(raw[k-1]-(raw[k-2]??raw[k-1]))>Math.abs(jump)/2||Math.abs((raw[k+1]??raw[k])-raw[k])>Math.abs(jump)/2)continue;
    if(jump>0){ // rise: the ramp ends at the lip, on the low side
      for(let i=k-1,d=0;i>=0;i--){
        d+=ds[i+1];const v=raw[k]-RAMP_SLOPE*d;
        if(v<=raw[i])break;ramp[i]=Math.max(ramp[i],v);
      }
    }else{ // drop: the ramp starts at the lip height and falls away on the low side
      for(let i=k,d=0;i<n;i++){
        if(i>k)d+=ds[i];const v=raw[k-1]-RAMP_SLOPE*d;
        if(v<=raw[i])break;ramp[i]=Math.max(ramp[i],v);
      }
    }
  }
  const cell=3,grid=new Map();
  for(let i=0;i<n;i++){
    if(ramp[i]===-Infinity)continue;
    const key=Math.floor(xs[i]/cell)*65536+Math.floor(zs[i]/cell);
    (grid.get(key)??grid.set(key,[]).get(key)).push(i);
  }
  if(!grid.size)return zero;
  return (x,z)=>{
    const u=Math.floor(x/cell),v=Math.floor(z/cell);
    let top=-Infinity;
    // Asked many times a frame (the eased floor): no key strings or fallback arrays.
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const near=grid.get((u+a)*65536+v+b);
      if(near)for(let k=0;k<near.length;k++){
        const i=near[k],d=Math.hypot(xs[i]-x,zs[i]-z);
        if(d<=REACH)top=Math.max(top,ramp[i]-RAMP_SLOPE*d);
      }
    }
    return top===-Infinity?0:Math.max(0,top-ground(x,z));
  };
}
