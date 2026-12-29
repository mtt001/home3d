import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodePortrait} from './owner_portrait.js';
import {closeLids} from '../tools/portrait/close-lids.mjs';
import {createSculpt} from '../tools/portrait/sculpt-head.mjs';
import {unpackLevels} from './portrait_lod.js';

const three=process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE;
const ab=n=>Uint8Array.from(gunzipSync(readFileSync(new URL('./assets/'+n,import.meta.url)))).buffer;
let fixture;
async function get(){
  if(!fixture){
    const T=await import(three),levels=unpackLevels(ab('owner-v7-b1-levels.bin'));
    fixture={T,old:decodePortrait(T,ab('owner-v7-r5.bin'),levels),
      next:decodePortrait(T,ab('owner-v7-b1.bin'),levels,true)};
  }
  return fixture;
}

test('B preserves all indices and transports blink and smile endpoints', {skip:!three},async()=>{
  const {old,next}=await get(),sculpt=createSculpt('B');
  // Strand order follows the sculpted position. Compare complete triangle multisets.
  const triangles=g=>{
    const [start,count]=g.userData.levels.near,ix=g.index.array,out=[];
    for(let i=start;i<start+count;i+=3)out.push(ix[i]+','+ix[i+1]+','+ix[i+2]);
    return out.sort();
  };
  assert.deepEqual(triangles(next),triangles(old));
  const p=old.attributes.position,q=next.attributes.position,d=old.attributes.aDetail;
  const expected=old.clone();
  const ep=expected.attributes.position,eb=expected.attributes.aBlink,es=expected.attributes.aSmile;
  for(let i=0;i<ep.count;i++){
    const xyz=[ep.getX(i),ep.getY(i),ep.getZ(i)],q=sculpt(...xyz);
    for(const f of [eb,es]){
      const end=sculpt(...xyz.map((v,k)=>v+f.array[3*i+k]));
      f.setXYZ(i,...end.map((v,k)=>v-q[k]));
    }
    ep.setXYZ(i,...q);
  }
  closeLids(expected);
  let max=0,lids=0;
  for(let i=0;i<p.count;i++){
    for(const field of ['position','aBlink','aSmile']){
      const a=expected.attributes[field],b=next.attributes[field];
      const err=Math.hypot(...[0,1,2].map(k=>a.array[3*i+k]-b.array[3*i+k]));
      max=Math.max(max,err);
      if(field==='aBlink'&&Math.abs(d.getX(i))>.09&&Math.abs(d.getX(i))<.27&&Math.abs(d.getY(i)-.127)<.05)lids++;
    }
  }
  assert.ok(lids>1000);
  assert.ok(max<.00003,'maximum endpoint error '+max);
});

test('cap press keeps hair inside the crown, including the rim', {skip:!three},async()=>{
  const {next}=await get(),{position:p,aDetail:d}=next.attributes;
  let count=0,max=0;
  for(let i=0;i<p.count;i++){
    if(d.getW(i)>=-.5||d.getW(i)<-1.5)continue;
    let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const q=[x/.4967,(y-.1)/.575,(z-.045)/.4773],r=Math.hypot(...q);
    const rim=1.36-.13*q[2]/Math.max(.001,Math.hypot(q[0],q[2]));
    const theta=Math.acos(Math.max(-1,Math.min(1,q[1]/Math.max(r,.001))));
    const u=Math.max(0,Math.min(1,(theta-rim)/.08)),under=1-u*u*(3-2*u);
    const f=1+(Math.min(1,.965/Math.max(r,.001))-1)*under;
    x*=f;y=.1+(y-.1)*f;z=.045+(z-.045)*f;
    const az=Math.atan2(x/(.462*1.075),(z-.045)/(.444*1.075));
    const edge=1.36-.13*Math.cos(az),t=Math.acos(Math.max(-1,Math.min(1,(y-.1)/.575)));
    if(t>edge||y>.675)continue;
    const radius=Math.hypot(x/(.462*1.075),(z-.045)/(.444*1.075));
    max=Math.max(max,radius-Math.sin(t)**.78);count++;
  }
  assert.ok(count>10000);
  assert.ok(max<.001,'maximum crown penetration '+max);
});

