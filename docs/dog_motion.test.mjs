// Stopping and cornering keep the paws on the floor, a walk eases before it ends,
// and a dog is out of breath after a run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {makeDogBrain} from './dog_brain.js';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';

// The shipped sculpts are plain float GLBs, so no loader is needed here.
function sculpt(T,url){
  const buf=readFileSync(new URL(url,import.meta.url)),n=buf.readUInt32LE(12);
  const json=JSON.parse(buf.subarray(20,20+n)),bin=buf.subarray(28+n);
  const array=i=>{
    const a=json.accessors[i],v=json.bufferViews[a.bufferView],size={SCALAR:1,VEC3:3,VEC4:4}[a.type];
    const Type={5126:Float32Array,5125:Uint32Array,5123:Uint16Array}[a.componentType];
    const at=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    return new T.BufferAttribute(new Type(bin.buffer.slice(at,at+a.count*size*Type.BYTES_PER_ELEMENT)),size);
  };
  const scene=new T.Group();
  for(const node of json.nodes){
    const prim=json.meshes[node.mesh].primitives[0],g=new T.BufferGeometry();
    g.setAttribute('position',array(prim.attributes.POSITION));g.setIndex(array(prim.indices));
    const part=new T.Group();part.name=node.name;part.add(new T.Mesh(g,new T.MeshStandardMaterial()));
    scene.add(part);
  }
  return {scene};
}

async function dog(id){
  const T=await import(pathToFileURL(modulePath).href);
  const rig=makeDogRig(T,{id});
  rig.root.userData.mountSculpt(sculpt(T,DOG_SCULPT[id==='狗-1'?'maji':'sara'].url));
  return {T,...rig};
}
function lowest(root){
  root.updateMatrixWorld(true);
  let low=Infinity;
  for(const n of ['front-near','front-far','rear-near','rear-far'])root.getObjectByName(n+'-hip').traverse(m=>{
    if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;
    const p=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
    for(let j=0;j<p.length;j+=3)low=Math.min(low,p[j]*e[1]+p[j+1]*e[5]+p[j+2]*e[9]+e[13]);
  });
  return low;
}

test('stopping from a run and turning while walking never sinks a paw',{skip},async()=>{
  for(const id of ['狗-1','狗-2']){
    const {root,update}=await dog(id);
    let x=0,z=0,h=0;
    for(let i=1;i<=240;i++){
      const t=i/60,speed=t<1.5?150:t<2?0:45;
      h+=(t>2.5&&t<3.5?2:0)/60;x+=Math.cos(h)*speed/60;z+=Math.sin(h)*speed/60;
      update(1/60,{state:speed?'walk':'stand',speed,x,y:z,heading:h});
      assert.ok(lowest(root)>-.3,`${id} ${t.toFixed(2)} s: ${lowest(root).toFixed(2)} cm`);
    }
  }
});

test('out of breath after a sprint, then quiet again; a stroll does not pant',{skip},async()=>{
  const {root,update}=await dog('狗-1');
  const panting=()=>root.userData.pant>.5;
  for(let i=0;i<90;i++)update(1/30,{state:'walk',speed:60});
  update(1/30,{state:'stand',speed:0});
  assert.equal(panting(),false);
  for(let i=0;i<90;i++)update(1/30,{state:'chase',speed:160});
  for(let i=0;i<20;i++)update(1/30,{state:'stand',speed:0});
  assert.equal(panting(),true);
  for(let i=0;i<300;i++)update(1/30,{state:'stand',speed:0});
  assert.equal(panting(),false);
});

test('a walk slows before it ends instead of stopping at full stride',()=>{
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const brain=makeDogBrain(model,model.furniture);
  const last={},ends=[];
  for(let i=0;i<30*300;i++)for(const p of brain.update(1/30)){
    if(last[p.id]>5&&!(p.speed>0)&&p.state!=='chase')ends.push(last[p.id]);
    last[p.id]=p.state==='walk'?p.speed:0;
  }
  assert.ok(ends.length>5);
  const mean=ends.reduce((a,b)=>a+b,0)/ends.length;
  assert.ok(mean<35,`mean speed at the last step ${mean.toFixed(1)}`);
});

// Time-averaged travel of a paw while it is down (visible toes within 8 mm of the ground), cm/s.
async function slide(id,fps,speed,grade=0){
  const {T,root,update}=await dog(id);
  const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
  const width=id==='狗-1'?24:23;
  let x=0,phase=0,last=[],total=0,samples=0,deepest=0;
  for(let i=1;i<=4*fps;i++){
    x+=speed/fps;phase=(phase+speed*.18/fps)%(2*Math.PI);
    root.position.y=grade*x;root.rotation.z=Math.atan(grade);
    update(1/fps,{state:'walk',speed,x,y:0,heading:0,phase});
    root.updateMatrixWorld(true);
    const now=hips.map((hip,k)=>{
      let low=Infinity;
      hip.traverse(m=>{
        if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;
        const p=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
        for(let j=0;j<p.length;j+=3)low=Math.min(low,p[j]*e[1]+p[j+1]*e[5]+p[j+2]*e[9]+e[13]);
      });
      const pad=new T.Vector3(width*(k<2?.045:-.023),-42*.401,0).applyMatrix4(hip.matrixWorld);
      return {gap:low-grade*pad.x,x:pad.x,z:pad.z};
    });
    if(i>1.5*fps)now.forEach((p,k)=>{
      samples++;deepest=Math.min(deepest,p.gap);
      if(p.gap<.8&&last[k].gap<.8)total+=Math.hypot(p.x-last[k].x,p.z-last[k].z)*fps;
    });
    last=now;
  }
  return {slip:total/samples,deepest};
}

test('a paw that is down stays put at a walk, a trot and a run, at 20 and 60 frames',{skip},async()=>{
  for(const id of ['狗-1','狗-2'])for(const fps of [20,60])for(const [speed,limit] of [[30,1.5],[57,1.5],[75,1.5],[150,5]]){
    const {slip}=await slide(id,fps,speed);
    assert.ok(slip<limit,`${id} ${fps} fps ${speed} cm/s: ${slip.toFixed(2)} cm/s`);
  }
});

test('on a slope the paws follow the tilted ground',{skip},async()=>{
  for(const id of ['狗-1','狗-2'])for(const grade of [.1,-.1]){
    const {deepest}=await slide(id,60,55,grade);
    assert.ok(deepest>-.5,`${id} grade ${grade}: ${deepest.toFixed(2)} cm`);
  }
});
