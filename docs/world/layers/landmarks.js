import * as walkSurface from '../walk_surface.js';
// Route landmarks and street frontage. Coordinates are world metres, east/south.
// Dimensions, colours and planting are 推估. The AIT overlay follows its mapped
// exterior footprint only. No signage, interior or grounds layout is modeled.
import {parkFeatures} from './park.js';
import {leafy} from './vegetation.js';

export const SUMMIT=[-14.7,-513.1];
export const LOOKOUT=[-25,-516];
export const AIT_START=[-423.7,-690.8];
const TAU=Math.PI*2;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const hash=(x,z)=>{let n=Math.imul(Math.floor(x*19),374761393)^Math.imul(Math.floor(z*23),668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
function project(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  const q=mix(a,b,t);return {p:q,t,d:dist(p,q)};
}
function segments(lines){
  return lines.flatMap(r=>r.p.slice(1).map((b,i)=>({a:r.p[i],b,r})));
}
function nearest(p,segs){
  let best=null;
  for(const s of segs){const q=project(p,s.a,s.b);if(!best||q.d<best.d)best={...s,...q};}
  return best;
}
function inside(p,poly){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }
  return hit;
}
function touches(p,poly,r){
  return inside(p,poly)||poly.some((a,i)=>project(p,a,poly[(i+1)%poly.length]).d<r);
}
function bounds(points,pad=0){
  return points.reduce(([l,t,r,b],[x,z])=>[Math.min(l,x-pad),Math.min(t,z-pad),Math.max(r,x+pad),Math.max(b,z+pad)],[Infinity,Infinity,-Infinity,-Infinity]);
}
function combine(bs){
  return bs.reduce(([l,t,r,b],[x,z,X,Z])=>[Math.min(l,x),Math.min(t,z),Math.max(r,X),Math.max(b,Z)],[Infinity,Infinity,-Infinity,-Infinity]);
}
function sampler(line){
  const ds=[0];for(let i=1;i<line.length;i++)ds.push(ds[i-1]+dist(line[i-1],line[i]));
  function at(d){
    d=Math.max(0,Math.min(ds.at(-1),d));let i=1;
    while(i<ds.length-1&&ds[i]<d)i++;
    return mix(line[i-1],line[i],(d-ds[i-1])/(ds[i]-ds[i-1]||1));
  }
  function edge(d,s){
    const p=at(d),a=at(d-.08),b=at(d+.08),l=dist(a,b)||1;
    return [p[0]-(b[1]-a[1])/l*s,p[1]+(b[0]-a[0])/l*s];
  }
  let best=Infinity,along=0;
  for(let i=1;i<line.length;i++){
    const q=project(SUMMIT,line[i-1],line[i]);
    if(q.d<best){best=q.d;along=ds[i-1]+q.t*(ds[i]-ds[i-1]);}
  }
  return {at,edge,length:ds.at(-1),along};
}

// Replace generic trees within this circle with the locally varied planting.
// The same predicate is used by the stream loader and the planting generator.
export function landmarkTreeReplacement(x,z){
  return Math.hypot(x-SUMMIT[0],z-SUMMIT[1])<78;
}
// Remove generic trunks that intersect a route or the mapped mountain trail.
// A small spatial index keeps stream loading independent of total path length.
export function createLandmarkTreeFilter(data){
  const cells=new Map(),size=20;
  const paths=[...data.routes.map(r=>({p:r.p,radius:2})),
    ...data.roads.filter(r=>r.n==='白鷺鷥山親山步道').map(r=>({p:r.p,radius:r.w/2+1.5}))];
  for(const s of segments(paths)){
    const radius=s.r.radius;
    const [l,t,r,b]=bounds([s.a,s.b],radius);
    for(let x=Math.floor(l/size);x<=Math.floor(r/size);x++)
      for(let z=Math.floor(t/size);z<=Math.floor(b/size);z++){
        const key=x+','+z;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push({...s,radius});
      }
  }
  return (x,z)=>{
    if(landmarkTreeReplacement(x,z))return false;
    const local=cells.get(Math.floor(x/size)+','+Math.floor(z/size));
    return !local?.some(s=>project([x,z],s.a,s.b).d<s.radius);
  };
}
// Stretches of a path (distances along it) where it turns back on itself within a couple of metres.
export function hairpins(line,reach=1.2){
  const ds=[0];for(let i=1;i<line.length;i++)ds.push(ds[i-1]+dist(line[i-1],line[i]));
  const bend=i=>{
    const h=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
    return Math.atan2(Math.sin(h(line[i],line[i+1])-h(line[i-1],line[i])),Math.cos(h(line[i],line[i+1])-h(line[i-1],line[i])));
  };
  const runs=[];
  for(let i=1;i<line.length-1;i++){
    const t=bend(i);
    if(Math.abs(t)<Math.PI/9)continue;
    const run=runs.at(-1);
    if(run&&ds[i]-run.to<2&&Math.sign(t)===Math.sign(run.turn)){run.to=ds[i];run.turn+=t;}
    else runs.push({from:ds[i],to:ds[i],turn:t});
  }
  const out=[];
  for(const r of runs){
    if(Math.abs(r.turn)<Math.PI*.47)continue;
    const from=Math.max(0,r.from-reach),to=Math.min(ds.at(-1),r.to+reach);
    if(out.length&&from<=out.at(-1)[1])out.at(-1)[1]=to;
    else out.push([from,to]);
  }
  return out;
}
// Where another leg of the same path runs close by (both sides of a hairpin) the treads stop halfway between them:
// full width, the two flights crossed each other and read as a jumble.
export const TREAD_HALF=.86,TREAD_NARROW=.42;
export function treadWidths(path,first,last){
  const samples=[];
  for(let s=Math.max(0,first-20);s<=Math.min(path.length,last+20);s+=.25)samples.push([s,path.at(s)]);
  return s=>{
    const p=path.at(s);let gap=Infinity;
    // A point further along the path than it is away in a straight line is another leg, not this one going on.
    for(const [t,q] of samples){const d=dist(p,q);if(Math.abs(t-s)>Math.max(3,d*1.6))gap=Math.min(gap,d);}
    return Math.max(TREAD_NARROW,Math.min(TREAD_HALF,gap/2-.02));
  };
}
// The turn is square to its flight. On a steep hillside it falls in steps like the flight's own (about 16 cm), with
// one deeper tread at the turn, and like a flight's treads each step follows its own ground at both ends: one level,
// or steps level across, stood proud of the slope on one side and hid him and the dogs from the camera.
export const STEP_RISE=.16;
export function landingSteps(hull,ground){
  const across=ground(...mix(hull[1],hull[2],.5))-ground(...mix(hull[0],hull[3],.5));
  const along=ground(...mix(hull[2],hull[3],.5))-ground(...mix(hull[0],hull[1],.5));
  // Turn the square so that the steeper fall runs from its side 3 to its side 1.
  const turned=Math.abs(along)>Math.abs(across),h=turned?[hull[3],hull[0],hull[1],hull[2]]:hull;
  const count=Math.max(1,Math.min(12,Math.round(Math.abs(turned?along:across)/STEP_RISE)));
  const depth=Array.from({length:count},(_,i)=>count>4&&i===count>>1?1.5:1),total=depth.reduce((a,b)=>a+b);
  const at=(u,v)=>mix(mix(h[0],h[1],u),mix(h[3],h[2],u),v);
  let used=0;
  return {turned,steps:depth.map(d=>{
    const u=used/total,w=(used+=d)/total;
    // ya, yb: the two ends of the step (the quad's sides 0 and 2).
    const m=(u+w)/2,ya=ground(...at(m,0))+.17,yb=ground(...at(m,1))+.17,bulge=Math.max(0,ground(...at(m,.5))+.17-(ya+yb)/2);
    return {quad:[at(u,0),at(w,0),at(w,1),at(u,1)],ya:ya+bulge,yb:yb+bulge,y:(ya+yb)/2+bulge};
  })};
}
function facadeEdges(poly){
  const area=poly.reduce((s,a,i)=>{const b=poly[(i+1)%poly.length];return s+a[0]*b[1]-b[0]*a[1];},0);
  return poly.map((a,i)=>{
    const b=poly[(i+1)%poly.length],len=dist(a,b),sign=area>0?1:-1;
    return {a,b,len,n:[sign*(b[1]-a[1])/(len||1),-sign*(b[0]-a[0])/(len||1)]};
  }).filter(e=>e.len>1e-5);
}
export function aitFootprint(data){
  return data.buildings.find(b=>b.id==='building:504920548'||
    (b.p?.[0]?.[0]===AIT_START[0]&&b.p[0][1]===AIT_START[1]&&b.p[1]?.[0]===-473.6&&b.p.length===48));
}

// Build once from the global stream index. Frontages are restricted to edges
// facing the mapped street and near the corresponding route.
export function landmarkFeatures(data){
  const features=[],roads=segments(data.roads),route2=segments([data.routes[1]]),route3=segments([data.routes[2]]);
  const trail=data.roads.find(r=>r.n==='白鷺鷥山親山步道'&&r.p.length>10);
  const e5=parkFeatures(data);
  const avoid=e5.flatMap(f=>f.line??(f.ends?[...f.ends,mix(...f.ends,.5)]:[f.p]));
  const add=(kind,p,extra={})=>features.push({kind,p,confidence:'推估',...extra});
  const clearFeature=(p,r)=>!avoid.some(q=>dist(p,q)<r+2.5);
  if(trail){
    const path=sampler(trail.p),q=nearest(LOOKOUT,segments([trail]));
    // Deck is set back from the trail. The approach meets its trail-facing edge.
    const dir=[q.p[0]-LOOKOUT[0],q.p[1]-LOOKOUT[1]],len=Math.hypot(...dir)||1;
    const n=dir.map(v=>v/len),entry=[LOOKOUT[0]+n[0]*2.05,LOOKOUT[1]+n[1]*2.05];
    add('lookout',LOOKOUT,{entry,trail:q.p,angle:Math.atan2(n[0],n[1]),source:trail.id});
    // Sample the actual OSM polyline. Leave E5's boardwalk and furniture clear.
    // A hairpin cannot be stepped along the path (its treads cross at the inner corner and open like a fan): a small
    // level landing takes the turn, square to the flight below it, and each flight stops at its edge.
    const landings=hairpins(trail.p,0).map(([u,v])=>{
      const mid=(u+v)/2,half=Math.max(.8,(v-u)/2+.45),from=Math.max(0,mid-half),to=Math.min(path.length,mid+half);
      const centre=mix(mix(path.at(u),path.at(v),.5),path.at(mid),.5),a=path.at(from),b=path.at(from+.2);
      const l=dist(a,b)||1,t=[(b[0]-a[0])/l,(b[1]-a[1])/l],n=[-t[1],t[0]];
      const hull=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[0,1].map(k=>centre[k]+(t[k]*i+n[k]*j)*half));
      return {from,to,hull};
    });
    const first=Math.max(0,path.along-145),last=Math.min(path.length,path.along+165);
    const half=treadWidths(path,first,last);
    const clear=p=>clearFeature(p,2.1)&&dist(p,LOOKOUT)>=7;
    const built=landings.filter(l=>l.from>=first&&l.to<=last&&clear(path.at((l.from+l.to)/2)));
    for(const l of built)add('landing',path.at((l.from+l.to)/2),{hull:l.hull,source:trail.id});
    for(let start=first;start+1.4<last;start+=1.4){
      if(!clear(path.at(start+.7)))continue;
      let spans=[[start,start+1.4]];
      for(const l of built)spans=spans.flatMap(([u,v])=>v<=l.from||u>=l.to?[[u,v]]:[[u,l.from],[l.to,v]].filter(([x,y])=>y-x>.02));
      for(const [u,v] of spans){
        if(!clear(path.at((u+v)/2)))continue;
        if(built.some(l=>touches(path.at((u+v)/2),l.hull,0)))continue;
        const near=built.some(l=>Math.max(l.from-v,u-l.to,0)<2);
        add('trail',path.at((u+v)/2),{a:path.at(u),b:path.at(v),left:[path.edge(u,-half(u)),path.edge(v,-half(v))],
          right:[path.edge(u,half(u)),path.edge(v,half(v))],source:trail.id,nearTurn:near});
      }
    }
    // The short approach is deliberately separate from the existing trail.
    add('approach',mix(entry,q.p,.5),{a:entry,b:q.p});
    const pathSeg=segments(data.roads),routeSeg=segments(data.routes);
    for(let x=Math.floor(SUMMIT[0]-78);x<SUMMIT[0]+78;x+=5.2){
      for(let z=Math.floor(SUMMIT[1]-78);z<SUMMIT[1]+78;z+=5.2){
        const h=hash(x,z),p=[x+(h-.5)*3.6,z+(hash(z,x)-.5)*3.6];
        if(!landmarkTreeReplacement(...p)||dist(p,LOOKOUT)<9||!clearFeature(p,2.4))continue;
        // Patchiness creates open glades and denser bamboo stands.
        const patch=Math.sin(p[0]*.12)+Math.cos(p[1]*.11);
        if(h<(.15+Math.max(0,patch)*.2))continue;
        const nearRoad=nearest(p,pathSeg),nearRoute=nearest(p,routeSeg);
        if(nearRoad&&nearRoad.d<nearRoad.r.w/2+2.3||nearRoute&&nearRoute.d<2.7)continue;
        if(data.buildings.some(b=>touches(p,b.p,3))||data.water.some(w=>touches(p,w.p,2)))continue;
        const kind=patch>.25&&h>.48?'bamboo':'acacia';
        add(kind,p,{scale:.75+hash(p[1],p[0])*.48});
      }
    }
  }
  const ait=aitFootprint(data);
  if(ait)add('ait',mix(ait.p[0],ait.p[1],.5),{polygon:ait.p,source:'building:504920548'});
  const dahuRoads=roads.filter(s=>s.r.n?.startsWith('大湖街'));
  const successRoads=roads.filter(s=>s.r.n==='成功路五段');
  for(const b of data.buildings){
    if(b===ait)continue;
    let best=null;
    for(const edge of facadeEdges(b.p)){
      if(edge.len<4.5)continue;
      const mid=mix(edge.a,edge.b,.5);
      for(const [district,street,route,max] of [[2,dahuRoads,route2,42],[3,successRoads,route3,55]]){
        const q=nearest(mid,street),r=nearest(mid,route);
        if(!q||!r||q.d>30||r.d>max)continue;
        const facing=((q.p[0]-mid[0])*edge.n[0]+(q.p[1]-mid[1])*edge.n[1])/(q.d||1);
        if(facing<.55)continue;
        const space=q.d-q.r.w/2-.35;
        if(space<.55)continue;
        const depth=district===3?Math.min(2.15,space):Math.min(1.45,space);
        const front=[mid[0]+edge.n[0]*depth,mid[1]+edge.n[1]*depth];
        if(data.buildings.some(o=>o!==b&&touches(front,o.p,.35))||
          data.water.some(o=>touches(front,o.p,.3)))continue;
        const score=q.d+(1-facing)*8-edge.len*.02;
        if(!best||score<best.score)best={...edge,p:mid,district,depth,score};
      }
    }
    if(best)add('frontage',best.p,{...best,source:'OSM footprint',seed:hash(...best.p)});
  }
  // Curb planting and low bollards along the route 2 street approach. Use
  // mapped roads, including the Dahu lanes, and keep the walking corridor open.
  const used=[],streetRoute=segments([{p:data.routes[1].p.slice(22,72)}]);
  for(const road of data.roads){
    if(road.br||road.k==='steps'||road.w<5||road.n==='成功路五段')continue;
    const path=sampler(road.p);
    for(let d=5;d<path.length-4;d+=13){
      for(const side of [-1,1]){
        const p=path.edge(d,side*(road.w/2+1.1));
        const near=nearest(p,streetRoute);
        if(!near||near.d>13||dist(p,LOOKOUT)<80)continue;
        // Omit the AIT footprint and its immediate perimeter.
        if(ait&&touches(p,ait.p,18))continue;
        if(data.buildings.some(b=>touches(p,b.p,1.2))||data.water.some(w=>touches(p,w.p,1.2)))continue;
        if(nearest(p,roads.filter(s=>s.r!==road))?.d<5)continue;
        if(used.some(q=>dist(p,q)<7))continue;
        const a=path.at(d-.1),b=path.at(d+.1),angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
        const seed=hash(...p);
        const room=!data.buildings.some(b=>touches(p,b.p,1.7))&&
          !data.water.some(w=>touches(p,w.p,1.7))&&nearest(p,route2).d>3&&
          !roads.some(s=>s.r!==road&&project(p,s.a,s.b).d<s.r.w/2+1.7);
        if(nearest(p,route2).d<2.1)continue;
        add('curb',p,{angle,side,source:road.id,seed,
          style:room?(seed<.3?'bench':seed<.7?'treePlanter':'planter'):'smallPlanter'});
        used.push(p);
      }
    }
  }
  return features;
}

