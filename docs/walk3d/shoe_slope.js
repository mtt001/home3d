import {grade} from './paw_slope.js';

// FootL/R are independent ankle targets. Keep the shared walk cycle in
// its flat centimetre frame and add terrain only in the outdoor scene.
export function shoeSlope(T,feet,shins=[]){
  const poses=feet.map((foot,i)=>({foot,shin:shins[i],position:foot.position.clone(),rotation:foot.quaternion.clone(),
    plane:{x:0,z:0,y:0},weight:0}));
  const up=new T.Vector3(0,1,0),point=new T.Vector3(),normal=new T.Vector3();
  const tilt=new T.Quaternion(),parent=new T.Quaternion();
  const leg=new T.Vector3(),lift=new T.Vector3(),stretch=new T.Matrix4(),inverse=new T.Matrix4();
  let applied=false;
  function restore(){
    if(!applied)return;
    for(const {foot,position,rotation,shin} of poses){
      foot.position.copy(position);
      foot.quaternion.copy(rotation);
      if(shin){shin.matrixAutoUpdate=true;shin.updateMatrix();}
      delete foot.userData.shoePlane;
    }
    applied=false;
  }
  function update(root,pavement,heel,dt,snap){
    const blend=snap?1:1-Math.exp(-dt*18),r=.12;
    for(const pose of poses){
      const {foot,position,rotation,plane,shin}=pose;
      position.copy(foot.position);rotation.copy(foot.quaternion);
      point.setFromMatrixPosition(foot.matrixWorld);
      const {x,z}=point,top=heel>0?pavement(x,z):-Infinity;
      const above=top-root.position.y;
      const w=Math.abs(above)<.26?heel*heel*(3-2*heel):0;
      pose.weight+=(w-pose.weight)*blend;
      const gx=w?grade(pavement(x-r,z),pavement(x+r,z),top,r):0;
      const gz=w?grade(pavement(x,z-r),pavement(x,z+r),top,r):0;
      plane.x+=(gx*w-plane.x)*blend;
      plane.z+=(gz*w-plane.z)*blend;
      if(pose.weight<.0001){plane.y=0;continue;}
      applied=true;
      normal.set(-plane.x,1,-plane.z).normalize();
      tilt.setFromUnitVectors(up,normal);
      foot.parent.getWorldQuaternion(parent);
      foot.quaternion.premultiply(parent).premultiply(tilt).premultiply(parent.invert());
      // Retain the animation's swing clearance. Limit reach at broken
      // edges where the two ankles can straddle different surfaces.
      const ankle=.0472;
      const shift=w?Math.max(-.10,Math.min(.10,above+ankle*(1/normal.y-1))):0;
      // A planted foot must follow a descending root within one frame.
      // Rate-limit changes at tile edges instead of filtering out the step.
      const offset=shift*w-plane.y,limit=1.8*dt;
      plane.y+=snap?offset:Math.max(-limit,Math.min(limit,offset*(1-Math.exp(-100*dt))));
      if(shin){
        // Distribute the ankle correction from zero at the knee to the
        // full offset at the cuff, without altering the hip or upper body.
        inverse.copy(shin.matrixWorld).invert();
        leg.copy(point).applyMatrix4(inverse);
        lift.copy(point);lift.y+=plane.y;
        lift.applyMatrix4(inverse).sub(leg);
        leg.multiplyScalar(1/Math.max(.0001,leg.lengthSq()));
        stretch.identity();
        for(let i=0;i<3;i++)for(let j=0;j<3;j++)
          stretch.elements[4*i+j]+=leg.getComponent(i)*lift.getComponent(j);
        shin.matrixAutoUpdate=false;
        shin.matrix.multiply(stretch);
        shin.updateMatrixWorld(true);
      }
      point.y+=plane.y;
      foot.position.copy(foot.parent.worldToLocal(point));
      foot.updateMatrixWorld(true);
      plane.floor=root.position.y+plane.y-ankle*(1/normal.y-1);
      foot.userData.shoePlane=plane;
    }
  }
  return {restore,update};
}
