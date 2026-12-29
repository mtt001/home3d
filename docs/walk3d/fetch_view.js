// First-person fetch only. Keep the rig and finger animation intact and
// fade the sleeve towards the elbow without changing the shared outfit.
function forearmView(T,mesh){
  const source=mesh.geometry,{skinIndex:skin,skinWeight:weights,color}=source.attributes;
  if(!mesh.isSkinnedMesh||!skin||!weights||!source.index||!mesh.material.visible)return null;
  const distal=mesh.skeleton.bones.map(b=>/^(lowerarm|forearm-twist|sleeve-wrist|palm|thumb|hand-thumb|middlehand|fingers|fseg-)/i.test(b.name));
  const rgba=new T.Float32BufferAttribute(new Float32Array(skin.count*4),4);
  for(let i=0;i<skin.count;i++){
    // The sleeve stores torso first even when its influence is zero.
    let weight=0;
    for(let j=0;j<4;j++)if(distal[skin.getComponent(i,j)])weight+=weights.getComponent(i,j);
    const alpha=smooth((weight-.45)/.55);
    rgba.setXYZW(i,color?.getX(i)??1,color?.getY(i)??1,color?.getZ(i)??1,alpha);
  }
  const indices=source.index.array,keep=[];
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(rgba.getW(a)||rgba.getW(b)||rgba.getW(c))keep.push(a,b,c);
  }
  if(!keep.length)return null;
  const geometry=new T.BufferGeometry();
  for(const [key,value] of Object.entries(source.attributes))geometry.setAttribute(key,value);
  geometry.setAttribute('color',rgba);
  geometry.setIndex(keep);
  const material=mesh.material.clone();
  material.vertexColors=true;
  material.transparent=true;
  material.alphaTest=.001;
  material.onBeforeCompile=mesh.material.onBeforeCompile;
  material.customProgramCacheKey=mesh.material.customProgramCacheKey;
  // At the curb the elbows are outside the frame. Reuse the same
  // triangle selection with the original opaque sleeve colours.
  const solid=new T.BufferGeometry();
  for(const [key,value] of Object.entries(source.attributes))solid.setAttribute(key,value);
  solid.setIndex(geometry.index);
  return {geometry,material,solid};
}

export function fetchArms(T,root){
  const views=[];
  let hands;
  const collect=()=>{
    views.length=0;hands=root.userData.sculptedHands;
    root.traverse(mesh=>{
      if(mesh.isMesh)views.push({mesh,arms:forearmView(T,mesh)});
    });
  };
  collect();
  return (active,draw,curb=false)=>{
    if(!active)return draw();
    if(hands!==root.userData.sculptedHands)collect();   // the sculpted hands arrived after this view was made
    try{
      for(const view of views){
        const {mesh,arms}=view;
        view.visible=mesh.visible;
        view.source=mesh.geometry;
        view.material=mesh.material;
        if(arms){
          mesh.geometry=curb?arms.solid:arms.geometry;
          if(!curb)mesh.material=arms.material;
        }else mesh.visible=false;
      }
      return draw();
    }finally{
      for(const {mesh,source,material,visible} of views){
        mesh.geometry=source;mesh.material=material;mesh.visible=visible;
      }
    }
  };
}

