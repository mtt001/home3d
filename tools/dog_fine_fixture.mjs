import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const modulePath=process.env.HOME3D_THREE_MODULE;
const NAMES=['front-near','front-far','rear-near','rear-far'];
export async function dog(id){
  const T=await import(pathToFileURL(modulePath).href);
  const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)).href);
  const {makeDogRig}=await import('../docs/dog_rig.js'),looks=await import('../docs/dog_looks.js');
  const {root,update}=makeDogRig(T,{id});
  const file=readFileSync(new URL(`../docs/assets/dogs/${id==='狗-1'?'maji':'sara'}-sculpt-v5.glb`,import.meta.url));
  const gltf=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  const {refineFace}=await import('../docs/dog_fur_shape.js');
  root.userData.mountSculpt(gltf,looks);
  // Browser mounting refines the mounted mesh and binds its expression
  // callbacks there. Reproduce that order in the headless fixture.
  const head=root.getObjectByName('sculpt-head').children[0];
  refineFace(T,head,id==='狗-2');
  const {sculptFace}=await import('../docs/dog_naturals.js');
  const {bindFaceExpression}=await import('../docs/dog_fur_shape.js');
  root.getObjectByName('head').userData.flex=bindFaceExpression(head,sculptFace(head,id==='狗-2'),root.getObjectByName('head'));
  const legs=NAMES.map(n=>{
    const hip=root.getObjectByName(n+'-hip'),mesh=hip.getObjectByName('sculpt-'+hip.name).children[0];
    const p=mesh.geometry.attributes.position.array;let low=Infinity;
    for(let j=1;j<p.length;j+=3)low=Math.min(low,p[j]);
    const ids=[];for(let j=1;j<p.length;j+=3)if(p[j]<low+1.2)ids.push(j-1);
    return {mesh,ids};
  });
  const pads=()=>{root.updateMatrixWorld(true);return legs.map(({mesh,ids})=>{
    const p=mesh.geometry.attributes.position.array,sum=new T.Vector3();
    for(const j of ids){sum.x+=p[j];sum.y+=p[j+1];sum.z+=p[j+2];}
    return sum.divideScalar(ids.length).applyMatrix4(mesh.matrixWorld);
  });};
  // What is drawn, and the pose under it.
  const step=(pose,dt=1/60)=>{
    update(dt,{x:0,y:0,heading:0,...pose});
    return pads();
  };
  return {T,root,head,update,pads,step};
}
