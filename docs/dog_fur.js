import {petContact} from './dog_fur_contact.js';
import {posture} from './dog_fur_motion.js';
import {expressionLayer} from './dog_fur_face.js';
// The coat itself is in the sculpts (strand-fur cards, dog_looks.js). Here: wet coat, face and posture.
export function furTier(query){
  const value=new URLSearchParams(query).get('dogFur');
  return value==='0'||value==='low'?0:value==='medium'?1:2;
}
export function dress(T,root,tier,sara=false){
  if(!tier)return;
  const motion={flexion:{value:0},settle:{value:0},sideCurl:{value:0},sleep:{value:0}};
  const surfaces=[];
  for(const name of ['body','tail','head','front-near-hip','front-far-hip','rear-near-hip','rear-far-hip']){
    const part=root.getObjectByName('sculpt-'+name)?.children[0];
    if(!part?.isMesh)continue;
    const mat=part.material,base=mat.color.clone(),rough=mat.roughness;
    surfaces.push(wet=>{
      mat.color.copy(base).multiplyScalar(1-.22*wet);
      mat.roughness=rough*(1-.58*wet);
    });
  }
  const face=expressionLayer(T,root,tier,sara,motion);
  let wet=0;
  const step=(dt,pose)=>{
    face?.(dt,pose);
    const shake=pose.activity==='shake';
    // Bathed (dog_bath.js): soaked fur dries over three minutes.
    const bath=root.userData.bath;
    if(bath)bath.wet=Math.max(0,bath.wet-dt/180);
    wet=shake&&!bath?.wet?Math.min(1,wet+dt*1.4):Math.max(0,wet-dt/15);
    const soaked=Math.max(wet,bath?.wet||0);
    for(const dampen of surfaces)dampen(soaked);
  };
  const stance=posture(sara,motion),contact=petContact(T,root,sara);
  step.posture=(head,tail,gait,trot,travel,folded,curl,roll,h,dt,pose,bendTurn,round)=>{
    stance(head,tail,gait,trot,travel,folded,curl,roll,h,bendTurn,round);
    const {eyes,rub,lean}=contact(dt,pose);
    motion.sleep.value=Math.max(motion.sleep.value,eyes);
    head.rotation.x+=.29*rub+.14*lean;
    head.rotation.y-=.17*rub+.15*lean;
    head.rotation.z+=.16*eyes;
    head.position.z+=1.42*rub+.86*lean;
    head.position.y+=eyes*1.45+.45*rub;
  };
  return step;
}
