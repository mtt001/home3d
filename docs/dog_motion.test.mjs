// Stopping and cornering keep the paws on the floor, a paw that is down stays put,
// and a dog is out of breath after a run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';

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
test('paws step round a walking turn instead of being dragged',{skip},async()=>{
  for(const id of ['狗-1','狗-2']){
    const {T,root,update}=await dog(id),width=id==='狗-1'?24:23;
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
    let x=0,z=0,heading=0,phase=0,last=null,total=0,samples=0;
    for(let i=1;i<=300;i++){
      heading+=2/60;x+=Math.cos(heading)*45/60;z+=Math.sin(heading)*45/60;phase=(phase+45*.18/60)%(2*Math.PI);
      update(1/60,{state:'walk',speed:45,x,y:z,heading,phase});root.updateMatrixWorld(true);
      const now=hips.map(hip=>{
        let low=Infinity;
        hip.traverse(m=>{if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;const p=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
          for(let j=0;j<p.length;j+=3)low=Math.min(low,p[j]*e[1]+p[j+1]*e[5]+p[j+2]*e[9]+e[13]);});
        const pad=new T.Vector3(width*(hip.name.startsWith('front')?.045:-.023),-42*.401,0).applyMatrix4(hip.matrixWorld);
        return {low,x:pad.x,z:pad.z};
      });
      if(i>90)now.forEach((p,k)=>{samples++;if(p.low<.8&&last[k].low<.8)total+=Math.hypot(p.x-last[k].x,p.z-last[k].z)*60;});
      last=now;
    }
    assert.ok(total/samples<4,`${id} slip ${(total/samples).toFixed(2)} cm/s in a 2 rad/s turn`);
  }
});

test('the faster lowest-point scan gives the same answer as reading every vertex',{skip},async()=>{
  const {root,update}=await dog('狗-1');
  const parts=[];root.traverse(o=>{if(o.name.endsWith('-hip')||o.name==='tail'||o.name==='sculpt-body'||o.name==='sculpt-head')parts.push(o);});
  assert.ok(parts.length>=4);
  for(const [state,speed] of [['walk',60],['sit',0],['down',0],['chase',150]])for(let i=0;i<40;i++){
    update(1/30,{state,speed,x:i*speed/30,y:0,heading:i*.05});
    for(const part of parts){
      let every=Infinity;
      const got=root.userData.lowest(part);
      part.traverse(m=>{if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;const p=m.geometry.attributes.position.array,e=m.matrixWorld.elements;
        for(let j=0;j<p.length;j+=3)every=Math.min(every,p[j]*e[1]+p[j+1]*e[5]+p[j+2]*e[9]+e[13]);});
      assert.equal(got,every,`${part.name} ${state}`);
    }
  }
});

test('on a flight the dogs bound from tread to tread with whole legs',{skip},async()=>{
  const rise=18,tread=27,floor=up=>x=>Math.max(0,Math.min(12,Math.floor(x/tread)))*rise*up;
  for(const id of ['狗-1','狗-2'])for(const up of [1,-1])for(const fps of [20,60]){
    const {root,update}=await dog(id),at=floor(up);
    const hips=[];root.traverse(o=>{if(o.name.endsWith('-hip'))hips.push(o);});
    let x=-60,phase=0,last=null,bounding=0;
    for(let i=0;x<330;i++){
      x+=45/fps;phase=(phase+45*.18/fps)%(2*Math.PI);
      // The walk carries the dog up a ramp under the nosings.
      root.position.y=Math.max(0,Math.min(12,x/tread))*rise*up;root.rotation.z=0;
      update(1/fps,{state:'walk',speed:45,x,y:0,heading:0,phase,pawFloor:at});
      if((root.userData.stairBound??0)<.99){last=null;continue;}
      bounding++;
      const now=hips.map(h=>[...h.position.toArray(),h.rotation.z]);
      hips.forEach((h,k)=>{
        assert.ok(h.scale.y<1.005,`${id} no leg is lengthened (${h.scale.y})`);
        if(h.name.startsWith('rear'))assert.ok(h.rotation.z>-.5501,`${id} a hind leg is not kicked up behind (${h.rotation.z})`);
        if(last)assert.ok(Math.hypot(now[k][0]-last[k][0],now[k][1]-last[k][1],now[k][2]-last[k][2])<6,`${id} a hip does not jump`);
      });
      last=now;
    }
    assert.ok(bounding>fps*3,`${id} the bound carries the flight (${bounding} frames at ${fps})`);
  }
});

test('on trails the legs stay attached: no hip slides far from its joint',{skip},async()=>{
  for(const id of ['狗-1','狗-2'])for(const [speed,grade,bumps] of [[60,0,0],[70,.25,0],[70,.15,4],[150,.15,0]]){
    const {root,update}=await dog(id);
    const hips=[];root.traverse(o=>{if(o.name.endsWith('-hip'))hips.push(o);});
    const base=hips.map(h=>h.position.clone());
    let x=0,z=0,heading=0,phase=0;
    for(let i=0;i<300;i++){
      heading+=.4/30*Math.sin(i/30);x+=Math.cos(heading)*speed/30;z+=Math.sin(heading)*speed/30;phase=(phase+speed*.18/30)%(2*Math.PI);
      root.position.y=grade*x+bumps*Math.sin(x/9);root.rotation.z=0;
      update(1/30,{state:speed>100?'chase':'walk',speed,x,y:z,heading,phase});
      if(i<30)continue;
      hips.forEach((h,k)=>{const d=Math.hypot(h.position.x-base[k].x,h.position.z-base[k].z);
        assert.ok(d<6.5,`${id} ${h.name} is ${d.toFixed(1)} cm off its joint at ${speed} cm/s`);});
    }
  }
});
