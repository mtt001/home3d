import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import * as looks from './dog_looks.js';
import {transitions,gaitReleaseFrames,lyingDown} from './dog_steps.test.mjs';
import {liveGait} from './dog_steps_gait_reference.test.mjs';
import {run} from './dog_steps_surface.test.mjs';
import {postureCases,postureTrace,postureReference} from './dog_steps_posture_reference.test.mjs';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE';
const ids=['狗-1','狗-2'];
const paws=['front-near','front-far','rear-near','rear-far'];
const gaitCases=[['sit','walk',35],['down','chase',100],['stand','walk',35],['stand','chase',100]];
export const sampleFrames=[180,360,659];

export function fingerprint(T,root){
  root.updateMatrixWorld(true);
  const names=[],sum=[0,0,0],v=new T.Vector3();
  root.traverse(m=>{
    if(!m.isMesh||!m.visible||!m.layers.mask)return;
    const a=m.geometry.attributes.position,k=names.length+1;
    names.push(m.name||m.parent.name);
    for(const j of [0,Math.floor(a.count*.23),Math.floor(a.count*.51),Math.floor(a.count*.79),a.count-1]){
      v.fromBufferAttribute(a,j).applyMatrix4(m.matrixWorld);
      sum[0]+=v.x*k;sum[1]+=v.y*k;sum[2]+=v.z*k;
    }
  });
  return {names:createHash('sha256').update(names.join('/')).digest('hex'),sum};
}

