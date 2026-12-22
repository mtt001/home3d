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

// How far a rear thigh stands above the back at the same place along the body.
export function haunchRise(T,root,settle){
  root.updateMatrixWorld(true);
  const body=root.getObjectByName('body'),inverse=body.matrixWorld.clone().invert(),p=new T.Vector3();
  const each=(holder,fn)=>root.getObjectByName(holder).traverse(m=>{
    if(!m.isMesh)return;
    const a=m.geometry.attributes.position,to=inverse.clone().multiply(m.matrixWorld);
    for(let i=0;i<a.count;i++)fn(p.fromBufferAttribute(a,i).applyMatrix4(to));
  });
  // The coat shader flattens the back of a resting dog (dog_fur_motion coatCurve).
  const holder=root.getObjectByName('sculpt-body'),back=new Map();
  each('sculpt-body',v=>{
    const k=Math.round(v.x/2),y=v.y-settle*.13*Math.max(0,v.y/holder.scale.y-12)*holder.scale.y;
    back.set(k,Math.max(back.get(k)??-Infinity,y));
  });
  const keys=[...back.keys()],low=Math.min(...keys),high=Math.max(...keys);
  let rise=-Infinity;
  for(const side of ['near','far'])each(`sculpt-rear-${side}-hip`,v=>{
    const k=Math.max(low,Math.min(high,Math.round(v.x/2)));
    rise=Math.max(rise,v.y-(back.get(k)??back.get(k+1)));
  });
  return rise;
}

// How far the upper thigh stands out through the flank, seen from the middle of the body.
function flankRise(T,root){
  root.updateMatrixWorld(true);
  const body=root.getObjectByName('body'),inverse=body.matrixWorld.clone().invert(),holder=root.getObjectByName('sculpt-body');
  const geometry=holder.children[0].geometry.clone(),a=geometry.attributes.position;
  for(let i=0;i<a.count;i++){
    const y=a.getY(i),t=Math.max(0,Math.min(1,(y-12)/12)),under=1-t*t*(3-2*t);
    a.setXYZ(i,a.getX(i)*holder.scale.x,(y-.13*Math.max(0,y-12))*holder.scale.y,a.getZ(i)*holder.scale.z*(1+.105*under));
  }
  geometry.computeBoundingSphere();
  const skin=new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide})),ray=new T.Raycaster(),p=new T.Vector3();
  let rise=0;
  for(const side of ['near','far'])root.getObjectByName(`sculpt-rear-${side}-hip`).traverse(m=>{
    if(!m.isMesh)return;
    const v=m.geometry.attributes.position,to=inverse.clone().multiply(m.matrixWorld);
    for(let i=0;i<v.count;i+=7){
      p.fromBufferAttribute(v,i).applyMatrix4(to);
      const from=new T.Vector3(p.x,21,0),out=p.clone().sub(from),far=out.length();
      if(out.y<4)continue;
      ray.set(from,out.normalize());
      const hit=ray.intersectObject(skin).pop();
      if(hit)rise=Math.max(rise,far-hit.distance);
    }
  });
  return rise;
}

test('lying down, the rear thighs stay under the line of the back',{skip},async()=>{
  const T=await import(pathToFileURL(modulePath).href);
  for(const [id,dog] of [['狗-1','maji'],['狗-2','sara']])for(const state of ['down','rest']){
    const {root,update}=makeDogRig(T,{id,name:dog==='sara'?'莎拉':'瑪吉'});
    root.userData.mountSculpt(sculpt(T,DOG_SCULPT[dog].url));
    for(let i=0;i<150;i++){
      update(1/30,{state,x:0,y:0,heading:0});
      if(i<30)continue;   // still folding down
      const rise=haunchRise(T,root,1);
      assert.ok(rise<1,`${dog} ${state} frame ${i}: thigh ${rise.toFixed(1)} cm above the back`);
    }
    const out=flankRise(T,root);
    assert.ok(out<1,`${dog} ${state}: thigh stands ${out.toFixed(1)} cm out of the flank`);
  }
});

test('standing again, the thighs take back their own shape',{skip},async()=>{
  const T=await import(pathToFileURL(modulePath).href);
  const {root,update}=makeDogRig(T,{id:'狗-1'});
  root.userData.mountSculpt(sculpt(T,DOG_SCULPT.maji.url));
  const thigh=root.getObjectByName('sculpt-rear-near-hip').children[0].geometry.attributes.position;
  for(let i=0;i<30;i++)update(1/30,{state:'stand',standImmediate:true});
  const standing=thigh.array.slice();
  for(let i=0;i<90;i++)update(1/30,{state:'down'});
  for(let i=0;i<120;i++)update(1/30,{state:'stand'});
  assert.ok(thigh.array.every((v,i)=>Math.abs(v-standing[i])<.05));
});
