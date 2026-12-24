import {clipStaticBatch} from './clip_static.js';
import {buildPavement} from '../../walk3d/pedestrian.js';
import {disposeGeometry} from '../world.js';

// Zebra bars stop at the carriageway: mapped crossing lines often run on past the kerb onto the grass. A bar piece
// straddling the edge is cut at the kerb line. A crossing with no carriageway under
// it at all (a narrow lane) keeps its paint.
export function clipZebra(roads,crosswalks,batch,ground=()=>0,paint=0xfffdf1){
  const segs=[];
  for(const r of roads)if(r.w>=4&&r.k!=='steps')for(let i=1;i<r.p.length;i++){
    const a=r.p[i-1],b=r.p[i];
    if(crosswalks.some(c=>Math.min(a[0],b[0])-40<c.p[0][0]&&Math.max(a[0],b[0])+40>c.p[0][0]&&
      Math.min(a[1],b[1])-40<c.p[0][1]&&Math.max(a[1],b[1])+40>c.p[0][1]))segs.push([a,b,r.w/2]);
  }
  const on=(x,z)=>segs.some(([a,b,half])=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=half;
  });
  const covered=crosswalks.filter(c=>{for(let t=0;t<=1;t+=.05)if(on(c.p[0][0]+(c.p[1][0]-c.p[0][0])*t,c.p[0][1]+(c.p[1][1]-c.p[0][1])*t))return true;return false;});
  const near=(x,z,c)=>{
    const [a,b]=c.p,dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<=(c.w??4)/2+.1;
  };
  const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2);
  // Where an edge leaves the asphalt, find the kerb line on it by bisection. New points stay draped: they keep the
  // paint's lift over the ground, not a straight line between the two ends.
  const lift=p=>p[1]-ground(p[0],p[2]);
  const edge=(inside,outside)=>{
    let p=inside,q=outside;
    for(let k=0;k<8;k++){const m=mid(p,q);m[1]=ground(m[0],m[2])+(lift(p)+lift(q))/2;if(on(m[0],m[2]))p=m;else q=m;}
    return p;
  };
  function clip(q,color){
    const keep=[];
    q.forEach((p,i)=>{
      const n=q[(i+1)%q.length],a=on(p[0],p[2]),b=on(n[0],n[2]);
      if(a)keep.push(p);
      if(a!==b)keep.push(a?edge(p,n):edge(n,p));
    });
    for(let i=1;i+1<keep.length;i+=2)batch.quad(keep[0],keep[i],keep[i+1],keep[i+2]??keep[i+1],color);
  }
  return {...batch,quad(a,b,c,d,color){
    const x=(a[0]+c[0])/2,z=(a[2]+c[2])/2;
    if(color!==paint||!covered.some(o=>near(x,z,o)))batch.quad(a,b,c,d,color);
    else clip([a,b,c,d],color);
  }};
}

// The two halves of a divided road are mapped as two crossing lines that run past each other in the middle, so their
// bars were painted twice, out of step. The later line is cut back to the part no earlier line already paints.
export function trimOverlaps(crosswalks){
  const kept=[];
  return crosswalks.map(c=>{
    const [a,b]=c.p,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const near=kept.filter(k=>{
      const [u,v]=k.p,ex=v[0]-u[0],ez=v[1]-u[1];
      return Math.abs(dx*ex+dz*ez)>.97*len*Math.hypot(ex,ez);
    });
    const painted=t=>near.some(k=>{
      const [u,v]=k.p,ex=v[0]-u[0],ez=v[1]-u[1],x=a[0]+dx*t-u[0],z=a[1]+dz*t-u[1];
      const s=(x*ex+z*ez)/(ex*ex+ez*ez);
      return s>0&&s<1&&Math.abs(x*ez-z*ex)/Math.hypot(ex,ez)<(k.w??2.8)*.75;
    });
    let best=[0,0],from=0;
    const n=Math.ceil(len/.1);
    for(let i=0;i<=n;i++){
      if(painted(i/n)){from=(i+1)/n;continue;}
      if(i/n-from>best[1]-best[0])best=[from,i/n];
    }
    const at=t=>[a[0]+dx*t,a[1]+dz*t];
    const out=best[0]===0&&best[1]===1?c:{...c,p:[at(best[0]),at(best[1])]};
    if((best[1]-best[0])*len>.8){kept.push(out);return out;}
    return null;
  });
}

