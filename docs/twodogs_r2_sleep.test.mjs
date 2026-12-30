import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {sofaSeats,beginVisit,visitPose} from './dog_sofa.js';
import * as looks from './dog_looks.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const id of ['狗-1','狗-2'])for(const hz of [30,60])for(const dressed of [false,true])
  test(id+' settles and wakes its tail on the daybed at '+hz+' Hz '+(dressed?'dressed':'plain'),{skip},async()=>{
    const T=await import(pathToFileURL(path).href);
    const {GLTFLoader}=await import(pathToFileURL(path.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')).href);
    const b=readFileSync('docs/'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url);
    const sculpt=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
    const model=JSON.parse(readFileSync('docs/model.json')),f=model.furniture.find(x=>x.category==='daybed');
    const slots=sofaSeats(f,model.version);let peak=0;
    for(let seed=0;seed<2;seed++){
      const slot=slots[seed%slots.length],v=beginVisit(slot,slot.approach,()=>((seed*17)%24)/24,false,null),origin=slot.approach;
      const r=makeDogRig(T,{id});r.root.userData.mountSculpt(sculpt,dressed?looks:undefined);
      const last=new T.Vector3(),p=new T.Vector3();let seen=false;
      const feed=q=>{
        r.root.position.set(q.x-origin.x,q.elevation||0,q.y-origin.y);r.root.rotation.y=-q.heading;
        r.update(1/hz,{...q,x:q.x-origin.x,y:q.y-origin.y,rigOrigin:origin});r.root.updateMatrixWorld(true);
        p.setFromMatrixPosition(r.root.getObjectByName('tail').matrixWorld);
        if(seen)peak=Math.max(peak,p.distanceTo(last)*hz);last.copy(p);seen=true;
      };
      for(let n=0;n<hz;n++)feed({...origin,heading:v.landing,state:'stand'});
      for(let n=0;n<hz*40;n++){
        const q=visitPose(v,1/hz,false,false);if(!q)break;feed(q);
        if(v.phase==='sleep'&&v.age>=1){v.leaving=true;v.userExit=true;break;}
      }
      for(let n=0;n<hz*5;n++){
        const q=visitPose(v,1/hz,false,false);if(!q)break;feed(q);
      }
    }
    assert.ok(peak<=200,'tail '+peak.toFixed(1)+' cm/s');
  });
