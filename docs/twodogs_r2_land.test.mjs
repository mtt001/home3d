import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {makeDogRig,DOG_SCULPT} from './dog_rig.js';
import {sofaSeats,beginVisit,visitPose} from './dog_sofa.js';
import * as looks from './dog_looks.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const id of ['狗-1','狗-2'])for(const hz of [30,60])for(const fast of [false,true])
  test(id+' lands forefeet first from the armchair at '+hz+' Hz '+(fast?'called':'normal'),{skip},async()=>{
    const T=await import(pathToFileURL(path).href);
    const {GLTFLoader}=await import(pathToFileURL(path.replace('/build/three.module.js','/examples/jsm/loaders/GLTFLoader.js')).href);
    const b=readFileSync('docs/'+DOG_SCULPT[id==='狗-1'?'maji':'sara'].url);
    const sculpt=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
    const m=JSON.parse(readFileSync('docs/model.json')),f=m.furniture.find(x=>x.category==='armchair'&&sofaSeats(x,m.version).length);
    const slot=sofaSeats(f,m.version)[0],v=beginVisit(slot,slot.approach,()=>.2,false,null),origin=slot.approach;
    const r=makeDogRig(T,{id});r.root.userData.mountSculpt(sculpt,looks);
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>r.root.getObjectByName(n+'-hip'));
    let p={...origin,heading:v.landing,state:'stand',elevation:0},fore=null,hind=null;
    const feed=()=>{
      r.root.position.set(p.x-origin.x,p.elevation||0,p.y-origin.y);r.root.rotation.y=-p.heading;
      r.update(1/hz,{...p,x:p.x-origin.x,y:p.y-origin.y,rigOrigin:origin});r.root.updateMatrixWorld(true);
    };
    for(let n=0;n<hz;n++)feed();
    for(let n=0;n<hz*40&&!['sleep','perch','watch','settle'].includes(v.phase);n++){p=visitPose(v,1/hz,false,false);if(!p)break;feed();}
    for(let n=0;n<2*hz;n++){p=visitPose(v,1/hz,false,false);if(!p)break;feed();}
    v.leaving=true;v.userExit=fast;
    for(let n=0;n<4*hz;n++){
      p=visitPose(v,1/hz,false,false)||{...origin,heading:v.landing+Math.PI,state:'stand',elevation:0};feed();
      if(fore===null&&hips.slice(0,2).some(h=>r.root.userData.lowest(h)<.8))fore=n/hz;
      if(hind===null&&hips.slice(2).some(h=>r.root.userData.lowest(h)<.8))hind=n/hz;
    }
    assert.ok(fore!==null&&hind!==null&&hind-fore>=.05-1e-6&&hind-fore<=.10+1e-6,'contact lag '+(hind-fore));
  });
