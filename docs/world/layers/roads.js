import {clipStaticBatch} from './clip_static.js';
import {buildRoadGeometry,emitBeam} from '../../walk3d/road-geometry.js';
import {disposeGeometry} from '../world.js';
import {pavementLayer} from './pavement.js';

// Subtract a triangle in the horizontal plane, interpolating height on each
// edge. The remaining convex pieces retain the original terrain surface.
const cross=(a,b,p)=>(b[0]-a[0])*(p[2]-a[2])-(b[2]-a[2])*(p[0]-a[0]);
const area=p=>Math.abs(p.reduce((v,a,i)=>{const b=p[(i+1)%p.length];return v+a[0]*b[2]-b[0]*a[2];},0))/2;
function subtract(poly,cut){
  const sign=Math.sign(cross(cut[0],cut[1],cut[2]));
  if(!sign)return [poly];
  let inside=poly;const out=[];
  for(let i=0;i<3&&inside.length>=3;i++){
    const a=cut[i],b=cut[(i+1)%3],yes=[],no=[];
    for(let j=0;j<inside.length;j++){
      const p=inside[j],q=inside[(j+1)%inside.length];
      const d=sign*cross(a,b,p),e=sign*cross(a,b,q);
      (d>=0?yes:no).push(p);
      if((d>=0)!==(e>=0)){
        const t=d/(d-e),v=p.map((x,k)=>x+(q[k]-x)*t);
        yes.push(v);no.push(v);
      }
    }
    if(no.length>=3&&area(no)>1e-8)out.push(no);
    inside=yes;
  }
  return out;
}

// Resolve nearby asphalt and corner discs together before spatial batching.
// Bridges and steps retain their original geometry and elevations.
export function prepareHomeRoads(roads,ground,anchor,transform){
  const parts=[];const far=[];
  const near=(a,b)=>Math.hypot((a[0]+b[0])/2-anchor[0],(a[1]+b[1])/2-anchor[1])<140;
  for(const rd of roads){
    let part=null,other=null;
    for(let i=1;i<rd.p.length;i++){
      const a=rd.p[i-1],b=rd.p[i];
      const local=near(a,b)&&!rd.br&&rd.k!=='steps'&&!['錦帶橋','九曲橋'].includes(rd.n);
      if(local){
        if(!part){part={...rd,p:[a]};parts.push(part);}part.p.push(b);other=null;
      }else{
        if(!other){other={...rd,p:[a]};far.push(other);}other.p.push(b);part=null;
      }
    }
  }
  const cells=new Map(),tiles=new Map(),cell=5;
  function keys(poly){
    const xs=poly.map(p=>p[0]),zs=poly.map(p=>p[2]),out=[];
    for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++)
      for(let z=Math.floor(Math.min(...zs)/cell);z<=Math.floor(Math.max(...zs)/cell);z++)out.push(x+','+z);
    return out;
  }
  function emit(poly,color){
    for(let i=1;i<poly.length-1;i++){
      const tri=[poly[0],poly[i],poly[i+1]];
      if(area(tri)<1e-8)continue;
      const x=tri.reduce((n,p)=>n+p[0],0)/3,z=tri.reduce((n,p)=>n+p[2],0)/3;
      const key=Math.floor(x/250)+','+Math.floor(z/250);
      if(!tiles.has(key))tiles.set(key,[]);
      tiles.get(key).push([tri,color]);
    }
  }
  function triangle(a,b,c,color){
    const tri=[a,b,c];
    // Road markings sit above the pavement and do not occlude asphalt.
    if(color===0xffdb80){emit(tri,color);return;}
    if(area(tri)<1e-8)return;
    const ks=keys(tri),candidates=new Set();
    for(const key of ks)for(const cut of cells.get(key)??[])candidates.add(cut);
    let pieces=[tri];
    for(const cut of candidates){
      pieces=pieces.flatMap(p=>subtract(p,cut));
      if(!pieces.length)break;
    }
    for(const piece of pieces)emit(piece,color);
    for(const key of ks){if(!cells.has(key))cells.set(key,[]);cells.get(key).push(tri);}
  }
  const batch={tri:triangle,quad(a,b,c,d,col){triangle(a,b,c,col);triangle(a,c,d,col);}};
  for(const rd of parts.sort((a,b)=>b.w-a.w))
    buildRoadGeometry({roads:[rd]},{streets:batch,paths:batch,surfaces:[],ground,
      beam:(a,b,w,h,c)=>emitBeam(batch,a,b,w,h,c)});
  // site.js puts the standalone asphalt 1 cm below the parcel. In world
  // mode the DEM hides it. Join the north curb to the mapped carriageway
  // without moving the route, raising the paint or covering the garage grate.
  const north=parts.find(r=>r.id==='road:420466834');
  if(north && transform?.planToWorld){
    const [left,curb]=transform.planToWorld(-358,-2756);
    const [right,paint]=transform.planToWorld(2546,-2810);
    const section=x=>{
      const i=north.p.findIndex(([u],j)=>j>0 && north.p[j-1][0]<=x && u>=x);
      if(i<1)return null;
      const [a,b]=north.p[i-1],[c,d]=north.p[i];
      const slope=(d-b)/(c-a);
      const edge=b+slope*(x-a)+north.w/2*Math.hypot(1,slope);
      if(edge>=paint)return null;
      const point=(z,lift)=>[x,ground(x,z)+lift,z];
      return [point(edge,.11),point(paint,.008),point(curb,.008)];
    };
    // The normal asphalt batch also receives the walk's wet-road shader.
    let prev=section(left);
    const n=Math.ceil((right-left)/2);
    for(let i=1;i<=n;i++){
      const next=section(left+(right-left)*i/n);
      if(prev && next)for(let j=0;j<2;j++)
        batch.quad(prev[j],prev[j+1],next[j+1],next[j],0x858989);
      prev=next;
    }
  }
  return {far,tiles};
}

