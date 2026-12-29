import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodePortrait} from '../../docs/owner_portrait.js';
import {unpackLevels} from '../../docs/portrait_lod.js';
const T=await import(process.env.THREE_MODULE);
const ab=n=>Uint8Array.from(gunzipSync(readFileSync('docs/assets/'+n))).buffer;
const g=decodePortrait(T,ab('owner-v7-b1.bin'),unpackLevels(ab('owner-v7-r5-levels.bin')),true);
const p=g.attributes.position,d=g.attributes.aDetail,ix=g.index.array;
for(const level of ['near','room','far']){
 let holes=0,uncovered=0,total=0,examples=[],regions={};
 for(const angle of [-45,0,45]){
  const t=angle*Math.PI/180,C=Math.cos(t),S=Math.sin(t),N=57,M=72;
  const depth=new Float64Array(N*M).fill(-Infinity),kind=new Float32Array(N*M),where=new Array(N*M);
  const [start,count]=g.userData.levels[level];
  for(let k=start;k<start+count;k+=3){
   const ids=[ix[k],ix[k+1],ix[k+2]],v=ids.map(i=>[p.getX(i)*C+p.getZ(i)*S,p.getY(i),p.getX(i)*S-p.getZ(i)*C]);
   const [a,b,c]=v,ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-a[0],vy=c[1]-a[1],det=ux*vy-uy*vx;
   if(Math.abs(det)<1e-12)continue;
   const x0=Math.max(0,Math.ceil((Math.min(...v.map(q=>q[0]))+.28)/.01)),x1=Math.min(N-1,Math.floor((Math.max(...v.map(q=>q[0]))+.28)/.01));
   const y0=Math.max(0,Math.ceil((Math.min(...v.map(q=>q[1]))+.09)/.01)),y1=Math.min(M-1,Math.floor((Math.max(...v.map(q=>q[1]))+.09)/.01));
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    const dx=-.28+x*.01-a[0],dy=-.09+y*.01-a[1],u=(dx*vy-dy*vx)/det,w=(ux*dy-uy*dx)/det;
    if(u<0||w<0||u+w>1)continue;
    const z=a[2]+u*(b[2]-a[2])+w*(c[2]-a[2]),n=y*N+x;
    if(z>depth[n]){depth[n]=z;kind[n]=d.getW(ids[0])*(1-u-w)+d.getW(ids[1])*u+d.getW(ids[2])*w;where[n]=[0,1,2].map(j=>p.array[3*ids[0]+j]*(1-u-w)+p.array[3*ids[1]+j]*u+p.array[3*ids[2]+j]*w);}
   }
  }
  for(let n=0;n<depth.length;n++)if(Number.isFinite(depth[n])){
   total++;if(kind[n]>=-.5){holes++;if(!(where[n][2]<.035||where[n][1]>.17&&where[n][2]<.11)){uncovered++;console.error(level,where[n]);}const key=[Math.round(where[n][2]*10)/10,Math.round(where[n][1]*10)/10].join(",");regions[key]=(regions[key]||0)+1;if(examples.length<8)examples.push([angle,+(n%N*.01-.28).toFixed(2),+(Math.floor(n/N)*.01-.09).toFixed(2),+kind[n].toFixed(2),where[n]]);}
  }
 }
 assert.equal(uncovered,0,level+' uncovered scalp samples');
 console.log(JSON.stringify({level,total,holes,uncovered}));
}
