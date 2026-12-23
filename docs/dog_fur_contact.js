// Sample the same palm point as motion_qa. The previous frame's hand and
// crown share world coordinates, including parent offsets in the home view.
export function petContact(T,root,sara){
  const palm=new T.Vector3(),crown=new T.Vector3();
  const skull=root.getObjectByName('head');
  let touch=0,lean=0,age=0;
  return (dt,pose)=>{
    const hand=pose.petHand;
    let pressure=0,side=0;
    if(hand&&skull&&pose.playMood==='pet'){
      hand.localToWorld(palm.set(0,.2,-.075));
      // Anywhere on her head or neck counts, not only the top of it.
      skull.localToWorld(crown.set(1.5,3,0));
      const gap=palm.distanceTo(crown);
      pressure=1-T.MathUtils.smoothstep(gap,9,15);
      root.worldToLocal(palm);root.worldToLocal(crown);
      side=T.MathUtils.clamp((palm.z-crown.z)/4,-1,1);
    }
    if(pressure>.05)age+=dt;
    else if(touch<.01)age=0;
    touch+=(pressure-touch)*(1-Math.exp(-dt*(sara?6:9)));
    lean+=((pressure*side)-lean)*(1-Math.exp(-dt*6));
    root.userData.petted=touch;   // her ears go back a little under the hand (dog_rig)
    const rub=touch*Math.sin(age*(sara?3.6:4.4))*(sara?.78:1);
    return {eyes:touch,rub,lean};
  };
}
