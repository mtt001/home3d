// Sample only the indexed pavement triangles. Reject missing edges and
// disconnected decks instead of tipping the dog toward an adjacent road.
export function grade(a,b,y,r){
  const left=Math.abs(a-y)<r*1.15,right=Math.abs(b-y)<r*1.15;
  if(left&&right)return (b-a)/(2*r);
  return left?(y-a)/r:right?(b-y)/r:0;
}

export function pawSlope(dog,pavement,heel,dt,snap){
  const {x,y,z}=dog.position,r=.135;
  const plane=dog.userData.pawPlane??={x:0,z:0};
  let gx=0,gz=0;
  if(heel>0){
    const top=pavement(x,z);
    if(Math.abs(top-y)<.035){
      gx=grade(pavement(x-r,z),pavement(x+r,z),top,r);
      gz=grade(pavement(x,z-r),pavement(x,z+r),top,r);
      const weight=heel*heel*(3-2*heel)/Math.max(1,Math.hypot(gx,gz));
      gx*=weight;gz*=weight;
    }
  }
  const blend=snap?1:1-Math.exp(-dt*14);
  plane.x+=(gx-plane.x)*blend;
  plane.z+=(gz-plane.z)*blend;
  if(Math.abs(plane.x)+Math.abs(plane.z)<.0001)plane.x=plane.z=0;
  // Keep the yaw used by the gait and leash. Rotate the local ground
  // normal onto (-gx, 1, -gz) after the flat-ground rig has finished.
  const yaw=dog.rotation.y,c=Math.cos(yaw),s=Math.sin(yaw);
  const pitch=Math.atan(plane.x*c-plane.z*s);
  const roll=-Math.atan((plane.x*s+plane.z*c)*Math.cos(pitch));
  dog.rotation.set(roll,yaw,pitch,'YZX');
  // floorAt includes 9 mm of clearance. The pad soles are about another
  // 8 mm above the root. Fade out the correction on level ground.
  plane.drop=Math.min(.017,.05*Math.hypot(plane.x,plane.z));
}
