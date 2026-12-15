// Shared by the offline generator and the full-world recovery path.
export const TILE_SIZE=250;
export const STREAM_VERSION=1;
export const tileKey=(x,z)=>Math.floor(x/TILE_SIZE)+','+Math.floor(z/TILE_SIZE);

function bounds(points){
  return points.reduce(([l,t,r,b],[x,z])=>[
    Math.min(l,x),Math.min(t,z),Math.max(r,x),Math.max(b,z)
  ],[Infinity,Infinity,-Infinity,-Infinity]);
}
function center(points){
  const [l,t,r,b]=bounds(points);
  return [(l+r)/2,(t+b)/2];
}
export function partitionWorld(world){
  const tiles=new Map();
  function add(kind,item,points,anchor){
    if(!points.length)return;
    const [x,z]=anchor||center(points),key=tileKey(x,z);
    if(!tiles.has(key)){
      const [i,j]=key.split(',').map(Number);
      tiles.set(key,{key,bounds:[i*TILE_SIZE,j*TILE_SIZE,(i+1)*TILE_SIZE,(j+1)*TILE_SIZE],
        data:{buildings:[],trees:[],details:{points:[],lines:[],derived:[]},refs:[]}});
    }
    const tile=tiles.get(key),[l,t,r,b]=bounds(points);
    tile.bounds=[Math.min(tile.bounds[0],l),Math.min(tile.bounds[1],t),
      Math.max(tile.bounds[2],r),Math.max(tile.bounds[3],b)];
    if(kind==='trees'||kind==='buildings')tile.data[kind].push(item);
    else tile.data.details[kind].push(item);
  }
  for(const b of world.buildings)add('buildings',b,b.p);
  for(const group of world.tree_groups)for(const p of group.points)add('trees',p,[p]);
  for(const kind of ['points','derived'])for(const p of world.details[kind]){
    const pos=p.placement||p.p;
    add(kind,p,[pos],pos);
  }
  for(const line of world.details.lines)add('lines',line,line.p);
  const points=new Map(world.details.points.map(p=>[p.id,p]));
  for(const tile of tiles.values()){
    const local=new Set(tile.data.details.points.map(p=>p.id));
    for(const p of tile.data.details.derived){
      if(!p.ref||local.has(p.ref))continue;
      const ref=points.get(p.ref);
      if(!ref)throw Error('Missing detail reference '+p.ref);
      // References supply sign metadata without creating a second instance.
      tile.data.refs.push({id:ref.id,class:ref.class,osm_id:ref.osm_id});
      local.add(ref.id);
    }
  }
  return tiles;
}
export function globalWorld(world){
  const {buildings,tree_groups,details,...base}=world;
  // Source-only route annotations and sampled road elevations are unused by
  // rendering, route selection, the map and collision checks.
  const routes=base.routes.map(({name,color,total,p,wps})=>({name,color,total,p,wps}));
  const roads=base.roads.map(({id,p,w,k,n,br})=>({id,p,w,k,n,br}));
  return {...base,routes,roads,buildings:buildings.map(({p})=>({p}))};
}
