import {load} from './adaptive_load.js';
// How much of his head to draw at each distance (owner 12/22: the iPad lagged; less hair detail).
// One index buffer holds the full head followed by far. Room ranges use whole strand suffixes.
// Distances are in head units, about 18 cm each.
export const NEAR=4,ROOM=22;
export const STRANDS=.4;
const CAP=89661;          // vertices below this are skin, brows, ears and the solid hair caps
// The last of them are seven single locks, thinner than a pixel. Without the loose hair round them
// (mid and far) they lay as dark lines and dashes across his forehead, so those levels leave them out.
export const LOCKS=89369;

export const EYE={x:.176,y:.122,rx:.085,ry:.033};
// The front of the face, where a turned triangle shows as a dark speck or smudge: eyes, nostrils, mouth.
export const onFace=(g,i)=>g.attributes.aDetail.getW(i)>.9&&Math.abs(g.attributes.position.getX(i))<.32
  &&g.attributes.position.getZ(i)>.24&&g.attributes.position.getY(i)>-.34&&g.attributes.position.getY(i)<.22;
// Smile strengths a triangle must survive (0 none, .74 at rest, 1.3 the most), with the lids as the shader
// holds them then: wide at rest, narrowed by a big smile.
export const SMILES=[[0,1],[.74,1],[.83,1],[.95,1]];
// Does this triangle face away from the normals of its own corners at any of those?
export function turned(g,a,b,c){
  const P=g.attributes.position.array,N=g.attributes.normal.array,S=g.attributes.aSmile.array,L=g.attributes.aBlink.array;
  a*=3;b*=3;c*=3;
  const nx=N[a]+N[b]+N[c],ny=N[a+1]+N[b+1]+N[c+1],nz=N[a+2]+N[b+2]+N[c+2];
  const ea=1-.05*Math.max(-1,Math.min(1,P[a]/.05)),eb=1-.05*Math.max(-1,Math.min(1,P[b]/.05)),ec=1-.05*Math.max(-1,Math.min(1,P[c]/.05));
  const wa=P[a]>0?-.26:-.18,wb=P[b]>0?-.26:-.18,wc=P[c]>0?-.26:-.18;
  for(let k=0;k<SMILES.length;k++){
    const smile=SMILES[k][0],wide=SMILES[k][1];
    const x=P[a]+S[a]*smile*ea+L[a]*wa*wide,y=P[a+1]+S[a+1]*smile*ea+L[a+1]*wa*wide,z=P[a+2]+S[a+2]*smile*ea+L[a+2]*wa*wide;
    const ux=P[b]+S[b]*smile*eb+L[b]*wb*wide-x,uy=P[b+1]+S[b+1]*smile*eb+L[b+1]*wb*wide-y,uz=P[b+2]+S[b+2]*smile*eb+L[b+2]*wb*wide-z;
    const vx=P[c]+S[c]*smile*ec+L[c]*wc*wide-x,vy=P[c+1]+S[c+1]*smile*ec+L[c+1]*wc*wide-y,vz=P[c+2]+S[c+2]*smile*ec+L[c+2]*wc*wide-z;
    const fx=uy*vz-uz*vy,fy=uz*vx-ux*vz,fz=ux*vy-uy*vx;
    if(fx*fx+fy*fy+fz*fz>1e-14&&fx*nx+fy*ny+fz*nz<0)return true;
  }
  return false;
}
// Merge vertices that share a small cell; keep the first one of each as it is.
export function simplify(g,index,cell){
  const p=g.attributes.position,d=g.attributes.aDetail,to=new Int32Array(p.count).fill(-1),cells=new Map(),out=[];
  // The corners of the face's own triangles stay where they are.
  const held=new Uint8Array(p.count);
  for(let i=0;i<index.length;i+=3)if(onFace(g,index[i])||onFace(g,index[i+1])||onFace(g,index[i+2]))held[index[i]]=held[index[i+1]]=held[index[i+2]]=1;
  const pick=i=>{
    let v=to[i];
    if(v>=0)return v;
    if(held[i])return to[i]=i;
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=d.getW(i);
    // Eyes and mouth keep twice the resolution of the rest. Skin never joins hair.
    const face=w>.9&&z>.24&&y<.2&&y>-.32&&Math.abs(x)<.28;
    const part=w>.9?face?0:1:w>0?2:w<-1.5?3:i<77296?4:i<79067?5:i<84218?6:7;
    // The eyeballs and the lid rims round them: merged as coarsely as the skin, the lids came out
    // jagged, with dark holes into the head, at the distance the rooms are seen from.
    const u=d.getX(i),h=d.getY(i);
    const rim=w<-1.5||w>0&&z>.24&&Math.abs(Math.abs(u)-EYE.x)<EYE.rx&&Math.abs(h-EYE.y)<EYE.ry;
    const c=rim?1e-5:face?cell/2:cell;
    const key=((part*512+Math.floor(x/c)+256)*512+Math.floor(y/c)+256)*512+Math.floor(z/c)+256;
    v=cells.get(key);
    if(v===undefined)cells.set(key,v=i);
    to[i]=v;
    return v;
  };
  for(let i=0;i<index.length;i+=3){
    const a=pick(index[i]),b=pick(index[i+1]),c=pick(index[i+2]);
    if(a!==b&&b!==c&&a!==c)out.push(a,b,c);
  }
  return out;
}

