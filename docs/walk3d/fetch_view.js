// Keep the original skinning, finger poses and materials. Only the triangle
// list changes while looking out through the owner's eyes.
export function fetchArms(T,root){
  const views=[];
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const source=mesh.geometry,skin=source.attributes.skinIndex;
    let arms=null;
    if(mesh.isSkinnedMesh&&skin&&source.index){
      // Keep the whole shirt attached to the sleeves. The head and
      // its accessories are the only surfaces around the lens.
      const head=mesh.skeleton.bones.map(b=>/^(head|neck)/i.test(b.name));
      const weights=source.attributes.skinWeight,hide=new Uint8Array(skin.count);
      for(let i=0;i<skin.count;i++)for(let j=0;j<4;j++){
        if(head[skin.getComponent(i,j)]&&weights.getComponent(i,j)>.35)hide[i]=1;
      }
      const indices=source.index.array,keep=[];
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        if(!hide[a]&&!hide[b]&&!hide[c])keep.push(a,b,c);
      }
      if(keep.length===indices.length)arms=source;
      else if(keep.length){
        arms=new T.BufferGeometry();
        for(const [key,value] of Object.entries(source.attributes))arms.setAttribute(key,value);
        arms.setIndex(keep);
      }
    }
    views.push({mesh,source,arms});
  });
  return (active,draw)=>{
    if(!active)return draw();
    try{
      for(const view of views){
        const {mesh,arms}=view;
        view.visible=mesh.visible;
        if(arms)mesh.geometry=arms;
        else mesh.visible=false;
      }
      draw();
    }finally{
      for(const {mesh,source,visible} of views){
        mesh.geometry=source;mesh.visible=visible;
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
