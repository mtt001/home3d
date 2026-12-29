import {COUPLET} from './wall_couplet.js';

// Test the ray beyond the ball against the paper on the wall. Coordinates
// here are in scene space, while the couplet is stored in plan coordinates.
export function ballOnCouplet(eye,ball,cx,cy){
  const t=(COUPLET.x-cx-eye.x)/(ball.x-eye.x);
  if(!(t>1))return false;
  const y=eye.y+t*(ball.y-eye.y),z=eye.z+t*(ball.z-eye.z);
  return Math.abs(y-COUPLET.mid)<=COUPLET.h/2&&Math.abs(z-(COUPLET.y-cy))<=COUPLET.w/2;
}

// Approximate the centre of the palm-held ball during the chest gesture.
export function squeezeBall(x,z,yaw,out){
  out.x=x+14*Math.cos(yaw)+25*Math.sin(yaw);
  out.y=125;
  out.z=z+14*Math.sin(yaw)-25*Math.cos(yaw);
  return out;
}
