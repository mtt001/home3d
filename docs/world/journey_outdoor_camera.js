// Outdoor camera guard (scene centimetres). The follow and bird cameras stand a fixed offset behind the owner, so on a
// steep descent they sat inside the hill and the slope hid the owner, and a street lamp or tree trunk could stand
// right on the lens. The guard keeps the camera above the terrain, keeps the terrain from hiding the owner, and
// keeps it off poles and trunks, and keeps buildings from standing between it and the owner. It only ever moves the camera a little: lift first, then closer to the owner.
export const TERRAIN_CLEAR=45;     // camera at least this far above the ground under it
export const VIEW_CLEAR=25;        // the owner->camera line stays this far above the ground along its length
export const POLE_CLEAR=45;        // camera at least this far from the surface of a pole or trunk
export const POLE_TOP=900;         // poles/trunks are taller than any camera we use (cm above their ground)
const SHRINKS=[1,.85,.7,.55,.42,.3,.2];
// A building never pulls the lens both below this share of the view and nearer than SIGHT_NEAR (cm): a metre behind his
// back the dogs are out of the picture, which is worse than a wall corner crossing the sight line for a moment.
export const SIGHT_MIN_SHRINK=.55,SIGHT_NEAR=200;
const LIFTS=[0,60,120,200,320,480];
const SAMPLES=24;
const RELEASE_SHRINK=.7,RELEASE_LIFT=160; // per second (real time): the guard lets go slowly, never snaps back

const lerp=(a,b,t)=>a+(b-a)*t;

// groundY(x,z): scene height of the ground (cm). poles.each(x,z,reach,visit): visit({x,z,r}) for poles within reach.
// blocked(head,camera): a building stands on that line (scene cm).
export function createOutdoorCameraGuard({groundY,poles=null,clearance=null,nearFacade=null,blocked=null}){
  let shrink=1,lift=0,primed=false;
  const build=(view,s,l)=>{
    const t=view.target,c=view.camera;
    const x=lerp(t[0],c[0],s),z=lerp(t[2],c[2],s),base=lerp(t[1],c[1],s);
    return [x,Math.max(base,groundY(x,z)+TERRAIN_CLEAR)+l,z];
  };
  // The owner's head line must clear the ground: sampled from just beside the owner to the camera.
  const seesOwner=(view,cam)=>{
    const t=view.target,head=[t[0],t[1]+60,t[2]];
    for(let k=2;k<=SAMPLES;k++){
      const f=k/SAMPLES,x=lerp(head[0],cam[0],f),z=lerp(head[2],cam[2],f),y=lerp(head[1],cam[1],f);
      if(groundY(x,z)+VIEW_CLEAR>y)return false;
    }
    return true;
  };
  const hidden=(view,cam)=>!!blocked?.([view.target[0],view.target[1]+60,view.target[2]],cam);
  const valid=(view,s,l,buildings=true)=>{
    const cam=build(view,s,l);
    return cam[1]>=groundY(cam[0],cam[2])+TERRAIN_CLEAR-.5&&seesOwner(view,cam)&&!(buildings&&hidden(view,cam));
  };
  // Where no candidate sees past the buildings, fall back to the terrain rules alone.
  function solve(view,buildings=!!blocked){
    for(const s of SHRINKS){
      if(buildings&&s<SIGHT_MIN_SHRINK&&s*Math.hypot(view.camera[0]-view.target[0],view.camera[2]-view.target[2])<SIGHT_NEAR)break;
      const [x,,z]=build(view,s,0);
      if(nearFacade?.(x,z)&&s>.55)continue;
      for(const l of LIFTS)if(valid(view,s,l,buildings))return {s,l};
    }
    if(buildings)return solve(view,false);
    return {s:SHRINKS.at(-1),l:LIFTS.at(-1)};
  }
  // Move the camera out of any pole/trunk it stands in or beside (horizontal push, at most a few passes).
  function pushOffPoles(cam){
    if(!poles)return cam;
    let [x,y,z]=cam;
    for(let pass=0;pass<3;pass++){
      let moved=false;
      poles.each(x,z,150,o=>{
        if(y>groundY(o.x,o.z)+POLE_TOP)return;
        const need=o.r+POLE_CLEAR,dx=x-o.x,dz=z-o.z,d=Math.hypot(dx,dz);
        if(d>=need)return;
        const nx=d>1e-6?dx/d:1,nz=d>1e-6?dz/d:0;
        x=o.x+nx*need;z=o.z+nz*need;moved=true;
      });
      if(!moved)break;
    }
    // A push can land on rising ground: stay above it.
    const height=Math.max(y,groundY(x,z)+TERRAIN_CLEAR);
    return x===cam[0]&&height===y&&z===cam[2]?cam:[x,height,z];
  }
  return {
    pushOffPoles,
    reset(){primed=false;shrink=1;lift=0;},
    get state(){return {shrink,lift};},
    // view: {camera,target} (scene cm). dt: real seconds since the last frame. snap: seeks and cuts.
    apply(view,{dt=1/60,snap=false}={}){
      const goal=solve(view);
      if(!primed||snap){shrink=goal.s;lift=goal.l;primed=true;}
      else{
        const step=Math.max(0,Math.min(.1,dt));
        let s=goal.s>=shrink?Math.min(goal.s,shrink+RELEASE_SHRINK*step):goal.s;
        let l=goal.l<=lift?Math.max(goal.l,lift-RELEASE_LIFT*step):goal.l;
        // The slowly released state must itself be clear; otherwise take the solved one.
        if(!valid(view,s,l)){s=goal.s;l=goal.l;}
        shrink=s;lift=l;
      }
      let cam=pushOffPoles(build(view,shrink,lift));
      // Parked vehicles and projecting mirrors need clearance at the lens,
      // independent of the dog's obstacle index or the direction of travel.
      const {lift:rise=0,side=0}=clearance?.(cam[0],cam[2])??{};
      if(rise>0){
        const closer=build(view,shrink*(1-Math.min(.35,rise/500)),lift+rise);
        closer[2]+=side;
        if(!nearFacade?.(closer[0],closer[2])&&seesOwner(view,closer)&&!hidden(view,closer))cam=pushOffPoles(closer);
      }
      return {target:view.target,camera:cam};
    }
  };
}
