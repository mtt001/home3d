// Render-only view: leave the follow camera and OrbitControls unchanged.
// Follow the shoulders rather than the nose so each step stays readable.
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
export function fetchCamera(T){
  const eye=new T.Vector3(),aim=new T.Vector3(),lens=new T.PerspectiveCamera();
  const saved=new T.Vector3(),rotation=new T.Quaternion();
  let mix=0,tracking=false;
  function track(beat,dogs,dt){
    const seconds=8*beat.round+beat.t;
    // Move around the outside of both dogs between throws. The midpoint
    // of the arc looks back at the owner and both harnesses.
    const handoff=smooth((seconds-6.64)/2.7);
    const side=1-2*handoff,arc=4*handoff*(1-handoff);
    const left=dogs[0].position,right=dogs[1].position;
    aim.lerpVectors(left,right,handoff);
    const wide=smooth((beat.t-.87)/.65)*(1-smooth((beat.t-2.54)/.96));
    const lead=wide*smooth((beat.t-1.5)/.65);
    aim.x+=side*(.06+.28*lead);
    aim.z+=.04+.46*lead;
    aim.y+=.24+.64*wide+.21*arc;
    const distance=1.26+1.32*wide;
    const x=aim.x+side*distance*.81,z=aim.z-distance*.58+3.25*arc;
    const y=aim.y+.39+.58*wide+.53*arc;
    const ease=tracking?-Math.expm1(-15*dt):1;
    eye.x+=(x-eye.x)*ease;eye.y+=(y-eye.y)*ease;eye.z+=(z-eye.z)*ease;
    lens.position.copy(eye);lens.lookAt(aim);
    tracking=true;
  }
  function frame(camera,enabled,beat,dogs,dt,draw){
    if(!enabled&&mix===0)return draw();
    dt=Math.min(.1,dt);
    if(enabled&&beat)track(beat,dogs,dt);
    mix+=((enabled&&beat?1:0)-mix)*-Math.expm1(-4*dt);
    if(!enabled&&mix<.001){mix=0;tracking=false;return draw();}
    saved.copy(camera.position);rotation.copy(camera.quaternion);
    const weight=smooth(mix);
    camera.position.lerp(eye,weight);
    camera.position.y+=5*weight*(1-weight);
    camera.quaternion.slerp(lens.quaternion,weight);
    try{return draw();}finally{
      camera.position.copy(saved);camera.quaternion.copy(rotation);camera.updateMatrixWorld();
    }
  }
  return {frame,reset(){mix=0;tracking=false;}};
}
