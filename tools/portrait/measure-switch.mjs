import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodePortrait} from '../../docs/owner_portrait.js';
import {unpackLevels} from '../../docs/portrait_lod.js';
const T=await import(process.env.THREE_MODULE);
const ab=n=>Uint8Array.from(gunzipSync(readFileSync('docs/assets/'+n))).buffer;
const g=decodePortrait(T,ab('owner-v7-b1.bin'),unpackLevels(ab('owner-v7-r5-levels.bin')),true);
const p=g.attributes.position,d=g.attributes.aDetail,ix=g.index.array;
const focal=1032/(2*Math.tan(Math.PI/8)),v=()=>new T.Vector3(),a=v(),b=v(),c=v(),q=v(),tri=new T.Triangle();
for(const level of ['far','closeRoom']){
 const [start,count]=g.userData.levels[level],verts=new Set(ix.subarray(0,g.userData.levels.near[1]));
 let max=0,face=0,outline=0;
 for(const i of verts){
  if(i>=89661||i%251)continue;
  q.fromBufferAttribute(p,i);
  let best=Infinity,closest=v();
  for(let k=start;k<start+count;k+=3){
   const ia=ix[k],ib=ix[k+1],ic=ix[k+2];
   // Restrict to nearby triangles in object space.
   if(Math.abs(p.getY(ia)-q.y)>.15||Math.abs(p.getX(ia)-q.x)>.15)continue;
   tri.a.fromBufferAttribute(p,ia);tri.b.fromBufferAttribute(p,ib);tri.c.fromBufferAttribute(p,ic);
   tri.closestPointToPoint(q,a);
   const dist=a.distanceToSquared(q);
   if(dist<best){best=dist;closest.copy(a);}
  }
  if(!Number.isFinite(best))continue;
  const project=(r,t)=>{const x=r.x*Math.cos(t)+r.z*Math.sin(t),z=-r.x*Math.sin(t)+r.z*Math.cos(t),y=r.y;return [focal*x/(4-z),focal*y/(4-z)]};
  for(const t of [0,Math.PI/4,Math.PI/2,Math.PI]){
   const u=project(q,t),w=project(closest,t),err=Math.hypot(u[0]-w[0],u[1]-w[1]);
   max=Math.max(max,err);
   if(d.getW(i)>.5&&Math.abs(d.getX(i))<.27&&d.getY(i)>-.27&&d.getY(i)<.18)face=Math.max(face,err);
   else outline=Math.max(outline,err);
  }
 }
 console.log({level,maxPx:max,facePx:face,otherPx:outline});
}