// Small static batches use explicit vertices. This keeps each tile to one draw.
function batch(T){
  const rounds=[],clumps=[],pos=[],rgb=[],colors=new Map();
  function vertex(p,c){
    if(!colors.has(c))colors.set(c,new T.Color(c));
    const v=colors.get(c);pos.push(...p);rgb.push(v.r,v.g,v.b);
  }
  function tri(a,b,c,col){vertex(a,col);vertex(b,col);vertex(c,col);}
  function quad(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col);}
  function box(x,y,z,w,h,d,col,angle=0){
    const c=Math.cos(angle),s=Math.sin(angle);
    const p=(u,v,k)=>[x+c*u+s*k,y+v,z-s*u+c*k];
    const a=[p(-w/2,0,-d/2),p(w/2,0,-d/2),p(w/2,0,d/2),p(-w/2,0,d/2)];
    const b=a.map(v=>[v[0],v[1]+h,v[2]]);
    for(let i=0;i<4;i++)quad(a[i],a[(i+1)%4],b[(i+1)%4],b[i],col);
    quad(...b,col);quad(...a,col);
  }
  function tube(a,b,r,R,col,n=5){
    const d=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    if(d.length()<1e-5)return;
    d.normalize();
    const u=new T.Vector3().crossVectors(d,Math.abs(d.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize();
    const v=new T.Vector3().crossVectors(d,u);
    const ring=(p,rad)=>Array.from({length:n},(_,i)=>{
      const c=Math.cos(TAU*i/n)*rad,s=Math.sin(TAU*i/n)*rad;
      return [p[0]+u.x*c+v.x*s,p[1]+u.y*c+v.y*s,p[2]+u.z*c+v.z*s];
    });
    const l=ring(a,r),h=ring(b,R);
    for(let i=0;i<n;i++)quad(l[i],l[(i+1)%n],h[(i+1)%n],h[i],col);
  }
  function crown(x,y,z,rx,rz,h,col,phase){
    const ring=(rad,height)=>Array.from({length:6},(_,i)=>{
      const a=phase+TAU*i/6;
      return [x+Math.cos(a)*rx*rad,y+height+(i%2)*h*.12,z+Math.sin(a)*rz*rad];
    });
    const lo=ring(.72,0),hi=ring(1,h*.48),top=[x,y+h,z],bottom=[x,y-h*.18,z];
    for(let i=0;i<6;i++){
      const j=(i+1)%6;
      quad(lo[i],lo[j],hi[j],hi[i],col);tri(hi[i],hi[j],top,col);tri(lo[j],lo[i],bottom,col);
    }
  }
  function finish(leaves=false){
    if(!pos.length)return null;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.computeVertexNormals();
    // Clumps are lit as round masses, not as their twenty flat faces.
    const normal=g.attributes.normal;
    for(const [from,to,x,y,z] of rounds)for(let i=from;i<to;i++){
      const dx=pos[i*3]-x,dy=pos[i*3+1]-y,dz=pos[i*3+2]-z,l=Math.hypot(dx,dy,dz)||1;normal.setXYZ(i,dx/l,dy/l,dz/l);
    }
    g.computeBoundingSphere();
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    return new T.Mesh(g,leaves?softClumps(leafy(material,13)):material);
  }
  // A rounded clump of foliage (20 triangles): two lumpy rings set half a step apart between a top and a bottom
  // point, so no side reads as a flat plate or an umbrella from above.
  function clump(x,y,z,r,h,col,phase){
    const ring=(rad,height,turn)=>Array.from({length:5},(_,i)=>{
      const a=phase+turn+TAU*i/5,k=rad*(1+.26*Math.sin(phase*7+turn*9+i*2.3));
      return [x+Math.cos(a)*r*k,y+height+h*.22*Math.sin(phase*3+turn*5+i*4.1),z+Math.sin(a)*r*k];
    });
    clumps.push([x,y+h*.1,z,r,h,col]);
    const lo=ring(.86,-h*.2,0),hi=ring(.88,h*.34,TAU/10),from=pos.length/3;
    const top=[x+r*.2*Math.sin(phase*5),y+h*.8,z+r*.2*Math.cos(phase*4)],bottom=[x,y-h*.6,z];
    for(let i=0;i<5;i++){
      const j=(i+1)%5;
      tri(lo[i],lo[j],hi[i],col);tri(lo[j],hi[j],hi[i],col);tri(hi[i],hi[j],top,col);tri(lo[j],lo[i],bottom,col);
    }
    rounds.push([from,pos.length/3,x,y,z]);
  }
  return {quad,tri,box,tube,crown,clump,clumps,finish};
}
const WOOD=0x916547,EDGE=0x68513c,RAIL=0x56645c,STONE=0x98958a;
function deckHeight(f,ground){
  const [x,z]=f.p,c=Math.cos(f.angle),s=Math.sin(f.angle);
  return Math.max(ground(x,z),...[-2.7,2.7].flatMap(u=>[-2,2].map(v=>ground(x+c*u+s*v,z-s*u+c*v))))+.48;
}
function lookout(b,f,ground){
  const [x,z]=f.p,c=Math.cos(f.angle),s=Math.sin(f.angle);
  const p=(u,y,v)=>[x+c*u+s*v,y,z-s*u+c*v];
  const corners=[[-2.7,-2],[2.7,-2],[2.7,2],[-2.7,2]];
  const floor=deckHeight(f,ground);
  for(const [u,v] of corners){
    const q=p(u,0,v),g=ground(q[0],q[2]);
    b.box(q[0],g-.22,q[2],.48,.35,.48,STONE,f.angle);
    b.tube([q[0],g,q[2]],p(u,floor,v),.14,.14,EDGE);
  }
  for(let i=0;i<24;i++){
    const u=-2.7+(i+.5)*5.4/24,q=p(u,floor,0);
    b.box(q[0],floor,q[2],5.4/24-.012,.14,4.2,i%4===0?0xa77950:WOOD,f.angle);
  }
  // Leave the trail-facing side open for the approach.
  const sides=[[[-2.65,2],[-2.65,-2]],[[-2.65,-2],[2.65,-2]],[[2.65,-2],[2.65,2]]];
  for(const [a,d] of sides){
    const n=Math.ceil(dist(a,d)/1.35);
    for(let i=0;i<=n;i++){
      const [u,v]=mix(a,d,i/n);
      b.tube(p(u,floor+.1,v),p(u,floor+1.18,v),.048,.048,RAIL);
    }
    for(const h of [.58,1.18])b.tube(p(a[0],floor+h,a[1]),p(d[0],floor+h,d[1]),.042,.042,RAIL);
  }
}
const RISER=0x5f5a50,SIDE=0x76705f,NOSE=0xaea792,CURB=0x7d786a;
export const STONE_TONES=[0x98958a,0xb3aa93,0x7f7d72,0xbcb29c,0x8f8672,0xa3a095];
// One stone tread: three flags of differing granite across it, darker edge stones at both sides and a worn pale
// nosing on the downhill edge. Flat quads in the landmark batch: the walk floor itself is unchanged.
function flagstones(b,l,r,R,L,yl,yr,center,climbing){
  const at=(across,along,lift=0)=>{const q=mix(mix(l,r,across),mix(L,R,across),along);return [q[0],yl+(yr-yl)*across+lift,q[1]];};
  const seed=hash(...center),cuts=[0,.11,.32+seed*.12,.62+((seed*7)%1)*.12,.89,1];
  for(let k=0;k<5;k++){
    const tone=k===0||k===4?CURB:STONE_TONES[Math.floor(hash(center[0]+k*3.1,center[1]-k)*STONE_TONES.length)];
    b.quad(at(cuts[k],0),at(cuts[k+1],0),at(cuts[k+1],1),at(cuts[k],1),tone);
  }
  // A 7 cm nosing on both sides of the tread, so wedge treads at a bend do not turn into pale slivers.
  const wide=side=>Math.min(.3,.07/Math.max(.01,side)),tl=wide(dist(l,L)),tr=wide(dist(r,R));
  if(climbing)b.quad(at(0,0,.004),at(1,0,.004),at(1,tr,.004),at(0,tl,.004),NOSE);
  else b.quad(at(0,1-tl,.004),at(1,1-tr,.004),at(1,1,.004),at(0,1,.004),NOSE);
}
// Flagstones, a pale nosing on the downhill edge and walls to the hillside; no curbs, which would hide paws.
function trailLanding(b,f,ground,tops){
  const {steps}=landingSteps(f.hull,ground);
  steps.forEach(({quad:q,ya,yb,y},k)=>{
    const c=mix(q[0],q[2],.5),ys=[ya,ya,yb,yb];
    const at=(p,h)=>[p[0],h,p[1]],top=(i,lift=0)=>at(q[i],ys[i]+lift);
    const low=i=>at(q[i],Math.min(ys[i]-.12,ground(...q[i])-.03));
    // The walk floor takes its height along the first side given: across the step, from end to end.
    tops.push([top(0),top(3),top(2),top(1)]);
    // Laid flags about 30 cm square over a dark bed, so the landing reads as stonework and not one slab.
    const across=Math.max(1,Math.round(dist(q[0],q[1])/.3)),down=Math.max(1,Math.round(dist(q[1],q[2])/.3));
    const spot=(u,v,lift=0)=>at(mix(mix(q[0],q[1],u),mix(q[3],q[2],u),v),ya+(yb-ya)*v+lift);
    b.quad(...[0,1,2,3].map(i=>top(i,-.006)),RISER);
    for(let u=0;u<across;u++)for(let v=0;v<down;v++){
      const gu=.012/Math.max(.2,dist(q[0],q[1])),gv=.012/Math.max(.2,dist(q[1],q[2]));
      const tone=STONE_TONES[Math.floor(hash(c[0]+u*2.3,c[1]+v*1.7+k)*STONE_TONES.length)];
      b.quad(...[[u/across+gu,v/down+gv],[(u+1)/across-gu,v/down+gv],[(u+1)/across-gu,(v+1)/down-gv],[u/across+gu,(v+1)/down-gv]]
        .map(n=>spot(...n)),tone);
    }
    for(let i=0;i<4;i++)b.quad(top(i),top((i+1)%4),low((i+1)%4),low(i),i%2?RISER:SIDE);
    // A pale nosing on the edge above a lower neighbour.
    if(steps[k+1]?.y<y)b.quad(spot(1,0,.004),spot(1,1,.004),spot(.86,1,.004),spot(.86,0,.004),NOSE);
    if(steps[k-1]?.y<y)b.quad(spot(0,0,.004),spot(0,1,.004),spot(.14,1,.004),spot(.14,0,.004),NOSE);
  });
}
function trailPiece(b,f,ground,tops){
  const a=f.a,d=f.b,len=dist(a,d);
  if(len<.1)return;
  const ga=ground(...a),gb=ground(...d),steep=Math.abs(gb-ga)/len>.10||!!f.nearTurn;
  const n=Math.max(1,Math.round((steep?4:5)*Math.min(1,len/1.4)));
  for(let i=0;i<n;i++){
    const t=i/n,u=(i+1)/n,center=mix(a,d,(t+u)/2);
    const l=mix(f.left[0],f.left[1],t+.008),r=mix(f.right[0],f.right[1],t+.008);
    const L=mix(f.left[0],f.left[1],u-.008),R=mix(f.right[0],f.right[1],u-.008);
    // Level along the path (treads on a climb), but each side follows its own ground: one height for both left a
    // wall up to 0.9 m high on the downhill side of a cross slope, which the walk dropped off in one frame.
    let yl=Math.max(ground(...l),ground(...L))+.19,yr=Math.max(ground(...r),ground(...R))+.19;
    const bulge=Math.max(0,ground(...center)+.19-(yl+yr)/2);yl+=bulge;yr+=bulge;
    const vl=q=>[q[0],yl,q[1]],vr=q=>[q[0],yr,q[1]];
    // The walk floor has no joints: only the drawn treads are inset. A 3 cm joint left in the floor dropped him to the
    // ground and back up within two frames.
    const floor=(edge,at,y)=>{const q=mix(edge[0],edge[1],at);return [q[0],y,q[1]];};
    tops.push([floor(f.left,t,yl),floor(f.right,t,yr),floor(f.right,u,yr),floor(f.left,u,yl)]);
    if(steep)flagstones(b,l,r,R,L,yl,yr,center,gb>ga);
    else b.quad(vl(l),vr(r),vr(R),vl(L),i%2?WOOD:0xa5744b);
    const low=(q,y)=>[q[0],Math.min(y-.12,ground(...q)-.03),q[1]];
    // Stone risers sit in their own shade, the side walls a shade lighter, so each step reads from any angle.
    b.quad(vl(l),vr(r),low(r,yr),low(l,yl),steep?RISER:EDGE);
    b.quad(vl(L),vr(R),low(R,yr),low(L,yl),steep?RISER:EDGE);
    b.quad(vl(l),vl(L),low(L,yl),low(l,yl),steep?SIDE:EDGE);
    b.quad(vr(r),vr(R),low(R,yr),low(r,yr),steep?SIDE:EDGE);
  }
}
// A clump is a few flat facets: near the walker their undersides read as dark plates. Lean the leaf normals toward
// the sky and ripple them, and let the sky through in bunches. Shader only; wood keeps its colour test.
export function softClumps(material){
  const prior=material.onBeforeCompile,key=material.customProgramCacheKey;
  material.customProgramCacheKey=()=>'soft-clumps-v1'+(key?.call(material)??'');
  material.onBeforeCompile=(shader,...rest)=>{
    prior?.call(material,shader,...rest);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      // Green well above red: the clumps and leaves, not the olive bamboo canes.
      if(diffuseColor.g>diffuseColor.b*1.35&&diffuseColor.g>diffuseColor.r*1.55){
        float close=1.-smoothstep(2600.,3800.,length(vViewPosition));
        vec3 c=sprigPos*7.;
        normal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),.45*close)
          +.55*close*vec3(sin(c.x+2.*sin(c.y)),sin(c.y*1.2+2.*sin(c.z)),sin(c.z+2.*sin(c.x))));
      }`);
  };
  return material;
}

function approach(b,f,ground,deck){
  const [a,d]=[f.a,f.b],len=dist(a,d);
  if(len<.1)return;
  const dx=(d[0]-a[0])/len,dz=(d[1]-a[1])/len,n=Math.ceil(len/.4);
  for(let i=0;i<n;i++){
    const t=(i+.5)/n,p=mix(a,d,t);
    const start=deckHeight(deck,ground)+.14,end=ground(...d)+.20;
    const y=Math.max(ground(...p)+.15,start+(end-start)*t-.13);
    b.box(p[0],y,p[1],1.55,.13,len/n-.008,WOOD,Math.atan2(dx,dz));
    const g=ground(...p);
    if(y-g>.35)b.box(p[0],g-.12,p[1],.19,y-g+.12,.19,EDGE);
  }
}
function plant(b,f,ground){
  const [x,z]=f.p,y=ground(x,z),s=f.scale,phase=hash(x,z)*TAU;
  const p=(u,h,v)=>[x+u*s,y+h*s,z+v*s];
  if(f.kind==='acacia'){
    // The trunk leans one way and straightens, thinning as it goes.
    b.tube(p(0,-.22,0),p(.32,1.7,.08),.27*s,.2*s,0x705438);b.tube(p(.32,1.7,.08),p(.2,3.7,0),.2*s,.12*s,0x705438);
    for(let i=0;i<3;i++){
      const a=phase+i*TAU/3,u=Math.cos(a)*1.8,v=Math.sin(a)*1.8;
      b.tube(p(.18,2.5,0),p(u,4.7+(i%2)*.4,v),.14*s,.055*s,0x795b3a);
      const q=p(u,4.65+(i%2)*.4,v);
      const tone=[0x668d42,0x76994b,0x527d41];
      b.clump(...q,1.25*s,1.5*s,tone[i],a);
      b.clump(...p(u*.55-v*.3,5.15+(i%2)*.55,v*.55+u*.3),1.0*s,1.3*s,tone[(i+1)%3],a*1.7+i);
    }
  }else{
    for(let i=0;i<5;i++){
      const a=phase+i*TAU/5,u=Math.cos(a),v=Math.sin(a),h=4.2+(i%3)*.5;
      b.tube(p(u*.35,-.15,v*.35),p(u*1.05,h,v*1.05),.065*s,.042*s,0x819447,4);
      for(const t of [.53,.76,.95]){
        const q=p(u*(.35+.7*t),h*t,v*(.35+.7*t));
        const e=p(u*(.9+.8*t),h*t+.18,v*(.9+.8*t));
        const l=[(q[0]+e[0])/2-v*.17*s,(q[1]+e[1])/2+.18*s,(q[2]+e[2])/2+u*.17*s];
        const r=[(q[0]+e[0])/2+v*.17*s,(q[1]+e[1])/2,(q[2]+e[2])/2-u*.17*s];
        // Three slim leaves along the twig instead of one broad plate.
        for(let k=0;k<3;k++){
          const lift=(k-1)*.16*s,side=(k-1)*.3*s;
          const from=mix(q,e,.12+.2*k),tip=[e[0]-v*side,e[1]+lift-.12*s*k,e[2]+u*side];
          const mid=mix(from,tip,.45),w=.05*s;
          b.quad(from,[mid[0]-v*w,mid[1]+w,mid[2]+u*w],tip,[mid[0]+v*w,mid[1]-w,mid[2]-u*w],(i+k)%2?0x719547:0x567c39);
        }
      }
    }
  }
}

// Reduced distant planting preserves the flat canopy and clustered silhouette.
function distantPlant(b,f,ground){
  const [x,z]=f.p,y=ground(x,z),s=f.scale,a=hash(x,z)*TAU;
  const p=(u,h,v)=>[x+u*s,y+h*s,z+v*s];
  if(f.kind==='acacia'){
    b.tube(p(0,-.2,0),p(.2,4.6,0),.24*s,.10*s,0x705438,4);
    b.clump(...p(.8,4.7,.3),2.1*s,1.9*s,0x688d43,a);b.clump(...p(-.9,5.1,-.4),1.8*s,1.7*s,0x5b8340,a+2);
  }else{
    for(let i=0;i<3;i++){
      const u=Math.cos(a+i*TAU/3),v=Math.sin(a+i*TAU/3);
      b.tube(p(u*.25,-.15,v*.25),p(u*.9,4.7,v*.9),.07*s,.04*s,0x819447,3);
      const q=p(u*.7,3.5,v*.7),end=p(u*1.6,4.8,v*1.6);
      // Two narrow leaves: the distance is to the tile's middle, so this one can stand beside the walker.
      for(const side of [-1,1])b.quad(q,p(u*.95-v*.25*side,4.3+.1*side,v*.95+u*.25*side),p(u*1.6-v*.45*side,4.8,v*1.6+u*.45*side),
        p(u*1.05-v*.13*side,4.2,v*1.05+u*.13*side),0x64883e);
    }
  }
}
function aitMass(b,f,ground){
  const poly=f.polygon;
  // The existing mass supplies the roof and volume. All details are exterior
  // skins or shallow projections from its mapped walls.
  const base=Math.min(18.5,...poly.map(p=>ground(...p)))-.3;
  const top=Math.max(18.5,...poly.map(p=>ground(...p)))+15;
  for(const e of f.edges??facadeEdges(poly)){
    const p=(t,y,v)=>[e.a[0]+(e.b[0]-e.a[0])*t+e.n[0]*v,y,
      e.a[1]+(e.b[1]-e.a[1])*t+e.n[1]*v];
    const face=(l,r,y,Y,v,col)=>b.quad(p(l,y,v),p(r,y,v),p(r,Y,v),p(l,Y,v),col);
    const zinc=e.len<24;
    face(0,1,base,top,.055,zinc?0x969e9e:0xc4bdad);
    if(e.len<7)continue;
    const margin=Math.min(.08,.65/e.len),count=Math.max(1,Math.round((e.len-2*margin*e.len)/2.8));
    const step=(1-2*margin)/count;
    for(let y=top-2.65;y>base+.8;y-=3.2){
      const Y=y+1.65,l=margin,r=1-margin;
      // Dark reveals frame the inset blue-grey glazing.
      face(l,r,y-.08,Y+.08,.09,0x626e72);
      for(let i=0;i<count;i++){
        const L=l+i*step,R=L+step,trim=.07/e.len;
        face(L+trim,R-trim,y+.06,Y-.06,.105,i%3===0?0x66818c:0x587681);
        face(L+trim,R-trim,Y-.38,Y-.12,.11,0x8299a0);
        const w=.075/e.len;
        b.quad(p(L-w,y,.10),p(L,y,.26),p(L,Y,.26),p(L-w,Y,.10),0x969e99);
        b.quad(p(L,y,.26),p(L+w,y,.10),p(L+w,Y,.10),p(L,Y,.26),0xb1b4a9);
      }
      // A shallow projecting shade gives long faces a readable horizontal edge.
      if(e.len>18){
        b.quad(p(l,Y+.1,.08),p(r,Y+.1,.08),p(r,Y+.04,.63),p(l,Y+.04,.63),0xb3b3a8);
        b.quad(p(l,Y+.04,.63),p(r,Y+.04,.63),p(r,Y-.05,.63),p(l,Y-.05,.63),0x888f8b);
        b.quad(p(l,Y-.05,.63),p(r,Y-.05,.63),p(r,Y-.05,.08),p(l,Y-.05,.08),0x777f7b);
      }
      face(0,1,y-.34,y-.24,.075,zinc?0x818d8e:0xa59d8d);
    }
  }
}

// Each bay has its own level floor, while the stone foundation reaches
// below the terrain at both ends. Adjacent canopy and paving steps are capped.
export function frontageBays(f,ground){
  const u=[(f.b[0]-f.a[0])/f.len,(f.b[1]-f.a[1])/f.len];
  const xy=(s,v)=>[f.a[0]+u[0]*s+f.n[0]*v,f.a[1]+u[1]*s+f.n[1]*v];
  const count=Math.max(1,Math.round(f.len/4.4)),w=f.len/count;
  return Array.from({length:count},(_,i)=>{
    const l=i*w,r=(i+1)*w;
    const samples=[l,(l+r)/2,r].flatMap(s=>[0,f.depth].map(v=>ground(...xy(s,v))));
    return {l,r,y:Math.max(...samples)+.13,base:Math.min(...samples)-.22};
  });
}
function frontage(b,f,ground){
  const {district,n,len}=f;
  const u=[(f.b[0]-f.a[0])/len,(f.b[1]-f.a[1])/len],angle=Math.atan2(n[0],n[1]);
  const xy=(s,v)=>[f.a[0]+u[0]*s+n[0]*v,f.a[1]+u[1]*s+n[1]*v];
  const p=(s,y,v)=>{const q=xy(s,v);return [q[0],y,q[1]];};
  const face=(l,r,lo,hi,v,c)=>b.quad(p(l,lo,v),p(r,lo,v),p(r,hi,v),p(l,hi,v),c);
  const bays=frontageBays(f,ground);
  const palette=[0x52756f,0x936347,0x727f88,0xa07546,0x648078,0x817362];
  for(let i=0;i<bays.length;i++){
    const {l,r,y,base}=bays[i],w=r-l,d=f.depth;
    const tint=palette[(Math.floor(f.seed*palette.length)+Math.floor(i/2))%palette.length];
    // Continuous stone plinth and sheltered paving, including the downhill face.
    face(l,r,base,y+.38,.055,0x9a9080);
    for(let j=0;j<Math.ceil(w/.85);j++){
      const count=Math.ceil(w/.85),L=l+w*j/count,R=l+w*(j+1)/count;
      face(L+.008,R-.008,base,y+.13,.065,j%2?0x8e8577:0xa49a88);
    }
    if(district===3){
      b.quad(p(l,y-.02,.02),p(r,y-.02,.02),p(r,y-.02,d),p(l,y-.02,d),0xb2a997);
      b.quad(p(l,base,d),p(r,base,d),p(r,y-.02,d),p(l,y-.02,d),0x968b79);
      for(const s of [...(i===0?[l]:[]),...(i===bays.length-1?[r]:[])])
        b.quad(p(s,base,.02),p(s,base,d),p(s,y-.02,d),p(s,y-.02,.02),0x9e9483);
      if(i>0){
        const prev=bays[i-1].y;
        b.quad(p(l,prev-.02,.02),p(l,prev-.02,d),p(l,y-.02,d),p(l,y-.02,.02),0x9e9483);
      }
    }
    // Wall, frame and shop glass sit above each bay's local threshold.
    face(l,r,y+.38,y+2.94,.055,0x716657);
    face(l+.13,r-.13,y+.42,y+2.40,.075,0x354d55);
    face(l+.18,r-.18,y+1.94,y+2.32,.085,0x77949c);
    const doorLeft=(i+Math.floor(f.seed*10))%2===0;
    const door=doorLeft?l+.2:r-1.15,doorEnd=door+.95;
    face(door,doorEnd,y+.13,y+1.91,.10,0x9d9989);
    face(door+.08,doorEnd-.08,y+.27,y+1.82,.115,0x45636c);
    const glassL=doorLeft?doorEnd+.13:l+.2,glassR=doorLeft?r-.2:door-.13;
    if(glassR>glassL){
      const mid=(glassL+glassR)/2;
      face(glassL,glassR,y+.53,y+1.85,.10,i%3===0?0x677d78:0x526e78);
      face(mid-.035,mid+.035,y+.5,y+1.93,.12,0xb1aa95);
      if(i%3===1)face(glassL,glassR,y+.54,y+.92,.12,0x998b74);
    }
    b.tube(p(doorEnd-.16,y+.98,.17),p(doorEnd-.16,y+1.32,.17),.025,.025,0xc5bda6,4);
    face(l+.03,r-.03,y+2.42,y+2.96,.12,tint);
    face(l+.13,r-.13,y+2.48,y+2.54,.13,0xb7a481);
    // The roof is stepped per bay. Caps close the vertical joints.
    b.quad(p(l,y+3.06,.02),p(r,y+3.06,.02),p(r,y+2.88,d),p(l,y+2.88,d),tint);
    b.quad(p(l,y+2.88,d),p(r,y+2.88,d),p(r,y+2.70,d),p(l,y+2.70,d),0x76634e);
    for(const s of [...(i===0?[l]:[]),...(i===bays.length-1?[r]:[])])
      b.quad(p(s,y+3.06,.02),p(s,y+2.88,d),p(s,y+2.70,d),p(s,y+2.88,.02),tint);
    if(i>0){
      const prev=bays[i-1].y;
      b.quad(p(l,prev+3.06,.02),p(l,prev+2.88,d),p(l,y+2.88,d),p(l,y+3.06,.02),tint);
    }
    if(district===3)for(let j=1;j<4;j++){
      const s=l+w*j/4;
      b.quad(p(s,y+3.075,.03),p(s+.025,y+3.075,.03),
        p(s+.025,y+2.895,d),p(s,y+2.895,d),0xa69a80);
    }
    if(district===3&&d>=1.2){
      for(const s of i===bays.length-1?[l+.08,r-.08]:[l+.08]){
        const q=xy(s,d-.12),g=ground(...q),top=y+2.82;
        b.box(q[0],g-.14,q[1],.27,top-g+.14,.27,0xb6aa92,angle);
        b.box(q[0],g-.16,q[1],.43,.48,.43,0x857965,angle);
        b.box(q[0],top-.15,q[1],.38,.17,.38,0x9d907a,angle);
      }
    }
  }
}
function curb(b,f,ground){
  const [x,z]=f.p,a=f.angle,c=Math.cos(a),s=Math.sin(a),y=ground(x,z);
  const p=(u,h,v)=>[x+c*u+s*v,y+h,z-s*u+c*v];
  const box=(u,h,v,w,ht,d,col)=>{const q=p(u,h,v);b.box(q[0],q[1],q[2],w,ht,d,col,a);};
  if(f.style==='bench'){
    // Seat length follows the curb. The back is on the landward side.
    for(const v of [-.65,.65]){
      const q=p(0,0,v),g=ground(q[0],q[2])-y;
      box(0,g-.12,v,.48,.55,.13,0x59635c);
      box(-f.side*.23,.35,v,.08,.62,.10,0x59635c);
    }
    for(let j=0;j<4;j++)box((j-1.5)*.13,.43,0,.11,.075,1.85, j%2?0x96704c:0xa57d55);
    for(let j=0;j<3;j++)box(-f.side*.24,.62+j*.15,0,.07,.12,1.85,0x99724e);
    return;
  }
  const large=f.style==='treePlanter',small=f.style==='smallPlanter';
  const w=large?1.02:small?.72:.9,d=large?1.85:small?1.2:1.65;
  box(0,-.23,0,w,.66,d,0x928772);
  box(0,.43,0,w+.09,.10,d+.09,0xb0a18a);
  box(0,.535,0,w-.16,.035,d-.16,0x514c38);
  if(large){
    b.tube(p(0,.55,0),p(.08,2.15,0),.085,.045,0x735537,5);
    for(const side of [-1,1]){
      b.tube(p(.04,1.6,0),p(side*.5,2.4,side*.32),.045,.022,0x735537,4);
      const q=p(side*.5,2.35,side*.32);
      b.crown(...q,.72,.72,.68,side===1?0x70934b:0x618840,f.seed*TAU);
    }
    b.crown(...p(0,2.65,0),.82,.82,.62,0x769a4f,0);
  }else{
    for(let j=0;j<3;j++){
      const q=p(0,.57,(j-1)*d*.27);
      b.crown(...q,w*.38,d*.22,.4+(j%2)*.18,j%2?0x719548:0x567c3c,f.seed*TAU);
    }
  }
}

function featureBounds(f){
  if(f.edges)return bounds(f.edges.flatMap(e=>[e.a,e.b]),.7);
  if(f.polygon)return bounds(f.polygon,.7);
  if(f.a&&f.b)return bounds([f.a,f.b],3);
  return bounds([f.p],f.kind==='lookout'||f.kind==='landing'?4:f.kind==='acacia'||f.kind==='bamboo'?4:2);
}
export function landmarksLayer(context){
  // Keep the shared stream cache and all other layers on the same tile data.
  // Registration occurs before the world starts requesting tiles.
  if(context?.loadTile){
    const load=context.loadTile,keep=createLandmarkTreeFilter(context.data);
    context.loadTile=async (key,signal)=>{
      const tile=await load(key,signal);
      return {...tile,trees:tile.trees.filter(([x,z])=>keep(x,z))};
    };
  }
  let previous=null,tiles=null;
  function regions(context){
    if(previous===context)return tiles;
    previous=context;
    if(context.landmarkPlan){tiles=context.landmarkPlan;context.landmarkPlan=null;return tiles;}
    const groups=new Map();
    const features=landmarkFeatures(context.data);
    for(const original of features){
      const parts=original.kind==='ait'?facadeEdges(original.polygon).map(e=>({
        ...original,p:mix(e.a,e.b,.5),edges:[e]
      })):[original];
      for(const f of parts){
        const key=Math.floor(f.p[0]/32)+','+Math.floor(f.p[1]/32);
        if(!groups.has(key))groups.set(key,{key,features:[]});
        groups.get(key).features.push(f);
      }
    }
    const deck=features.find(f=>f.kind==='lookout');
    tiles=[...groups.values()].map(t=>({...t,deck,bounds:combine(t.features.map(featureBounds))}));
    return tiles;
  }
  return {
    id:'landmarks',region:regions,minDist:0,maxDist:500,
    build(context,tile){
      const {THREE:T,ground,sceneUnitsPerMeter}=context,tops=[];
      const b=batch(T),plants=[];
      for(const f of tile.features){
        switch(f.kind){
          case 'lookout':lookout(b,f,ground);break;
          case 'trail':trailPiece(b,f,ground,tops);break;
          case 'landing':trailLanding(b,f,ground,tops);break;
          case 'approach':approach(b,f,ground,tile.deck);break;
          case 'acacia':case 'bamboo':plants.push(f);break;
          case 'ait':aitMass(b,f,ground);break;
          case 'frontage':frontage(b,f,ground);break;
          case 'curb':curb(b,f,ground);break;
        }
      }
      const group=new T.Group(),mesh=b.finish();
      if(mesh)group.add(mesh);
      walkSurface.register?.(context,group,tops);
      if(plants.length){
        const near=batch(T),far=batch(T);
        for(const f of plants){plant(near,f,ground);distantPlant(far,f,ground);}
        group.userData.foliage=near.clumps.map(([x,y,z,r,h,col])=>({x,y,z,rx:r,ry:h*.7,rz:r,color:new T.Color(col).toArray()}));
        const high=near.finish(true),low=far.finish(true),lod=new T.LOD();
        const [l,t,r,d]=tile.bounds,cx=(l+r)/2,cz=(t+d)/2;
        lod.position.set(cx,0,cz);
        for(const m of [high,low])m.position.set(-cx,0,-cz);
        lod.addLevel(high,0);lod.addLevel(low,100*(sceneUnitsPerMeter??100),.1);
        low.visible=false;
        const update=lod.update;
        lod.update=function(camera){
          update.call(this,camera);
          for(const {object} of this.levels)object.visible=object===this.levels[this.getCurrentLevel()].object;
        };
        group.add(lod);
      }
      return group.children.length?group:null;
    },
    dispose(group){
      group.userData.unregisterTreads?.();
      group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
    }
  };
}

// Read-only footprints (world metres, {x,z,r,kind}) of landmark props that a walker cannot pass:
// tree trunks, curb benches and planters, shopfront pillars and the lookout deck's posts and rails.
// Same placement as the builders above; nothing is generated or moved here.
export function landmarkObstacles(data,features=landmarkFeatures(data)){
  const out=[],add=(x,z,r,kind)=>out.push({x,z,r,kind});
  for(const f of features){
    const [x,z]=f.p;
    if(f.kind==='acacia')add(x,z,Math.max(.2,.26*f.scale),'acacia');
    else if(f.kind==='bamboo')add(x,z,.4*f.scale,'bamboo');
    else if(f.kind==='curb'){
      const c=Math.cos(f.angle),s=Math.sin(f.angle),at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
      const [r,vs]=f.style==='bench'?[.4,[-.7,0,.7]]:f.style==='treePlanter'?[.52,[-.66,0,.66]]:
        f.style==='planter'?[.47,[-.55,0,.55]]:[.38,[-.3,.3]];
      for(const v of vs)add(...at(0,v),r,'curb_'+f.style);
    }else if(f.kind==='frontage'&&f.district===3&&f.depth>=1.2){
      // Pillars at each bay's left edge and at the last bay's right edge (see frontage()).
      const u=[(f.b[0]-f.a[0])/f.len,(f.b[1]-f.a[1])/f.len],count=Math.max(1,Math.round(f.len/4.4)),w=f.len/count;
      const spot=s=>add(f.a[0]+u[0]*s+f.n[0]*(f.depth-.12),f.a[1]+u[1]*s+f.n[1]*(f.depth-.12),.3,'frontage_pillar');
      for(let i=0;i<count;i++)spot(i*w+.08);
      spot(f.len-.08);
    }else if(f.kind==='lookout'){
      const c=Math.cos(f.angle),s=Math.sin(f.angle),at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
      for(const [u,v] of [[-2.7,-2],[2.7,-2],[2.7,2],[-2.7,2]])add(...at(u,v),.18,'lookout_post');
      for(const [a,d] of [[[-2.65,2],[-2.65,-2]],[[-2.65,-2],[2.65,-2]],[[2.65,-2],[2.65,2]]]){
        const n=Math.ceil(dist(a,d)/.5);
        for(let i=0;i<=n;i++)add(...at(...mix(a,d,i/n)),.07,'lookout_rail');
      }
    }
  }
  return out;
}
