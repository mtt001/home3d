import {load} from './adaptive_load.js';
// How much of his head to draw at each distance (owner 12/22: the iPad lagged; less hair detail).
// One index buffer holds four runs, so a level is only a draw range:
//   [skin, ears and hair caps][strands, evenly thinned in any prefix][mid][far]
// Distances are in head units, about 18 cm each.
export const NEAR=4,MID=8;
export const STRANDS=.4;
const CAP=89661;          // vertices below this are skin, brows, ears and the solid hair caps
// The last of them are seven single locks, thinner than a pixel. Without the loose hair round them
// (mid and far) they lay as dark lines and dashes across his forehead, so those levels leave them out.
export const LOCKS=89369;

export const EYE={x:.176,y:.122,rx:.085,ry:.033};
// Merge vertices that share a small cell; keep the first one of each as it is.
export function simplify(g,index,cell){
  const p=g.attributes.position,d=g.attributes.aDetail,to=new Int32Array(p.count).fill(-1),cells=new Map(),out=[];
  const pick=i=>{
    let v=to[i];
    if(v>=0)return v;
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

export function buildLevels(T,g,base){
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
  const mid=simplify(g,capped,.020),far=simplify(g,capped,.040);
  const hair=kept.reduce((n,s)=>n+s[1]-s[0],0);
  const index=new Uint32Array(split+hair+mid.length+far.length);
  index.set(solid);
  let at=split;
  for(const [a,b] of kept){index.set(source.subarray(a,b),at);at+=b-a;}
  index.set(mid,at);index.set(far,at+mid.length);
  g.setIndex(new T.BufferAttribute(index,1));
  g.userData.levels={near:[0,at],mid:[at,mid.length],far:[at+mid.length,far.length],strands:strands.length,kept:kept.length};
}
// A device that falls behind changes over closer to him.
export const levelAt=(distance,strain=load.strain)=>{
  const d=distance*(1+.35*strain);
  return d<NEAR?'near':d<MID?'mid':'far';
};
