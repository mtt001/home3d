// The bin stands beside the kitchen's iron rack. The tied bag follows his right hand on
// the walk to the entry. All dimensions and plan coordinates are centimetres.
import { TRASH_BIN as bin } from './fpv_nav.js';

export const TRASH_LID_ANGLE=1.47;
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => { const t=clamp(x); return t*t*(3-2*t); };
const ramp = (t,a,b) => ease((t-a)/(b-a));

export function trashBeat(pose) {
  const t=pose?.t??0, leg=pose?.leg??0;
  const stop=pose?.stops?.[leg], u=Math.max(0,t-(stop?.at??0));
  // On a walk the activity clock is held at the beginning of the next stop.
  const stow=pose?.stow==null?0:clamp(pose.stow/6);
  const lidTime=leg===0?t*(1-ease(stow)):t;
  const open=ramp(lidTime,.65,1.9)*(1-ramp(lidTime,14.7,15.8))*(1-ramp(stow,.65,1));
  return {t,leg,u,stow,open,
    gather:ramp(t,2.1,3.5), tie:ramp(t,3.5,5.9), lift:ramp(t,5.9,8),
    deposit:leg===1?ramp(u,.65,2.4):leg>1?1:0,
    line:leg===2?ramp(u,.35,3.1):0};
}

/** Four tapered sides; a square ring. */
export const sides=(T,w,d,h,taper=.8,open=true)=>
  new T.CylinderGeometry(Math.SQRT1_2,Math.SQRT1_2*taper,h,4,1,open).rotateY(Math.PI/4).scale(w,1,d);
export const ring=(T,w,d)=>new T.TorusGeometry(Math.SQRT1_2,.024,6,4).rotateX(Math.PI/2).rotateY(Math.PI/4).scale(w,w,d);

// The moving lid pivots at its rear edge.
export function trashBin(T, scene, cx, cy) {
  const group=new T.Group(); group.name='kitchen-bin';
  group.position.set(bin.x-cx,0,bin.y-cy); scene.add(group);
  const part=(parent,geo,color,x=0,y=0,z=0,extra={})=>{
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.78,...extra}));
    m.position.set(x,y,z); parent.add(m); return m;
  };
  const two={side:T.DoubleSide,flatShading:true};
  part(group,sides(T,31.5,25,42),0x747e81,0,21,0,two);
  part(group,sides(T,25.2,20,1,1,false),0x525c60,0,.5,0);
  part(group,sides(T,30.4,24,5,.97),0x41494b,0,42,0,two);
  part(group,ring(T,30.6,24.2),0x545f62,0,44,0);
  const liner=part(group,sides(T,29,22.6,23,.84),0x779895,0,32.5,0,two);
  const fold=part(group,ring(T,29.4,23),0xa7c1ba,0,44.4,0);
  const hinge=new T.Group(); group.add(hinge); hinge.position.set(0,44.4,-12);
  part(hinge,new T.BoxGeometry(32,1,25.4),0x899296,0,.3,12.3);
  part(hinge,new T.BoxGeometry(7,.8,2.4),0x657073,0,1,21);
  return pose => {
    const beat=pose?.id==='trash'?trashBeat(pose):null;
    hinge.rotation.x=beat?-TRASH_LID_ANGLE*beat.open:0;
    fold.visible=liner.visible=!beat||beat.t<8||beat.leg===2&&beat.u>=3.1||beat.stow>.65;
  };
}