test('closed lids overlap across both eyes and stay in front of the globe at every level', {skip:!three},async()=>{
  const {next:g}=await get(),{position:p,aBlink:b,aDetail:d,aZone:zone}=g.attributes,ix=g.index.array;
  const smile=g.attributes.aSmile;
  for(const expression of [.60,.83,.95]){
  const point=i=>{
    const strength=expression*(1-.05*Math.max(-1,Math.min(1,p.getX(i)/.05)));
    return [p.getX(i)+b.getX(i)+smile.getX(i)*strength,
      p.getY(i)+b.getY(i)+smile.getY(i)*strength,p.getZ(i)+b.getZ(i)+smile.getZ(i)*strength];
  };
  const eyes=[];
  for(let t=0;t<g.userData.levels.near[1];t+=3){
    const ids=[ix[t],ix[t+1],ix[t+2]];
    if(ids.every(i=>d.getW(i)<-1.5))eyes.push(ids.map(point));
  }
  let checked=0,worstDepth=0;
  for(let i=0;i<p.count;i++){
    if(d.getW(i)<=.5||p.getZ(i)<.32||Math.abs(Math.abs(d.getX(i))-.176)>.08||Math.abs(d.getY(i)-.127)>.045)continue;
    const [x,y,z]=point(i);
    for(const [a,c,e] of eyes){
      const ux=c[0]-a[0],uy=c[1]-a[1],vx=e[0]-a[0],vy=e[1]-a[1],det=ux*vy-uy*vx;
      if(Math.abs(det)<1e-12)continue;
      const s=((x-a[0])*vy-(y-a[1])*vx)/det,t=(ux*(y-a[1])-uy*(x-a[0]))/det;
      if(s>=0&&t>=0&&s+t<=1){checked++;worstDepth=Math.max(worstDepth,a[2]+s*(c[2]-a[2])+t*(e[2]-a[2])-z);}
    }
  }
  assert.ok(checked>20);
  assert.ok(worstDepth<.0001,'lid behind globe '+worstDepth);
  for(const level of ['near','room','far']){
    const [start,count]=g.userData.levels[level];
    for(const sign of [-1,1]){
      const upper=[],lower=[];
      for(let t=start;t<start+count;t+=3){
        const ids=[ix[t],ix[t+1],ix[t+2]];
        if(!ids.every(i=>d.getW(i)>.5&&sign*d.getX(i)>.09&&sign*d.getX(i)<.27&&Math.abs(d.getY(i)-.127)<.065&&p.getZ(i)>.32))continue;
        const by=ids.reduce((s,i)=>s+b.getY(i),0)/3,z=ids.reduce((s,i)=>s+zone.getX(i),0)/3;
        if(by<-.002&&z>.45)upper.push(ids.map(point));
        if(by>.001)lower.push(ids.map(point));
      }
      const span=(tris,x)=>{
        let lo=Infinity,hi=-Infinity;
        for(const v of tris)for(let j=0;j<3;j++){
          const a=v[j],c=v[(j+1)%3];
          if((a[0]<=x&&c[0]>x)||(c[0]<=x&&a[0]>x)){
            const y=a[1]+(c[1]-a[1])*(x-a[0])/(c[0]-a[0]);lo=Math.min(lo,y);hi=Math.max(hi,y);
          }
        }
        return [lo,hi];
      };
      let samples=0,worst=-Infinity;
      const xs=[...new Set([...upper,...lower].flatMap(tri=>tri.map(v=>v[0])))]
        .filter(x=>sign*x>.10&&sign*x<.26).sort((a,b)=>a-b);
      for(let j=0;j<xs.length;j++){
        const x=xs[j]+1e-10;
        const u=span(upper,x),l=span(lower,x);
        if(!Number.isFinite(u[0])||!Number.isFinite(l[1]))continue;
        samples++;worst=Math.max(worst,u[0]-l[1]);
      }
      assert.ok(samples>80,level+' has both lid rims');
      assert.ok(worst<.0001,level+' residual gap '+worst);
    }
  }
  }
});

