// The walk page draws the dogs in metres (root scale .01). They must pose as they do in centimetres.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const NAMES=['front-near','front-far','rear-near','rear-far'],DT=1/60;
// [state, cm/s, seconds]
const PLAN=[['idle',0,1],['sit',0,3],['idle',0,2],['walk',110,2],['idle',0,1.5],['sniff',0,1.5],['sit',0,3]];

async function run(id,unit){
  const T=await import(pathToFileURL(modulePath).href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const {makeDogRig}=await import('./dog_rig.js'),looks=await import('./dog_looks.js');
  const random=Math.random;let seed=1;Math.random=()=>(seed=seed*16807%2147483647)/2147483647;
  try{
    const {root,update}=makeDogRig(T,{id});
    root.scale.setScalar(unit);   // before the coat arrives, as on the page
    const file=readFileSync(new URL(`./assets/dogs/${id==='狗-1'?'maji':'sara'}-sculpt-v5.glb`,import.meta.url));
    root.userData.mountSculpt(await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),''),looks);
    const legs=NAMES.map(n=>{
      const mesh=root.getObjectByName(n+'-hip').getObjectByName('sculpt-'+n+'-hip').children[0];
      const p=mesh.geometry.attributes.position.array;let low=Infinity;
      for(let j=1;j<p.length;j+=3)low=Math.min(low,p[j]);
      const ids=[];for(let j=1;j<p.length;j+=3)if(p[j]<low+1.2)ids.push(j-1);
      return {mesh,ids};
    });
    const frames=[];let x=0,phase=0;
    for(const [state,speed,seconds] of PLAN)for(let i=0;i<seconds/DT;i++){
      x+=speed*DT;phase+=speed*DT*.08;
      root.position.set(x*unit,1700*unit,0);
      const at=root.position;
      update(DT,{state,speed,phase,viewTarget:{x:at.x+100,z:at.z+40}});
      assert.equal(root.scale.x,unit);assert.ok(Math.abs(root.position.x-x*unit)<1e-9);
      root.updateMatrixWorld(true);
      const inverse=root.matrixWorld.clone().invert();
      frames.push(legs.map(({mesh,ids})=>{   // each sole, in the dog's own centimetres
        const p=mesh.geometry.attributes.position.array,sum=new T.Vector3();
        for(const j of ids){sum.x+=p[j];sum.y+=p[j+1];sum.z+=p[j+2];}
        return sum.divideScalar(ids.length).applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
      }));
    }
    return frames;
  }finally{Math.random=random;}
}

for(const id of ['狗-1','狗-2'])test(`${id}: a dog drawn in metres poses like one in centimetres`,{skip},async()=>{
  const cm=await run(id,1),metres=await run(id,.01);
  let gap=0,high=-Infinity,wide=0;
  metres.forEach((frame,i)=>frame.forEach((paw,k)=>{
    gap=Math.max(gap,paw.distanceTo(cm[i][k]));high=Math.max(high,paw.y);wide=Math.max(wide,Math.hypot(paw.x,paw.z));
  }));
  assert.ok(gap<.05,`paw ${gap} cm from its centimetre pose`);
  assert.ok(high<12&&wide<45,`paw out of a leg's reach: ${high} cm up, ${wide} cm out`);
});