// The face is thinned by joining one point onto a neighbour, never where that would turn a triangle over (at
// rest or at any smile) or open a hole. Clustering it turned hundreds round the mouth, nose and eyes, which
// showed as smudges at the distance the rooms are seen from. A point keeps its own near-level normal.
function faceThinner(g,index){
  const p=g.attributes.position,d=g.attributes.aDetail,face=new Uint8Array(p.count),weld=new Map(),same=new Int32Array(p.count);
  const tri=[],around=new Map(),list=[];
  for(const i of index){
    if(face[i])continue;
    face[i]=onFace(g,i)?1:2;
    // The scan repeats some points: joined as one, or thinning one of the pair would tear the skin.
    const key=Math.round(p.getX(i)*1e5)+','+Math.round(p.getY(i)*1e5)+','+Math.round(p.getZ(i)*1e5);
    same[i]=weld.get(key)??i;
    if(same[i]===i)weld.set(key,i);
  }
  const of=v=>around.get(v)||around.set(v,[]).get(v);
  let count=0;
  for(let i=0;i<index.length;i+=3){
    const t=[same[index[i]],same[index[i+1]],same[index[i+2]]];
    if(t[0]===t[1]||t[1]===t[2]||t[0]===t[2])continue;
    for(const v of t)of(v).push(tri.length);
    tri.push(t);
    if(t.some(v=>face[v]===1))count++;
  }
  // Eyes and lid rims stay whole.
  const rim=i=>{const w=d.getW(i);return w<-1.5||Math.abs(Math.abs(d.getX(i))-EYE.x)<EYE.rx&&Math.abs(d.getY(i)-EYE.y)<EYE.ry;};
  for(const v of around.keys())if(face[v]===1&&!rim(v))list.push(v);
  list.sort((a,b)=>(a*.6180339887)%1-(b*.6180339887)%1);
  const length=(a,b)=>Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));
  const normal=(a,b,c)=>{
    const ux=p.getX(b)-p.getX(a),uy=p.getY(b)-p.getY(a),uz=p.getZ(b)-p.getZ(a),vx=p.getX(c)-p.getX(a),vy=p.getY(c)-p.getY(a),vz=p.getZ(c)-p.getZ(a);
    return [uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
  };
  // How many triangles share each edge from v.
  const edges=v=>{const m=new Map();for(const t of around.get(v))if(tri[t])for(const u of tri[t])if(u!==v)m.set(u,(m.get(u)||0)+1);return m;};
  const join=(v,u,shared)=>{
    for(const t of around.get(v)){
      const old=tri[t];
      if(!old||old.includes(u))continue;
      const next=old.map(i=>i===v?u:i),a=normal(...old),b=normal(...next);
      const la=Math.hypot(...a),lb=Math.hypot(...b);
      if(!lb||la&&a[0]*b[0]+a[1]*b[1]+a[2]*b[2]<.2*la*lb||turned(g,...next))return false;
    }
    for(const t of around.get(v)){
      const old=tri[t];
      if(!old)continue;
      if(old.includes(u)){if(old.some(i=>face[i]===1))count--;tri[t]=null;}
      else{tri[t]=old.map(i=>i===v?u:i);around.get(u).push(t);}
    }
    around.set(v,[]);
    return true;
  };
  // No edge of a point is shorter than this: spares looking again on every pass.
  const nearest=new Float32Array(p.count);
  return (target,longest)=>{
    for(let reach=longest/3;reach<longest*4&&count>target;reach*=1.6){
      const touched=new Set();
      for(const v of list){
        if(count<=target)break;
        if(nearest[v]>=reach||touched.has(v)||!around.get(v).length)continue;
        const near=edges(v),tries=[];
        let open=false,short=Infinity;
        for(const [u,uses] of near){
          if(uses===1)open=true;
          const far=length(u,v);
          if(far<short)short=far;
          if(far<reach)tries.push([far,u]);
        }
        nearest[v]=short;
        tries.sort((a,b)=>a[0]-b[0]);
        for(const [,u] of tries){
          // Along the edge of an opening only, and only where the two share just their two sides.
          if(open&&near.get(u)!==1)continue;
          const other=edges(u);
          let shared=0;
          for(const w of near.keys())if(other.has(w))shared++;
          if(shared>near.get(u))continue;
          if(join(v,u)){for(const w of near.keys()){touched.add(w);nearest[w]=0;}break;}
        }
      }
    }
    return tri.filter(Boolean).flat();
  };
}
// Far indices are stored as signed steps from the previous index.
export function unpackLevels(buffer){
  const steps=new Int32Array(buffer),far=new Uint32Array(steps.length);
  for(let i=0,v=0;i<steps.length;i++)far[i]=v+=steps[i];
  return {far};
}
export function packLevels(g){
  const {far}=g.userData.levels,ix=g.index.array,out=new Int32Array(far[1]);
  for(let i=0,v=0;i<out.length;i++){const n=ix[far[0]+i];out[i]=n-v;v=n;}
  return out;
}
// Eight azimuth sectors and two height bands about the head centre.
export function scalpSector(p,indices,start,end){
  let x=0,y=0,z=0,n=0;
  const seen=new Set();
  for(let k=start;k<end;k++)if(!seen.has(indices[k])){
    const i=indices[k];seen.add(i);x+=p.getX(i);y+=p.getY(i);z+=p.getZ(i);n++;
  }
  const angle=(Math.atan2(x/n,z/n-.045)-37*Math.PI/180+Math.PI*4)%(Math.PI*2);
  return Math.min(7,Math.floor(angle/(Math.PI/4)))+(y/n>=.30?8:0);
}
// Thinning leaves the open edges of the hair caps in saw teeth (his parting and hairline). Each point of such
// an edge on the upper head moves part of the way towards its two neighbours along it: no new triangles.
export function smoothHairEdges(g,index,passes=4){
  const p=g.attributes.position,d=g.attributes.aDetail,weld=new Map(),copies=new Map(),edges=new Map();
  const key=i=>{
    const k=Math.round(p.getX(i)*1e5)+','+Math.round(p.getY(i)*1e5)+','+Math.round(p.getZ(i)*1e5);
    if(!weld.has(k)){weld.set(k,i);copies.set(i,[]);}
    return weld.get(k);
  };
  const hair=i=>i<CAP&&d.getW(i)<-.5&&d.getW(i)>-1.5;
  const same=new Int32Array(p.count).fill(-1);
  for(let i=0;i<p.count&&i<CAP;i++)if(hair(i)){same[i]=key(i);copies.get(same[i]).push(i);}
  for(let i=0;i<index.length;i+=3){
    if(!hair(index[i])||!hair(index[i+1])||!hair(index[i+2]))continue;
    for(let j=0;j<3;j++){
      const a=same[index[i+j]],b=same[index[i+(j+1)%3]];
      if(a===b)continue;
      const e=Math.min(a,b)*p.count+Math.max(a,b);
      edges.set(e,(edges.get(e)||0)+1);
    }
  }
  const next=new Map(),of=v=>next.get(v)||next.set(v,[]).get(v);
  for(const [e,uses] of edges)if(uses===1){const a=Math.floor(e/p.count),b=e%p.count;of(a).push(b);of(b).push(a);}
  const moving=[...next.keys()].filter(v=>next.get(v).length===2&&p.getY(v)>.2);
  for(let pass=0;pass<passes;pass++){
    const to=moving.map(v=>{
      const [a,b]=next.get(v);
      return [0,1,2].map(k=>p.array[v*3+k]*.5+(p.array[a*3+k]+p.array[b*3+k])*.25);
    });
    moving.forEach((v,n)=>{for(const c of copies.get(v))p.setXYZ(c,...to[n]);});
  }
  return moving.length;
}
export function buildLevels(T,g,base,ready){
  const source=g.index.array;
  let split=base;
  while(split<source.length&&source[split]<CAP)split+=3;
  const solid=source.subarray(0,split);
  // One strand is one run of new vertices. Shuffle whole strands with a fixed sequence.
  const strands=[];
  let top=-1;
  for(let i=split;i<source.length;i+=3){
    if(Math.min(source[i],source[i+1],source[i+2])>top)strands.push([i,i]);
    strands[strands.length-1][1]=i+3;
    top=Math.max(top,source[i],source[i+1],source[i+2]);
  }
  const order=strands.map((s,i)=>[(i*.6180339887)%1,s]).sort((a,b)=>a[0]-b[0]);
  const kept=order.slice(0,Math.round(order.length*STRANDS)).map(e=>e[1]);
  
  const capped=solid.filter((_,i)=>{const t=i-i%3;return solid[t]<LOCKS||solid[t]>=CAP});
  // The rest a touch coarser than before pays for the whole eyes kept above.
  // Face triangles as before (13,400 mid and 7,000 far), thinned without folding.
  let mid,far;
  if(ready){far=ready.far;mid=null;}
  else{
    mid=faceThinner(g,simplify(g,capped,.020))(13400,.016);
    far=faceThinner(g,simplify(g,mid,.040))(7040,.032);
  }
  // Interleave sectors by their fraction of the full set. The tail of this
  // ordering has approximately the same sector proportions as the whole.
  const bins=Array.from({length:16},()=>[]);
  for(const strand of kept){
    const [a,b]=strand;
    bins[scalpSector(g.attributes.position,source,a,b)].push(strand);
  }
  // A very small tail needs enough whole strands to represent even the
  // sparsest occupied sector. Allocate proportional quotas with a 40% bound.
  const total=kept.length;
  let quota,number=20;
  for(;number<=total;number++){
    const low=bins.map(b=>b.length?Math.ceil(number*b.length/total*.6):0);
    const high=bins.map(b=>Math.floor(number*b.length/total*1.4));
    if(low.some((v,i)=>v>high[i])||low.reduce((a,b)=>a+b,0)>number||high.reduce((a,b)=>a+b,0)<number)continue;
    quota=bins.map((b,i)=>Math.max(low[i],Math.min(high[i],Math.round(number*b.length/total))));
    while(quota.reduce((a,b)=>a+b,0)<number){
      let best=-1;
      for(let i=0;i<16;i++)if(quota[i]<high[i]&&(best<0||number*bins[i].length/total-quota[i]>number*bins[best].length/total-quota[best]))best=i;
      quota[best]++;
    }
    while(quota.reduce((a,b)=>a+b,0)>number){
      let best=-1;
      for(let i=0;i<16;i++)if(quota[i]>low[i]&&(best<0||quota[i]-number*bins[i].length/total>quota[best]-number*bins[best].length/total))best=i;
      quota[best]--;
    }
    break;
  }
  const balanced=[],tinyStrands=[];
  bins.forEach((bin,sector)=>{
    // Short strands keep the tiny tier inexpensive. Break ties by source position.
    bin.sort((a,b)=>(a[1]-a[0])-(b[1]-b[0])||a[0]-b[0]);
    tinyStrands.push(...bin.splice(0,quota[sector]));
    bin.sort((a,b)=>((a[0]*.6180339887)%1)-((b[0]*.6180339887)%1));
    bin.forEach((strand,i)=>balanced.push([(i+.5)/bin.length,strand]));
  });
  balanced.sort((a,b)=>a[0]-b[0]);
  balanced.push(...tinyStrands.map(strand=>[0,strand]));
  const hair=kept.reduce((n,s)=>n+s[1]-s[0],0);
  const index=new Uint32Array(split+hair+far.length);
  index.set(solid);
  let at=split;
  const boundaries=[at];
  for(const [, [a,b]] of balanced){
    index.set(source.subarray(a,b),at);at+=b-a;boundaries.push(at);
  }
  index.set(far,at);
  // Pick a whole-strand boundary nearest the desired number of triangles.
  const tailStart=triangles=>boundaries.reduce((best,n)=>
    Math.abs(at-n-triangles*3)<Math.abs(at-best-triangles*3)?n:best,at);
  const room=tailStart(hair/6),light=tailStart(hair/12),tiny=at-tinyStrands.reduce((n,[a,b])=>n+b-a,0);
  if(!g.userData.baked){
    const edges=mid||faceThinner(g,simplify(g,capped,.020))(13400,.016);
    smoothHairEdges(g,edges);
  }
  g.setIndex(new T.BufferAttribute(index,1));
  g.userData.levels={near:[0,at],room:[room,at+far.length-room],
    light:[light,at+far.length-light],tiny:[tiny,at+far.length-tiny],
    far:[at,far.length],strands:strands.length,kept:kept.length,strandRanges:boundaries.slice(1).map((end,i)=>[boundaries[i],end])};

}
// A device that falls behind changes over closer to him.
export const levelAt=(distance,strain=load.strain)=>{
  if(distance*(1+.35*strain)<NEAR)return 'near';
  if(distance>=ROOM)return 'far';
  if(strain>=2&&distance>=4.7)return 'tiny';
  if(strain>=1&&distance>=8)return 'light';
  return 'room';
};
