// His clothes lie on a real man's shape: the CC0 male of the Blender Studio human base meshes, stood in this
// figure's bind pose. tools/blender/body_fit.mjs draped every garment ring over it and stored how far each
// vertex moves (body_fit_data.js). Triangles and joint weights stay as they are, so nothing costs more to draw.
import {STEP,PARTS} from './body_fit_data.js';

export const bodyFit={on:true};   // the fitting tool measures the figure without it

function moves(text){
  const raw=atob(text),out=new Int8Array(raw.length);
  for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)<<24>>24;
  return out;
}
/** Move the merged figure (and the straps of his pack) onto the body. Returns how many parts were fitted. */
export function applyBodyFit(geometry,parts,pack=null){
  if(!bodyFit.on)return 0;
  const p=geometry.attributes.position.array,n=geometry.attributes.normal.array,index=geometry.index.array,seen={},fitted=[];
  for(const part of parts){
    const nth=seen[part.name]=(seen[part.name]??-1)+1,text=PARTS[part.name+':'+nth];
    if(!text)continue;
    const count=part.vertexCount*(part.doubleSided?2:1),d=moves(text);
    if(d.length!==count*3)continue;      // another cut of this garment: leave it as sewn
    for(let i=0,k=3*part.vertexStart;i<d.length;i++,k++)p[k]+=d[i]*STEP;
    fitted.push(part);
  }
  // New normals, shared by vertices that stand in the same place (the seam of each tube).
  for(const {vertexStart,vertexCount,doubleSided,indexStart,indexCount} of fitted){
    if(doubleSided)continue;             // a thin leaf keeps its two faces
    const at=new Map(),slot=new Int32Array(vertexCount),sum=[];
    for(let i=0;i<vertexCount;i++){
      const k=3*(vertexStart+i),key=Math.round(p[k]*4e3)+','+Math.round(p[k+1]*4e3)+','+Math.round(p[k+2]*4e3);
      if(!at.has(key)){at.set(key,sum.length/3);sum.push(0,0,0);}
      slot[i]=at.get(key);
    }
    for(let t=indexStart;t<indexStart+indexCount;t+=3){
      const a=3*index[t],b=3*index[t+1],c=3*index[t+2];
      const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      for(let e=0;e<3;e++){const s=3*slot[index[t+e]-vertexStart];sum[s]+=x;sum[s+1]+=y;sum[s+2]+=z;}
    }
    for(let i=0;i<vertexCount;i++){
      const s=3*slot[i],l=Math.hypot(sum[s],sum[s+1],sum[s+2]);if(l<1e-12)continue;
      for(let e=0;e<3;e++)n[3*(vertexStart+i)+e]=sum[s+e]/l;
    }
  }
  const strap=pack&&PARTS['hike-pack'];
  if(strap){
    const q=pack.attributes.position,d=moves(strap);
    if(d.length===q.count*3){for(let i=0;i<d.length;i++)q.array[i]+=d[i]*STEP;q.needsUpdate=true;}
  }
  return fitted.length;
}
