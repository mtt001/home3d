// The lower jaw rotates about the hinge in the sculpt's author coordinates.
// Blend at the cheek so the upper muzzle and nose remain attached to the skull.
export function jawWeight(x,y,sara){
  const ease=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
  return ease(8,12,x)*(1-ease(-6,sara?-3.2:-3.5,y));
}
export function jawPoint(x,y,weight,cos,sin){
  const dx=x-8,dy=y+1.3;
  return [x+weight*(dx*cos-dy*sin-dx),y+weight*(dx*sin+dy*cos-dy)];
}
// The ball occludes the inside of the mouth. Keep the forward surface of
// the sculpt behind the ball's visible surface as the jaw closes around it.
export function ballFaceX(y,z){
  const r2=BALL_RADIUS**2-(y+1.5)**2-z*z;
  return r2>0?13.7+Math.sqrt(r2)-.12:Infinity;
}
// Keep strands along the lower lip behind the ball's side surface.
export function ballSideZ(x,y,z,grip){
  const r2=BALL_RADIUS**2-(x-13.7)**2-(y+1.5)**2;
  if(r2<=0||y>=-1)return z;
  const t=Math.min(1,r2/3)*grip*Math.min(1,(-1-y)*2);
  const limit=Math.max(0,Math.sqrt(r2)-.12);
  return z+Math.sign(z)*Math.min(0,limit-Math.abs(z))*t;
}
export const BALL_RADIUS=3.7;
export const JAW_ANGLE=-32*Math.PI/180;
export const JAW_COS=Math.cos(JAW_ANGLE),JAW_SIN=Math.sin(JAW_ANGLE);