export async function gaitSamples(T,make,id,from,to,speed){
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const b=readFileSync(new URL(DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
  const {root,update}=make(T,{id});
  root.userData.mountSculpt(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''),looks);
  for(let i=0;i<120;i++)update(1/60,{state:from,x:0,y:0,heading:0});
  let x=0,phase=0;const samples=[];
  for(let i=0;i<=659;i++){
    const v=speed*Math.min(1,i/21);x+=v/60;phase+=v/60*2*Math.PI/35;
    update(1/60,{state:to,x,y:0,heading:0,speed:v,phase,actionTime:i/60});
    if(sampleFrames.includes(i))samples.push({phase,...fingerprint(T,root)});
  }
  return samples;
}

export async function gaitTrace(T,make,id,from,to,speed){
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const b=readFileSync(new URL(DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
  const {root,update}=make(T,{id});
  root.userData.mountSculpt(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''),looks);
  const meshes=paws.map(n=>root.getObjectByName('sculpt-'+n+'-hip').children[0]);
  const ids=meshes.map(m=>{
    const a=m.geometry.attributes.position.array,out=[];
    for(let j=0;j<a.length;j+=3)if(a[j+1]<-12)out.push(j);
    return out;
  });
  for(let i=0;i<120;i++)update(1/60,{state:from,x:0,y:0,heading:0,standImmediate:from==='stand'});
  let x=0,phase=0;const frames=[];
  for(let i=0;i<=180;i++){
    const v=speed*Math.min(1,i/21);x+=v/60;phase+=v/60*2*Math.PI/35;
    update(1/60,{state:to,x,y:0,heading:0,speed:v,phase,actionTime:i/60});
    root.updateMatrixWorld(true);
    frames.push(meshes.map((m,k)=>{
      const a=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
      const world=j=>[a[j]*e[0]+a[j+1]*e[4]+a[j+2]*e[8]+e[12],
        a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13],
        a[j]*e[2]+a[j+1]*e[6]+a[j+2]*e[10]+e[14]];
      let low=Infinity,x=0,z=0,n=0;
      for(const j of ids[k])low=Math.min(low,world(j)[1]);
      for(const j of ids[k]){const p=world(j);if(p[1]<=low+.35){x+=p[0];z+=p[2];n++;}}
      const count=a.length/3,vertices=[0,Math.floor(count*.47)*3,(count-1)*3].map(world);
      const probes=[0,1,2].map(axis=>(vertices[0][axis]+2*vertices[1][axis]+3*vertices[2][axis])/6);
      return {sole:[x/n,low,z/n],probes};
    }));
  }
  return frames;
}

const reference={"狗-1/sit/walk":[{"phase":17.802358370342205,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[12936.834974475172,2696.2129151462873,67.54482272304864]},{"phase":36.65191429188107,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[27538.526111268402,2650.539059883661,124.199987912562]},{"phase":67.96312107265952,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[51990.23592857279,2635.560401261151,41.130971334597774]}],"狗-1/down/chase":[{"phase":50.863881058120356,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[38497.906444369924,2532.5034915901306,181.9891301623036]},{"phase":104.71975511965924,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[80588.68579843348,2567.53079063531,30.0859243860302]},{"phase":194.18034592188218,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[150529.91231729716,2589.1764874367504,108.61282854259395]}],"狗-1/stand/walk":[{"phase":17.802358370342205,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[12936.834794854645,2557.8962646246637,67.57540663042894]},{"phase":36.65191429188107,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[27538.55600370311,2498.7222677975988,124.21364365553401]},{"phase":67.96312107265952,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[51990.26555011136,2527.006211127091,41.221141206474186]}],"狗-1/stand/chase":[{"phase":50.863881058120356,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[38486.301882699845,2522.094757093012,198.57631894461002]},{"phase":104.71975511965924,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[80582.27497706709,2567.9555898318035,47.51016506297772]},{"phase":194.18034592188218,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[150539.9418367333,2578.5421764407242,77.84179877164159]}],"狗-2/sit/walk":[{"phase":17.802358370342205,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[13241.159485817434,2464.731786637242,79.8128078015661]},{"phase":36.65191429188107,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[27953.035632490493,2491.8280122362808,219.9990964646979]},{"phase":67.96312107265952,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[52436.09798481592,2435.0717475264382,105.90661489285617]}],"狗-2/down/chase":[{"phase":50.863881058120356,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[39032.45285104018,2232.2784603577697,-1.0276170944425687]},{"phase":104.71975511965924,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[81252.21745046444,2264.5050617705842,92.52923186782856]},{"phase":194.18034592188218,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[150877.7183134429,2239.860002877646,120.76172869606404]}],"狗-2/stand/walk":[{"phase":17.802358370342205,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[13242.440433082758,2334.134884739208,80.94989636115177]},{"phase":36.65191429188107,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[27952.63412537858,2366.065677100334,219.48321338792135]},{"phase":67.96312107265952,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[52436.617698883834,2288.461542534284,106.31621267343158]}],"狗-2/stand/chase":[{"phase":50.863881058120356,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[39023.16962492822,2258.6211847684754,102.63719386832273]},{"phase":104.71975511965924,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[81243.74048513072,2276.4201122630434,138.20733365350375]},{"phase":194.18034592188218,"names":"9e49eb5068686f95a45d87195d0dcd7436dd5121b879f715805780a8e0647d24","sum":[150890.57526676398,2276.753628531874,47.55571964337736]}]};

if(process.argv[1]===fileURLToPath(import.meta.url)){
  for(const id of ids)for(const [scenario,nap] of [...Object.keys(transitions).filter(k=>!['sofa-down','sit-walk','down-chase'].includes(k)).map(k=>[k,0]),...[0,1,2].map(n=>['sofa',n])]){
    test(id+' '+scenario+' '+nap+' bounds each continuous contact and supports rises',{skip},async()=>{
      const T=await import(pathToFileURL(modulePath).href),frames=[];
      const ref=postureReference[id+'/'+scenario+'/'+nap];
      await run(T,id,scenario,nap,()=>{},f=>frames.push(f),false,ref?301:121);
      const end=Infinity;
      for(let k=lyingDown.includes(scenario)?2:0;k<4;k++){
        let last=null,first=null,path=0;
        const flush=()=>{if(last){assert.ok(path<=1.5,id+' '+scenario+' '+paws[k]+' path '+path);
          assert.ok(Math.hypot(last.x-first.x,last.z-first.z)<=1.5); }last=first=null;path=0;};
        for(const [i,f] of frames.entries()){
          if(ref&&i>ref.release[k])break;
          if(f.t>end)break;
          const p=f.paws[k],gap=p.worldY-p.support;
          assert.ok(gap>=-.5,id+' '+scenario+' '+paws[k]+' floor '+gap);
          if(scenario!=='scratch')assert.ok(p.hipOffset<=9,
            id+' '+scenario+' '+paws[k]+' hip offset '+p.hipOffset);
          if(gap>.5){flush();continue;}
          if(!first)first=p;
          if(last)path+=Math.hypot(p.x-last.x,p.z-last.z);
          assert.ok(Math.hypot(p.x-first.x,p.z-first.z)<=1.5,id+' '+scenario+' '+paws[k]+' excursion');
          last=p;
        }
        flush();
      }
      if(['nest-rise','down-stand','down-sit','interrupted','sit-walk','down-chase'].includes(scenario)){
        let rises=0;
        for(let i=3;i<frames.length&&frames[i].t<=end;i++){
          const f=frames[i];
          if(f.body-frames[i-3].body>.2){
            rises++;
            assert.ok(f.paws.some(p=>p.worldY-p.support<=.5),id+' '+scenario+' unsupported rise '+f.t);
          }
        }
        assert.ok(rises>0,id+' '+scenario+' has no measured rise');
      }
    });
  }
  for(const id of ids)for(const [key,nap] of postureCases){
    test(id+' '+key+' '+nap+' releases to live posture geometry',{skip},async()=>{
      const T=await import(pathToFileURL(modulePath).href);
      const frames=await postureTrace(T,makeDogRig,id,key,nap),ref=postureReference[id+'/'+key+'/'+nap];
      const hashes=Buffer.from(ref.hashes,'base64');
      for(let k=0;k<4;k++){
        assert.ok(ref.release[k]>0&&ref.release[k]<frames.length-16,'missing release');
        for(let i=ref.release[k];i<frames.length;i++){
          const at=(i*4+k)*8;
          assert.equal(frames[i][k],hashes.subarray(at,at+8).toString('hex'),id+' '+key+' '+paws[k]+' live frame '+i);
        }
      }
    });
  }
  for(const id of ids)for(const [from,to,speed] of [['sit','walk',35]]){
    test(id+' '+from+' to '+to+' plants through each live mesh handoff',{skip},async()=>{
      const T=await import(pathToFileURL(modulePath).href);
      const frames=await gaitTrace(T,makeDogRig,id,from,to,speed),key=id+'/'+from+'-'+to;
      const reference=liveGait[key],release=gaitReleaseFrames[key];
      const supportFrames=[];
      await run(T,id,from+'-'+to,0,()=>{},f=>supportFrames.push(f),false);
      let rises=0;
      for(let i=3;i<=Math.max(...release);i++){
        const f=supportFrames[i];
        if(f.body-supportFrames[i-3].body>.2&&f.body>supportFrames[0].body+.2){
          rises++;
          assert.ok(f.paws.some(p=>p.worldY-p.support<=.5),key+' unsupported rise '+f.t);
        }
      }
      assert.ok(rises>0,key+' has no measured rise');
      for(let k=0;k<4;k++){
        let lastMismatch=-1;
        for(let i=0;i<frames.length;i++){
          const d=Math.hypot(...frames[i][k].probes.map((v,j)=>v-reference[i][k][j]));
          if(d>.005)lastMismatch=i;
        }
        assert.equal(lastMismatch+1,release[k],key+' '+paws[k]+' release frame');
        let first=null,last=null,path=0;
        for(let i=0;i<=release[k];i++){
          const p=frames[i][k].sole;
          assert.ok(p[1]>=-.5,key+' '+paws[k]+' floor at '+i);
          if(p[1]>.5){first=last=null;path=0;continue;}
          if(!first)first=p;
          if(last)path+=Math.hypot(p[0]-last[0],p[2]-last[2]);
          assert.ok(path<=1.5,key+' '+paws[k]+' path '+path+' at '+i);
          assert.ok(Math.hypot(p[0]-first[0],p[2]-first[2])<=1.5,key+' '+paws[k]+' excursion');
          last=p;
        }
      }
    });
  }
  for(const id of ids)test(id+' down to chase stays on the live gait from the first frame',{skip},async()=>{
    const T=await import(pathToFileURL(modulePath).href);
    const frames=await gaitTrace(T,makeDogRig,id,'down','chase',100),live=liveGait[id+'/down-chase'];
    for(let i=0;i<frames.length;i++)for(let k=0;k<4;k++)
      assert.ok(Math.hypot(...frames[i][k].probes.map((v,j)=>v-live[i][k][j]))<=.005,id+' '+paws[k]+' frame '+i);
  });
  for(const id of ids)for(const [from,to,speed] of gaitCases){
    test(id+' '+from+' to '+to+' matches live steady gait',{skip},async()=>{
      const T=await import(pathToFileURL(modulePath).href),samples=await gaitSamples(T,makeDogRig,id,from,to,speed);
      const expected=reference[id+'/'+from+'/'+to];
      for(let i=0;i<samples.length;i++){
        const a=samples[i],b=expected[i];
        assert.equal(a.names,b.names);assert.equal(a.phase,b.phase);
        for(let j=0;j<3;j++)assert.ok(Math.abs(a.sum[j]-b.sum[j])<1e-6,
          id+' '+from+' '+to+' frame '+sampleFrames[i]+' geometry '+j);
      }
    });
  }
}
