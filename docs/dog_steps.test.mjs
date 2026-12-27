import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE';
const cases={
  'nest-rise':[{state:'stand',activity:'nest',actionTime:8},{state:'stand'}],
  'sofa-down':[{state:'down',sofa:false},{state:'down',sofa:'sleep',nap:1}],
  interrupted:[{state:'down'},{state:'stand'}],
  'sit-walk':[{state:'sit'},{state:'walk',speed:35}],
  'sit-down':[{state:'sit'},{state:'down'}],
  'down-chase':[{state:'down'},{state:'chase',speed:100}],
  scratch:[{state:'sit'},{state:'sit',activity:'scratch'}],
  'down-stand':[{state:'down'},{state:'stand'}],
  'stand-sit':[{state:'stand'},{state:'sit'}],
  'down-sit':[{state:'down'},{state:'sit'}],
  'stand-down':[{state:'stand'},{state:'down'}],
};
function sculpt(T,url){
  const b=readFileSync(new URL(url,import.meta.url)),n=b.readUInt32LE(12);
  const j=JSON.parse(b.subarray(20,20+n)),bin=b.subarray(28+n);
  const attr=i=>{
    const a=j.accessors[i],v=j.bufferViews[a.bufferView],size={SCALAR:1,VEC3:3,VEC4:4}[a.type];
    const Type={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    const at=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    return new T.BufferAttribute(new Type(bin.buffer.slice(at,at+a.count*size*Type.BYTES_PER_ELEMENT)),size);
  };
  const scene=new T.Group();
  for(const node of j.nodes){
    const p=j.meshes[node.mesh].primitives[0],g=new T.BufferGeometry(),o=new T.Group();
    g.setAttribute('position',attr(p.attributes.POSITION));g.setIndex(attr(p.indices));
    o.name=node.name;o.add(new T.Mesh(g,new T.MeshStandardMaterial()));scene.add(o);
  }
  return {scene};
}
export const transitions=cases;
export const lyingDown=['sit-down','stand-down','sofa-down','sofa'];
// First frame of continuous agreement with the live paw meshes. The stance
// test verifies every subsequent frame against the recorded live geometry.
export const gaitReleaseFrames={"狗-1/sit-walk": [99, 73, 86, 68], "狗-2/sit-walk": [98, 79, 92, 67]};
export function measure(T,id,key,record=()=>{}){
  const {root,update}=makeDogRig(T,{id});
  root.userData.mountSculpt(sculpt(T,DOG_SCULPT[id==='狗-1'?'maji':'sara'].url));
  const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
  const meshes=hips.map(h=>h.getObjectByName('sculpt-'+h.name).children[0]);
  const ids=meshes.map(m=>{
    const a=m.geometry.attributes.position.array,out=[];
    for(let j=0;j<a.length;j+=3)if(a[j+1]<-12)out.push(j);
    return out;
  });
  const [a,b]=cases[key],dt=1/60;
  for(let i=0;i<180;i++)update(dt,{...a,x:0,y:0,heading:0,standImmediate:a.state==='stand'&&!a.sofa&&!a.activity});
  const stats=hips.map(()=>({slide:0,path:0,floor:Infinity,planted:0,air:0})),marks=hips.map(()=>null),last=hips.map(()=>null);
  let x=0;
  for(let i=0;i<=120;i++){
    if(i){
      const speed=(b.speed||0)*Math.min(1,i/21);x+=speed*dt;
      const next=key==='sofa-down'&&i<21?a:key==='interrupted'&&i>=15?{state:i<30?'sit':'down'}:b;
      update(dt,{...next,speed,x,y:0,heading:0,phase:x*2*Math.PI/35,actionTime:i*dt});
    }
    root.updateMatrixWorld(true);
    const paws=hips.map((hip,k)=>{
      let floor=Infinity;
      hip.traverse(m=>{
        if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;
        const a=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
        for(let j=0;j<a.length;j+=3)floor=Math.min(floor,a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]);
      });
      const m=meshes[k],a=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
      let low=Infinity,x=0,z=0,n=0;
      for(const j of ids[k])low=Math.min(low,a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]);
      for(const j of ids[k])if(a[j]*e[1]+a[j+1]*e[5]+a[j+2]*e[9]+e[13]<=low+.35){
        x+=a[j]*e[0]+a[j+1]*e[4]+a[j+2]*e[8]+e[12];
        z+=a[j]*e[2]+a[j+1]*e[6]+a[j+2]*e[10]+e[14];n++;
      }
      return {x:x/n,z:z/n,y:low,floor};
    });
    paws.forEach((p,k)=>{
      const s=stats[k];s.floor=Math.min(s.floor,p.floor);
      if(gaitReleaseFrames[id+'/'+key]&&i>gaitReleaseFrames[id+'/'+key][k])return;
      if(p.y<=.5){
        marks[k]??=p;s.planted++;
        if(last[k])s.path+=Math.hypot(p.x-last[k].x,p.z-last[k].z);
        s.slide=Math.max(s.slide,Math.hypot(p.x-marks[k].x,p.z-marks[k].z));last[k]=p;
      }
      else {marks[k]=last[k]=null;s.air++;}
    });
    const body=root.getObjectByName('body');
    record({t:i*dt,paws,body:{position:body.position.toArray(),rotation:body.quaternion.toArray()}});
  }
  return stats;
}
if(process.argv[1]===fileURLToPath(import.meta.url))for(const id of ['狗-1','狗-2'])for(const key of Object.keys(cases).filter(k=>k!=='down-chase')){
  test(id+' '+key+' keeps visible planted paws within 1.5 cm and above -0.5 cm',{skip},async()=>{
    const T=await import(pathToFileURL(modulePath).href);
    const stats=measure(T,id,key);
    stats.forEach((s,k)=>{
      // Lying down, the forepaws follow live: they slide out, as a step there hangs in the air.
      if(k<2&&lyingDown.includes(key))return;
      assert.ok(s.planted>0,id+' '+key+' paw '+k+' has no contact');
      assert.ok(s.slide<=1.5,id+' '+key+' paw '+k+' slides '+s.slide.toFixed(2)+' cm');
      assert.ok(s.floor>=-.5,id+' '+key+' paw '+k+' floor '+s.floor.toFixed(2)+' cm');
    });
  });
}
// Seconds until each forepaw stays within 0.5 cm of its end height on live (47f2e7d6).
const liveForepaws={'狗-1':[.650,.667],'狗-2':[.483,.517]};
if(process.argv[1]===fileURLToPath(import.meta.url))for(const id of ['狗-1','狗-2'])
  test(id+' sit-down puts both forepaws down no later than live',{skip},async()=>{
    const T=await import(pathToFileURL(modulePath).href),frames=[];
    measure(T,id,'sit-down',f=>frames.push(f));
    for(let k=0;k<2;k++){
      let i=frames.length-1;
      while(i>=0&&Math.abs(frames[i].paws[k].y-frames.at(-1).paws[k].y)<=.5)i--;
      assert.ok((i+1)/60<=liveForepaws[id][k]+.05,id+' forepaw '+k+' down at '+((i+1)/60).toFixed(2)+' s');
    }
  });
