import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const root=process.env.DOG_MODULE_ROOT?pathToFileURL(process.env.DOG_MODULE_ROOT.replace(/\/$/,'')+'/'):new URL('../../docs/',import.meta.url);
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const T=await import(pathToFileURL(modulePath).href);
const {GLTFLoader}=await import(new URL('../examples/jsm/loaders/GLTFLoader.js',pathToFileURL(modulePath)));
const {makeDogRig,DOG_SCULPT}=await import(new URL('dog_rig.js',root));
const dogs=JSON.parse(readFileSync(new URL('model.json',root))).furniture.filter(f=>f.category==='dog');
export async function pivot(){
 const results=[];
 for(const [i,dog] of dogs.entries()){
  const bytes=readFileSync(new URL(DOG_SCULPT[i?'sara':'maji'].url,root));
  const sculpt=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
  let slide=0,paw=0,body=0,stepped=new Set(),contacts=0,lowMin=Infinity,lowMax=-Infinity;
  for(let seed=0;seed<12;seed++){
   const {root:r,update}=makeDogRig(T,dog);r.userData.mountSculpt(sculpt);
   let prev=[],marks=[],last,heading=seed,sp=(.5+.35*seed)*(seed%2?-1:1);
   const pads=['front-near','front-far','rear-near','rear-far'].map(name=>{
    const mesh=r.getObjectByName('sculpt-'+name+'-hip').children[0],a=mesh.geometry.attributes.position,p=new T.Vector3(),ids=[];
    let low=Infinity,n=0;for(let k=0;k<a.count;k++)low=Math.min(low,a.getY(k));
    for(let k=0;k<a.count;k++)if(a.getY(k)<low+1.2){ids.push(k);p.add(new T.Vector3().fromBufferAttribute(a,k));n++;}
    return {mesh,ids,p:p.divideScalar(n)};
   });
   for(let k=-60;k<300;k++){
    if(k>=0&&k<240)heading+=sp/60*(k>120?-1:1);
    update(1/60,{state:'stand',speed:0,x:0,y:0,heading});r.updateMatrixWorld(true);
    const c=r.getObjectByName('body').localToWorld(new T.Vector3(0,dog.h*.52,0));
    if(k>=0&&last)body=Math.max(body,c.distanceTo(last));last=c;
    if(k>=0&&k%10===0){
     let low=Infinity;const v=new T.Vector3();
     for(const {mesh,ids} of pads)for(const j of ids)
      low=Math.min(low,v.fromBufferAttribute(mesh.geometry.attributes.position,j).applyMatrix4(mesh.matrixWorld).y);
     lowMin=Math.min(lowMin,low);lowMax=Math.max(lowMax,low);
    }
    pads.forEach(({mesh,p},j)=>{
     const q=p.clone().applyMatrix4(mesh.matrixWorld);
     if(k>=0&&prev[j]){const d=q.distanceTo(prev[j]);paw=Math.max(paw,d);if(d>.1)stepped.add(j);}
     prev[j]=q;
     if(!r.userData.pawContacts[j]){marks[j]=null;return;}
     contacts++;
     if(!marks[j])marks[j]=q;else if(k>=0)slide=Math.max(slide,Math.hypot(q.x-marks[j].x,q.z-marks[j].z));
    });
   }
  }
  results.push({slide,paw,body,stepped:stepped.size,contacts,lowMin,lowMax});
 }
 return results;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)console.log(await pivot());
