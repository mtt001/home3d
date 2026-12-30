import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {makeDogRig} from './dog_rig.js';
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path&&'Set THREE_MODULE or HOME3D_THREE_MODULE';
for(const id of ['狗-1','狗-2'])for(const hz of [10,30,60])for(const mode of ['sit','window','sleep'])
  test(id+' stays attached after '+mode+' relocation at '+hz+' Hz',{skip},async()=>{
    const T=await import(pathToFileURL(path).href),{root,update}=makeDogRig(T,{id});
    const pose={state:mode==='sit'?'sit':'stand',heading:0,x:0,y:0,...(mode==='sleep'?{sofa:'sleep'}:{})};
    for(let n=0;n<hz*3;n++)update(1/hz,pose);
    root.updateMatrixWorld(true);
    const names=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip','tail'];
    const before=names.map(name=>new T.Vector3().setFromMatrixPosition(root.getObjectByName(name).matrixWorld).sub(root.position));
    if(mode==='sit'){pose.state='stand';update(1/hz,pose);}
    root.position.x+=mode==='window'?114:3000;
    update(1/hz,pose);root.updateMatrixWorld(true);
    for(const [i,name] of names.entries()){
      const node=root.getObjectByName(name);
      const relative=new T.Vector3().setFromMatrixPosition(node.matrixWorld).sub(root.position);
      assert.ok(relative.distanceTo(before[i])<80,name+' moved relative to root');
      const v=name==='tail'?new T.Vector3().setFromMatrixPosition(node.matrixWorld):
        new T.Vector3(0,-42*.401,0).applyMatrix4(node.matrixWorld);
      assert.ok(v.distanceTo(root.position)<100,name+' detached '+v.distanceTo(root.position));
    }
  });