// Flat per-triangle normals made the carriageway band in tone wherever neighbouring triangles tilt a little
// (HOME3D-FRONT-EYE-2). Near-level deck triangles get a normal pulled mostly towards up; kerb faces and steep
// ramps (normal.y below .8) keep their own shading.
export function flattenDeckNormals(geo,keep=.2){
  const n=geo.getAttribute?.('normal');
  if(!n)return geo;
  for(let i=0;i<n.count;i++){
    const x=n.getX(i),y=n.getY(i),z=n.getZ(i);
    if(y<.8)continue;
    const a=x*keep,b=y*keep+(1-keep),c=z*keep,l=Math.hypot(a,b,c)||1;
    n.setXYZ(i,a/l,b/l,c/l);
  }
  n.needsUpdate=true;
  return geo;
}

// Away from home, crossing carriageways are not clipped against each other: a side street (4-9 m) lay at the same
// height as the main road and the two colours flickered through each other at junctions. Sink the narrower kinds a
// little so the wider road always wins.
export const ROAD_SINK=Object.freeze({0x858989:.04,0xc1ab86:.025});
export function layered(batch){
  const low=(p,d)=>d?[p[0],p[1]-d,p[2]]:p;
  return {
    tri(a,b,c,col){const d=ROAD_SINK[col];batch.tri(low(a,d),low(b,d),low(c,d),col);},
    quad(a,b,c,d,col){const s=ROAD_SINK[col];batch.quad(low(a,s),low(b,s),low(c,s),low(d,s),col);}
  };
}

// Dirt footways (under 4 m, not steps or bridges) are one mitred strip instead of per-segment ribbons with a disc at
// every vertex, which made hard wedges at the bends. The strip runs a little wide; the road shader (terrain.js) cuts it
// back along a ragged line and darkens the worn centre. trailUV = (signed offset -1..1, 1); other vertices read (0,0).
export const TRAIL_SPREAD=1.2;
export const isDirtTrail=r=>r.w<4&&r.k!=='steps'&&!r.br&&!['錦帶橋','九曲橋'].includes(r.n);
export function trailStrip(road,ground,vertex){
  const half=road.w/2*TRAIL_SPREAD,pts=[road.p[0]];
  for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/1.25);
    for(let k=1;k<=n;k++)pts.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);
  }
  if(pts.length<2)return;
  const dir=(a,b)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [(b[0]-a[0])/L,(b[1]-a[1])/L];};
  const rows=pts.map((p,i)=>{
    const d0=dir(pts[i-1]??p,pts[i]??p),d1=dir(p,pts[i+1]??p);
    const d=i===0?d1:i===pts.length-1?d0:[d0[0]+d1[0],d0[1]+d1[1]],L=Math.hypot(...d);
    const [tx,tz]=L>1e-6?[d[0]/L,d[1]/L]:d1;
    // Mitre: both neighbouring segments keep their width; very sharp switchbacks are clamped.
    const reach=half*Math.min(1.4,1/Math.max(.1,tx*d1[0]+tz*d1[1]));
    return [-1,-.5,0,.5,1].map(u=>{
      const x=p[0]-tz*reach*u,z=p[1]+tx*reach*u;
      return {p:[x,ground(x,z)+.065,z],u};
    });
  });
  for(let i=1;i<rows.length;i++)for(let j=0;j<4;j++){
    const a=rows[i-1][j],b=rows[i][j],c=rows[i][j+1],d=rows[i-1][j+1];
    for(const v of [a,b,c,a,c,d])vertex(v.p,v.u);
  }
}

// A mapped flight where the terrain hardly rises has nothing to step up: its alternating tread tones read as a striped
// strip lying on the grass, so it is painted as one plain paving. Geometry and paw heights stay as they are.
export const FLAT_STEPS_GRADE=.04,FLAT_STEPS_TONE=0xbcaa90;
export function isFlatSteps(road,ground){
  if(road.k!=='steps')return false;
  let rise=0,length=0;
  for(let i=1;i<road.p.length;i++){
    const a=road.p[i-1],b=road.p[i];
    rise+=Math.abs(ground(...b)-ground(...a));length+=Math.hypot(b[0]-a[0],b[1]-a[1]);
  }
  return length>0&&rise<length*FLAT_STEPS_GRADE;
}