test('the two mouth corners lift together at rest and in a smile', {skip:!three},async()=>{
  const {next:g}=await get(),{position:p,aDetail:d,aSmile:s}=g.attributes;
  for(const expression of [.60,.83,.95]){
    const sums=[0,0],counts=[0,0];
    for(let i=0;i<p.count;i++){
      const x=d.getX(i);
      if(d.getW(i)<.5||p.getZ(i)<.3||Math.abs(Math.abs(x)-.14)>.012||Math.abs(d.getY(i)+.216)>.018)continue;
      const side=x>0?1:0,w=expression*(1-.05*Math.max(-1,Math.min(1,p.getX(i)/.05)));
      sums[side]+=s.getY(i)*w;counts[side]++;
    }
    assert.ok(counts.every(n=>n>100));
    const lift=sums.map((v,i)=>v/counts[i]);
    assert.ok(lift.every(v=>v>0));
    assert.ok(Math.abs(lift[0]-lift[1])<.0015,'corner lift '+lift);
  }
});

test('yawn closes the eyes without opening the mouth', {skip:!three},async()=>{
  const {T,next}=await get();
  const {mountPortrait}=await import('./owner_portrait.js');
  const root=new T.Group(),fit=new T.Group(),body=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial());
  fit.name='head-fit';body.name='outfit-baked';body.geometry.setIndex([0,1,2]);
  body.userData.parts=[{bone:'Head',name:'eye',indexStart:0,indexCount:3}];root.add(fit,body);
  const run=mountPortrait(T,root,next,()=>({blink:0,gaze:0,down:0,joy:1,strain:0,context:{yawn:1}}));
  const shader={...T.ShaderLib.standard,uniforms:{}};
  fit.children[0].material.onBeforeCompile(shader);run(1/30);
  assert.equal(shader.uniforms.life.value.y,.88);
  assert.equal(shader.uniforms.expression.value,.95);
  assert.doesNotMatch(shader.vertexShader,/\.069\*yawn\*jaw/);
});

test('room distance and strain choose one contiguous range', {skip:!three},async()=>{
  const {next:g}=await get(),{levelAt}=await import('./portrait_lod.js');
  assert.equal(levelAt(3,0),'near');
  assert.equal(levelAt(21.9,0),'room');
  assert.equal(levelAt(22,0),'far');
  assert.equal(levelAt(10.9,1),'light');
  assert.equal(levelAt(11,1),'light');
  assert.equal(levelAt(10.9,2),'tiny');
  assert.equal(levelAt(11,2),'tiny');
  assert.equal(g.userData.levels.room[1]/3,50466);
  assert.equal(g.userData.levels.far[1]/3,19102);
});

test('scalp fill excludes the ears, surrounding skin, front and lower nape', {skip:!three},async()=>{
  const {next:g}=await get(),p=g.attributes.position,d=g.attributes.aDetail;
  const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
  const weight=(y,z,w)=>(1-smooth(-.18,-.15,z))*smooth(-.09,-.06,y)*(w>=-.5?1:0);
  let ears=0,nape=0,front=0;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),w=d.getW(i),f=weight(y,z,w);
    // Conservative ear envelope, expanded by 0.03 around the ear.
    if(Math.abs(x)>.32&&y<.23&&z>=-.15){assert.equal(f,0);ears++;}
    if(y<=-.09){assert.equal(f,0);nape++;}
    if(z>=0){assert.equal(f,0);front++;}
  }
  assert.ok(ears>100&&nape>100&&front>100);
});

test('whole strands remain evenly distributed across the scalp at every room tier', {skip:!three},async()=>{
  const {next:g}=await get(),{scalpSector}=await import('./portrait_lod.js');
  const p=g.attributes.position,ix=g.index.array,runs=g.userData.levels.strandRanges;
  const counts=range=>{
    const bins=Array(16).fill(0);
    for(const [a,b] of runs)if(a>=range[0]&&b<=range[0]+range[1])bins[scalpSector(p,ix,a,b)]++;
    return bins;
  };
  const full=counts(g.userData.levels.near),total=full.reduce((a,b)=>a+b,0);
  assert.ok(total>100);
  for(const [level,tolerance] of [['room',.25],['light',.25],['tiny',.40]]){
    const bins=counts(g.userData.levels[level]),n=bins.reduce((a,b)=>a+b,0);
    assert.ok(n>0);
    for(let i=0;i<16;i++)if(full[i]){
      const relative=Math.abs(bins[i]/n/(full[i]/total)-1);
      assert.ok(relative<=tolerance,level+' sector '+i+' relative error '+relative);
    }
  }
});
