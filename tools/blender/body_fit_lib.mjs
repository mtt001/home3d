// Rays against the posed CC0 body (body_pose.py), one limb at a time, on a plain grid.
import {readFileSync} from 'node:fs';
export function bodyRays(file){
  const {pos,label,tri}=JSON.parse(readFileSync(file));
  const share=(i,re)=>Object.entries(label[i]).reduce((s,[n,w])=>s+(re.test(n)?w:0),0);
  function limb(re,min=.5){
    const cell=5,grid=new Map(),list=[];
    for(const t of tri){
      if((share(t[0],re)+share(t[1],re)+share(t[2],re))/3<min)continue;
      const k=list.push(t.map(i=>pos[i]))-1,lo=[0,1,2].map(a=>Math.floor(Math.min(...t.map(i=>pos[i][a]))/cell)),hi=[0,1,2].map(a=>Math.floor(Math.max(...t.map(i=>pos[i][a]))/cell));
      for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){const key=x+','+y+','+z;(grid.get(key)??grid.set(key,[]).get(key)).push(k);}
    }
    /** Farthest hit within `reach` from o along the unit vector d, or null. */
    return (o,d,reach=45)=>{
      let best=null;const seen=new Set(),cells=new Set();
      for(let s=0;s<=reach;s+=1.2){
        const key=[0,1,2].map(a=>Math.floor((o[a]+d[a]*s)/cell)).join(',');if(cells.has(key))continue;cells.add(key);
        for(const k of grid.get(key)??[]){
          if(seen.has(k))continue;seen.add(k);
          const [a,b,c]=list[k],e1=b.map((v,i)=>v-a[i]),e2=c.map((v,i)=>v-a[i]);
          const p=[d[1]*e2[2]-d[2]*e2[1],d[2]*e2[0]-d[0]*e2[2],d[0]*e2[1]-d[1]*e2[0]],det=e1[0]*p[0]+e1[1]*p[1]+e1[2]*p[2];
          if(Math.abs(det)<1e-9)continue;
          const s0=o.map((v,i)=>v-a[i]),u=(s0[0]*p[0]+s0[1]*p[1]+s0[2]*p[2])/det;if(u<-1e-6||u>1+1e-6)continue;
          const q=[s0[1]*e1[2]-s0[2]*e1[1],s0[2]*e1[0]-s0[0]*e1[2],s0[0]*e1[1]-s0[1]*e1[0]],v=(d[0]*q[0]+d[1]*q[1]+d[2]*q[2])/det;if(v<-1e-6||u+v>1+1e-6)continue;
          const t=(e2[0]*q[0]+e2[1]*q[1]+e2[2]*q[2])/det;if(t>.05&&t<reach&&(best===null||t>best))best=t;
        }
      }
      return best;
    };
  }
  return {limb,pos,label};
}
