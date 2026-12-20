import {makePortrait} from './avatar_face.js';

// Extend the existing sparse portrait range. All offsets are relative to the
// fresh portrait pass, never to the previous frame.
export function facePerformance(T,mesh,fit,grain){
  const step=makePortrait(T,mesh,fit,grain);
  if(!step || !grain)return step;
  const pos=mesh.geometry.attributes.position;
  const matrix=new T.Matrix4().copy(mesh.matrixWorld).invert().multiply(fit.matrixWorld);
  const inv=matrix.clone().invert(), m=matrix.elements, point=new T.Vector3();
  const cards=[];
  for(const part of mesh.userData.parts){
    const name=part.name.slice(7);
    if(!['eyelid','eye-glint','eye-white','almond-eye','smile','lip','brow'].includes(name))continue;
    for(let j=0;j<part.vertexCount;j++){
      const i=part.vertexStart+j;
      point.fromBufferAttribute(pos,i).applyMatrix4(inv);
      const x=Math.abs(point.x);
      cards.push({i,name,x,y:point.y,edge:Math.max(0,1-((x-.202)/.079)**2),row:j%4});
    }
  }
  return (...args)=>{
    const state=step(...args);
    if(!args[0] || !grain.value)return state;
    const blink=state.blink;
    for(const p of cards){
      let dy=0,dz=0;
      if(p.name==='eyelid'){
        // Keep the crease attached to the brow. The lash travels down the cornea.
        dy=p.edge*blink*(p.row===3 ? .032 : -.009);
        dz=.007*p.edge*blink;
      }else if(p.name==='eye-glint'||p.name==='almond-eye'||p.name==='eye-white'){
        // Retreat beneath the lid instead of leaving a luminous slit.
        dz=-.024*blink*blink;
      }
      const w=grain.value,i=p.i;
      pos.setXYZ(i,pos.getX(i)+w*(m[4]*dy+m[8]*dz),
        pos.getY(i)+w*(m[5]*dy+m[9]*dz),pos.getZ(i)+w*(m[6]*dy+m[10]*dz));
    }
    return state;
  };
}
