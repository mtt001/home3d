// The bin lives on the kitchen floor. The tied bag follows his right hand on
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

// Persistent kitchen fixture. The moving lid pivots at its rear edge.
export function trashBin(T, scene, cx, cy) {
  const group=new T.Group(); group.name='kitchen-bin';
  group.position.set(bin.x-cx,0,bin.y-cy); scene.add(group);
  const part=(parent,geo,color,x=0,y=0,z=0,extra={})=>{
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.78,...extra}));
    m.position.set(x,y,z); parent.add(m); return m;
  };
  part(group,new T.CylinderGeometry(13,10.5,42,24,1,true),0x747e81,0,21,0,{side:T.DoubleSide});
  part(group,new T.CylinderGeometry(10.5,10.5,1,24),0x525c60,0,.5,0);
  part(group,new T.CylinderGeometry(12.4,11.8,5,24,1,true),0x41494b,0,42,0,{side:T.DoubleSide});
  const rim=part(group,new T.TorusGeometry(12.5,.7,8,24),0x545f62,0,44,0);
  rim.rotation.x=Math.PI/2;
  const liner=part(group,new T.CylinderGeometry(11.7,8,23,24,1,true),0x779895,0,32.5,0,{side:T.DoubleSide});
  const fold=part(group,new T.TorusGeometry(11.65,.42,6,24),0xa7c1ba,0,44,0);
  fold.rotation.x=Math.PI/2;
  const hinge=new T.Group(); group.add(hinge); hinge.position.set(0,44,-12);
  part(hinge,new T.CylinderGeometry(13,13,.9,24),0x899296,0,0,12);
  part(hinge,new T.BoxGeometry(3,1.2,1.8),0x657073,0,.6,21);
  part(hinge,new T.BoxGeometry(7,.8,2.4),0x657073,0,1,21);
  return pose => {
    const beat=pose?.id==='trash'?trashBeat(pose):null;
    hinge.rotation.x=beat?-TRASH_LID_ANGLE*beat.open:0;
    fold.visible=liner.visible=!beat||beat.t<8||beat.leg===2&&beat.u>=3.1||beat.stow>.65;
  };
}