function smooth(t){
  const x=Math.min(1,Math.max(0,t));
  return x*x*(3-2*x);
}
export function fetchEyes(T){
  const aim=new T.Vector3(),look=new T.Vector3();
  const forward=new T.Vector3(0,0,1),ray=new T.Vector3();
  const facing=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI);
  const base=new T.Quaternion(),eye=new T.Vector3();
  const lastEye=new T.Vector3(),lastAngle=new T.Quaternion();
  let tracking=false,leaving=0;
  return (camera,p,beat,ball,dt,snap)=>{
    if(!beat){
      // A manual return can interrupt the deepest part of the kneel.
      // Ease back to the normal walking camera, but never override a cut.
      if(tracking)leaving=.59;
      tracking=false;
      leaving=snap?0:Math.max(0,leaving-dt);
      if(leaving){
        camera.position.lerp(lastEye,smooth(leaving/.59));
        camera.quaternion.slerp(lastAngle,smooth(leaving/.59));
      }
      return;
    }
    const bend=beat.pickup?.bend||0;
    const seconds=beat.round*8+beat.t;
    const mix=smooth(seconds/.85)*smooth((16-seconds)/.5);
    base.copy(camera.quaternion);
    eye.set(p.x+.59*bend,p.y+1.62-.69*bend,p.z+.23+.30*bend+.47*bend*(1-bend));
    camera.position.lerp(eye,mix);
    aim.set(p.x+(beat.round?-.26:.26),p.y+.4,p.z+.88);
    if(ball?.visible){
      const lead=smooth((beat.t-1.24)/.32)*smooth((2.36-beat.t)/.4);
      aim.lerp(ball.position,(.84+.12*lead)*smooth(ball.scale.x));
      aim.z=Math.max(p.z+.21,aim.z);
    }
    const rate=8+6*smooth((beat.t-1.22)/.34)*smooth((2.4-beat.t)/.46);
    if(!tracking||snap)look.copy(aim);
    else look.lerp(aim,-Math.expm1(-dt*rate));
    // Pitch through straight down without the 180-degree roll of lookAt.
    ray.subVectors(look,camera.position).normalize();
    camera.quaternion.setFromUnitVectors(forward,ray).multiply(facing);
    camera.quaternion.slerp(base,1-mix);
    if(tracking&&!snap){
      const angle=lastAngle.angleTo(camera.quaternion);
      if(angle>5.1*dt)camera.quaternion.slerp(lastAngle,1-5.1*dt/angle);
    }
    lastEye.copy(camera.position);lastAngle.copy(camera.quaternion);
    tracking=mix>0;
  };
}

// Follow a real scent stop, never the side of a passing tree. Blend back
// to the route bearing before the next step or after an early return.
export function scentView(T){
  const gaze=new T.Quaternion(),straight=new T.Quaternion(),target=new T.Vector3();
  let weight=0;
  return (cam,enabled,dog,remaining,dt,snap)=>{
    if(!enabled||snap)weight=0;
    if(!enabled)return;
    if(dog){
      target.copy(dog.position);target.y+=.23;
      straight.copy(cam.quaternion);
      cam.lookAt(target);
      gaze.copy(cam.quaternion);
      cam.quaternion.copy(straight);
      weight=smooth((2.6-remaining)/.88)*smooth(remaining/.82);
    }else weight=Math.max(0,weight-dt/.72);
    if(weight)cam.quaternion.slerp(gaze,weight);
  };
}

// Keep the horizon tied to the street even when the dogs are directly
// below the eye. Pan in camera space instead of rolling through vertical.
export function curbView(T){
  const previous=new T.Quaternion(),base=new T.Quaternion(),aim=new T.Vector3();
  let following=false,lean=0;
  return (cam,enabled,dir,look,dt,snap)=>{
    if(!enabled||snap){following=false;lean=0;return;}
    if(!following&&!look)return;
    base.copy(cam.quaternion);
    if(!following)previous.copy(base);
    if(look){
      aim.copy(cam.position).addScaledVector(dir,.23);
      aim.y-=1.34;
      cam.lookAt(aim);
      // Lean over the grips. Continue through vertical with local pitch,
      // rather than letting lookAt turn the camera upside down.
      cam.rotateX(-.155);
      cam.rotateY((1-2*look.mix)*.087);
      cam.quaternion.slerp(base,1-look.weight);
    }
    // Also ease back after a manual departure, including uphill returns.
    const distance=previous.angleTo(cam.quaternion);
    const limit=2.55*Math.min(dt,.1);
    if(distance>limit)cam.quaternion.slerp(previous,1-limit/distance);
    const travel=.86*Math.min(dt,.1);
    lean+=Math.max(-travel,Math.min(travel,.42*(look?.weight??0)-lean));
    cam.position.addScaledVector(dir,lean);
    following=!!look||distance>limit||lean>0;
    previous.copy(cam.quaternion);
  };
}