// Split sidewalk spans into nearby batches while retaining their road indices.
export function pavementLayer(){
  let tiles,excluded;
  function regions({data,streetscapeCrossings}){
    if(tiles&&excluded===streetscapeCrossings)return tiles;
    excluded=streetscapeCrossings;
    const map=new Map(),size=250;
    function tile(points,pad=3){
      const x=points.reduce((n,p)=>n+p[0],0)/points.length,z=points.reduce((n,p)=>n+p[1],0)/points.length;
      const key=Math.floor(x/size)+','+Math.floor(z/size);
      if(!map.has(key))map.set(key,{key,sidewalks:[],crosswalks:[],bounds:[Infinity,Infinity,-Infinity,-Infinity]});
      const t=map.get(key);
      for(const [a,b] of points){
        t.bounds[0]=Math.min(t.bounds[0],a-pad);t.bounds[1]=Math.min(t.bounds[1],b-pad);
        t.bounds[2]=Math.max(t.bounds[2],a+pad);t.bounds[3]=Math.max(t.bounds[3],b+pad);
      }
      return t;
    }
    for(const sw of data.sidewalks){
      const parts=new Map();
      for(let span of sw.spans){
        // Derived offsets overshoot the crossing at the divided boulevard.
        // Stop both ramp ends at the corner instead of paving across traffic.
        if(sw.id==='sidewalk:23759366:1'&&span[0]===2)span=[2,.81,1];
        if(sw.id==='sidewalk:1323084279:1'&&span[0]===27)continue;
        const i=span[0],t=tile([sw.p[i],sw.p[i+1]]);
        if(!parts.has(t.key)){const part={...sw,spans:[]};parts.set(t.key,part);t.sidewalks.push(part);}
        parts.get(t.key).spans.push(span);
      }
    }
    const trimmed=trimOverlaps(data.crosswalks);
    for(const [n,c] of data.crosswalks.entries()){
      const t=tile(c.p),bars=trimmed[n];
      // Keep the original tile's crossing inputs for sidewalk ramps even when
      // streetscape owns the zebra geometry.
      if(excluded?.has(c.id)||bars!==c){
        (t.rampCrosswalks??=[...t.crosswalks]).push(c);
        if(bars&&!excluded?.has(c.id))t.crosswalks.push(bars);
      }else{
        t.crosswalks.push(c);
        if(t.rampCrosswalks)t.rampCrosswalks.push(c);
      }
    }
    return tiles=[...map.values()];
  }
  const nearest=(x,z,a,b)=>{
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
    return [Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz),t];
  };
  return {id:'pavement',region:regions,minDist:0,maxDist:350,
    build({THREE:T,data,ground,roadMaterial},tile,roadPositions){
      const pos=[],colors=[],uv=[],palette=new Map();
      const batch={finish:()=>[],quad(a,b,c,d,color){
        if(!palette.has(color))palette.set(color,new T.Color(color));
        const col=palette.get(color);
        // Follow the mapped sidewalk quads around corners. Negative V in
        // the shared road material marks slabs; leave kerbs and paint alone.
        const slab=color===0xd5cbb8||color===0xded5c4,kerb=color===0xf4efe0,gutter=color===0x8f8a80;
        // A whole number per quad, so that the shader can give every slab and kerb stone its own tone.
        const id=Math.abs(Math.round(a[0]*3.1+a[2]*7.7))%61;
        for(const p of [a,b,c,a,c,d]){
          pos.push(...p);colors.push(col.r,col.g,col.b);
          if(slab)uv.push(id+(p===b||p===c?1:0),p===c||p===d?-2:-1);
          else if(kerb||gutter)uv.push(id+(p===b||p===c?.5:0),kerb?-1.75:-1.25);
          else uv.push(0,0);
        }
      }};
      if(tile.rampCrosswalks){
        // Build sidewalks with the original ramp inputs, suppressing only
        // zebra quads. Emit the remaining road-owned crossings separately.
        const sidewalks={finish:batch.finish,quad(a,b,c,d,color){
          if(color!==0xfffdf1)batch.quad(a,b,c,d,color);
        }};
        buildPavement({roads:data.roads,sidewalks:tile.sidewalks,crosswalks:tile.rampCrosswalks},sidewalks,ground,nearest);
        buildPavement({roads:data.roads,sidewalks:[],crosswalks:tile.crosswalks,roadPositions},clipZebra(data.roads,tile.crosswalks,batch,ground),ground,nearest);
      }else{
        buildPavement({roads:data.roads,sidewalks:tile.sidewalks,crosswalks:tile.crosswalks,roadPositions},
          clipZebra(data.roads,tile.crosswalks,batch,ground),ground,nearest);
      }
      if(!pos.length)return null;
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
      g.setAttribute('trailUV',new T.Float32BufferAttribute(uv,2));
      const mesh=new T.Mesh(g,roadMaterial);
      return clipStaticBatch?.(T,mesh)??mesh;
    },dispose:disposeGeometry};
}