// Partition contiguous road segments into spatial batches before generating meshes.
export function roadTiles(roads){
  const tiles=new Map(), size=250;
  for(const road of roads){
    let part=null,previous='';
    for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],key=Math.floor((a[0]+b[0])/2/size)+','+Math.floor((a[1]+b[1])/2/size);
      if(key!==previous){
        if(!tiles.has(key))tiles.set(key,{key,roads:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]});
        // A road cut at a tile border keeps its corner disc there (joint), or a bend leaves a wedge-shaped crack.
        part={...road,p:[a],joint:i>1};tiles.get(key).roads.push(part);previous=key;
      }
      part.p.push(b);
      const bounds=tiles.get(key).bounds,pad=road.w/2+1;
      for(const [x,z] of [a,b]){
        bounds[0]=Math.min(bounds[0],x-pad);bounds[1]=Math.min(bounds[1],z-pad);
        bounds[2]=Math.max(bounds[2],x+pad);bounds[3]=Math.max(bounds[3],z+pad);
      }
    }
  }
  return [...tiles.values()];
}

export function roadsLayer(){
  let tiles=null;
  const pavement=pavementLayer();
  function regions(context){
    if(tiles)return tiles;
    const local=context.roadPlan??prepareHomeRoads(context.data.roads,context.ground,context.transform.anchor,context.transform);
    context.roadPlan=null;
    const map=new Map(roadTiles(local.far).map(t=>[t.key,t]));
    for(const [key,triangles] of local.tiles){
      let tile=map.get(key);
      if(!tile){tile={key,roads:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]};map.set(key,tile);}
      tile.triangles=triangles;
      for(const [tri] of triangles)for(const [x,,z] of tri){
        tile.bounds[0]=Math.min(tile.bounds[0],x);tile.bounds[1]=Math.min(tile.bounds[1],z);
        tile.bounds[2]=Math.max(tile.bounds[2],x);tile.bounds[3]=Math.max(tile.bounds[3],z);
      }
    }
    for(const walk of pavement.region(context)){
      let tile=map.get(walk.key);
      if(!tile){tile={key:walk.key,roads:[],bounds:[...walk.bounds]};map.set(walk.key,tile);}
      else for(let i=0;i<4;i++)tile.bounds[i]=i<2?Math.min(tile.bounds[i],walk.bounds[i]):Math.max(tile.bounds[i],walk.bounds[i]);
      tile.pavement=walk;
    }
    return tiles=[...map.values()];
  }
  return {
    id:'roads',region:regions,minDist:0,maxDist:520,
    build(context,tile){
      const {THREE:T,ground,roadMaterial}=context;
      const positions=[],colors=[],palette=new Map();
      function vertex(p,c){
        if(!palette.has(c))palette.set(c,new T.Color(c));
        const color=palette.get(c);
        positions.push(...p);colors.push(color.r,color.g,color.b);
      }
      const batch={
        tri(a,b,c,col){for(const p of [a,b,c])vertex(p,col);},
        quad(a,b,c,d,col){for(const p of [a,b,c,a,c,d])vertex(p,col);}
      };
      for(const [tri,col] of tile.triangles??[])batch.tri(...tri,col);
      const trailUV=[];
      for(const road of tile.roads)if(isDirtTrail(road))trailStrip(road,ground,(p,u)=>{
        const at=positions.length/3;vertex(p,0xc1ab86);trailUV[at*2]=u;trailUV[at*2+1]=1;
      });
      const flat=tile.roads.filter(r=>isFlatSteps(r,ground));
      for(const [roads,tone] of [[tile.roads.filter(r=>!isDirtTrail(r)&&!flat.includes(r))],[flat,FLAT_STEPS_TONE]])
        buildRoadGeometry({roads},{streets:layered(batch),paths:layered(batch),surfaces:[],ground,
          beam:(a,b,w,h,c)=>emitBeam(batch,a,b,w,h,tone??c)});
      const walk=tile.pavement?pavement.build(context,tile.pavement,positions):null;
      if(!positions.length)return walk;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      if(trailUV.length){
        const uv=new Float32Array(positions.length/3*2);
        for(let i=0;i<trailUV.length;i++)uv[i]=trailUV[i]||0;
        geo.setAttribute('trailUV',new T.Float32BufferAttribute(uv,2));
      }
      geo.computeVertexNormals();
      flattenDeckNormals(geo);
      const road=new T.Mesh(geo,roadMaterial);
      if(walk)road.add(walk);
      return clipStaticBatch?.(T,road)??road;
    },
    dispose:disposeGeometry
  };
}
