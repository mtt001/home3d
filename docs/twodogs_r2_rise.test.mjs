import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import * as looks from './dog_looks.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const id of ['狗-1','狗-2'])for(const hz of [30,60])for(const exit of ['stand','call','callwalk','walk','sit','down'])
  test(id+' releases a sit into '+exit+' at '+hz+' Hz without a paw snap',{skip},async()=>{
    const T=await import(pathToFileURL(path).href),{root,update}=makeDogRig(T,{id});
    let soles=null;
    if(exit==='down'){
      const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(path)).href);
      const b=readFileSync('docs/'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url);
      root.userData.mountSculpt(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''),looks);
    }
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
    if(exit==='down')soles=hips.map(h=>{
      const mesh=h.getObjectByName('sculpt-'+h.name).children[0],a=mesh.geometry.attributes.position.array;
      let low=Infinity;for(let j=1;j<a.length;j+=3)low=Math.min(low,a[j]);
      const indices=[];for(let j=1;j<a.length;j+=3)if(a[j]<low+1.2)indices.push(j-1);
      return {mesh,indices};
    });
    const last=hips.map(()=>new T.Vector3()),p=new T.Vector3();let peak=0,wasWalking=false;
    for(let f=0;f<8*hz;f++){
      const t=f/hz,state=t<2?'stand':t<5?'sit':(exit==='walk'||exit==='callwalk')&&t>5.2?'walk':exit==='sit'&&t>5.3?'sit':exit==='down'?'down':'stand';
      const activity=(exit==='call'||exit==='callwalk')&&t>=5&&t<5.2?'gaze':undefined;
      if(state==='walk')root.position.x+=(id==='狗-2'?35:40)/hz;
      update(1/hz,{state,activity,x:root.position.x,y:0,heading:0,speed:state==='walk'?40:0});root.updateMatrixWorld(true);
      hips.forEach((h,i)=>{
        if(soles){
          const {mesh,indices}=soles[i],a=mesh.geometry.attributes.position.array;
          p.set(0,0,0);for(const j of indices){p.x+=a[j];p.y+=a[j+1];p.z+=a[j+2];}
          p.divideScalar(indices.length).applyMatrix4(mesh.matrixWorld);
        }else p.set((id==='狗-2'?23:24)*(i<2?.045:-.023),-42*.401,0).applyMatrix4(h.matrixWorld);
        if(f>=5*hz&&f<5.7*hz&&(!wasWalking))peak=Math.max(peak,p.distanceTo(last[i])*hz);
        last[i].copy(p);
      });
      wasWalking=state==='walk';
    }
    const limit=exit==='down'?(id==='狗-2'&&hz===60?170:120):120;
    assert.ok(peak<=limit,'release paw '+peak.toFixed(1)+' cm/s');
  });
