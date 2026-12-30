import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const [id,limit] of [['狗-1',1.5],['狗-2',1.8]])
  test(id+' keeps the scratching paw outside the flank',{skip},async()=>{
    const T=await import(pathToFileURL(path).href);
    const {GLTFLoader}=await import(pathToFileURL(path.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')).href);
    const b=readFileSync(new URL('./'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url,import.meta.url));
    const rig=makeDogRig(T,{id});
    rig.root.userData.mountSculpt(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),''));
    const body=rig.root.getObjectByName('body'),hip=rig.root.getObjectByName('rear-far-hip');
    const p=new T.Vector3(),mat=new T.Matrix4();let depth=0;
    for(let f=0;f<200;f++){
      rig.update(1/60,{state:'stand',x:0,y:0,heading:0,activity:f>=60?'scratch':undefined,actionTime:Math.max(0,(f-60)/60)});
      rig.root.updateMatrixWorld(true);
      const inv=body.matrixWorld.clone().invert();
      hip.traverse(m=>{
        if(!m.isMesh||!m.layers.mask||m.userData.dogDetail)return;
        const a=m.geometry.attributes.position;mat.multiplyMatrices(inv,m.matrixWorld);
        for(let n=0;n<a.count;n+=32){
          p.fromBufferAttribute(a,n);if(p.y> -8)continue;p.applyMatrix4(mat);
          depth=Math.max(depth,(1-Math.sqrt(((p.x+.5)/21)**2+((p.y-24)/12)**2+(p.z/10.5)**2))*10.5);
        }
      });
    }
    assert.ok(depth<limit,'estimated flank penetration '+depth.toFixed(2)+' cm');
  });
