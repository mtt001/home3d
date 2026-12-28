// A fetch is one take. Scene coordinates are centimetres, with Y up.
const RAD=Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const point=()=>({x:0,y:0,z:0});
const copy=(a,b)=>{a.x=b.x;a.y=b.y;a.z=b.z;};
const norm=(a)=>{const d=Math.hypot(a.x,a.y,a.z)||1;a.x/=d;a.y/=d;a.z/=d;};
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b,c)=>{a.x=b.y*c.z-b.z*c.y;a.y=b.z*c.x-b.x*c.z;a.z=b.x*c.y-b.y*c.x;};
const sub=(a,b,c)=>{a.x=b.x-c.x;a.y=b.y-c.y;a.z=b.z-c.z;};
const add=(a,b,c,k)=>{a.x=b.x+c.x*k;a.y=b.y+c.y*k;a.z=b.z+c.z*k;};
export function createFetchCamera(){
  const eye=point(),dir=point(),vel=point(),back=point(),right=point(),up=point();
  const goal=point(),aim=point(),p=point(),q=point(),rot=point(),axis=point();
  const prior=[point(),point()],speed=[point(),point()],worldUp={x:0,y:1,z:0};
  let ox=0,oz=0,l=0,r=0,lo=0,hi=0,distance=0,tx=0,ty=0;
  function bounds(x,y,z,rx,ry){
    p.x=x-ox;p.y=y;p.z=z-oz;
    const a=dot(p,right),b=dot(p,up);
    l=Math.min(l,a-rx);r=Math.max(r,a+rx);lo=Math.min(lo,b-ry);hi=Math.max(hi,b+ry);
  }
  function fit(x,y,z,rx,ry){
    p.x=x-aim.x;p.y=y-aim.y;p.z=z-aim.z;
    const depth=dot(p,back);
    distance=Math.max(distance,depth+(Math.abs(dot(p,right))+rx)/tx,depth+(Math.abs(dot(p,up))+ry)/ty);
  }
  let active=false,turnSpeed=0,seen=0,setup=null;
  const view={eye:point(),aim:point()},owner={x:0,z:0,yaw:0,cx:0,cy:0};
  const camera={
    reset(){active=false;turnSpeed=0;seen=0;setup=null;},
    update(dt,frame,operator,pos,yaw,cx,cy,eye,shown,outputEye,outputAim,tan,aspect){
      setup??=operator.fetchShot({x:pos.x,z:pos.z,yaw,dogs:frame.dogs,eye,cx,cy,tan,aspect});
      if(!setup)return false;
      owner.x=pos.x;owner.z=pos.z;owner.yaw=yaw;owner.cx=cx;owner.cy=cy;
      copy(view.eye,eye);copy(view.aim,shown);
      camera.tick(dt,view,setup,owner,frame.liveDogs,tan,aspect);
      copy(outputEye,view.eye);copy(outputAim,view.aim);
      return true;
    },
    // setup is chosen once on the approach. eye/aim enter and leave in place.
    tick(dt,view,setup,owner,dogs,tan,aspect){
      if(!active){
        copy(eye,view.eye);sub(dir,view.aim,eye);norm(dir);
        vel.x=vel.y=vel.z=0;turnSpeed=0;seen=0;active=true;
      }
      if(!setup||!dogs?.length||!(dt>0))return;
      dt=Math.min(dt,.1);
      sub(back,setup.eye,setup.aim);norm(back);
      cross(right,worldUp,back);norm(right);cross(up,back,right);norm(up);
      // Frame the head, the ball hand and each dog's nose and paws. Predict the
      // dog's position a short way ahead so the 120 cm/s dolly can keep up.
      l=lo=Infinity;r=hi=-Infinity;
      ox=owner.x;oz=owner.z;
      bounds(ox,172,oz,10,12);bounds(ox+Math.sin(owner.yaw)*25,120,oz-Math.cos(owner.yaw)*25,10,12);
      for(let i=0;i<Math.min(2,dogs.length);i++){
        const d=dogs[i],z=d.y-owner.cy,x=d.x-owner.cx,y=(d.elevation||0)+20;
        if(seen>0){speed[i].x=clamp((x-prior[i].x)/dt,-250,250);speed[i].z=clamp((z-prior[i].z)/dt,-250,250);}
        prior[i].x=x;prior[i].z=z;
        bounds(x,y,z,34,24);
        bounds(x+speed[i].x*.45,y,z+speed[i].z*.45,34,24);
      }
      seen++;
      const midX=(l+r)/2,midY=(lo+hi)/2;
      aim.x=ox+right.x*midX+up.x*midY;
      aim.y=right.y*midX+up.y*midY;
      aim.z=oz+right.z*midX+up.z*midY;
      // Solve the perspective inequalities for distance along the fixed side.
      tx=Math.max(.1,tan*aspect*.83);ty=Math.max(.1,tan*.83);
      distance=170;
      fit(ox,172,oz,10,12);
      fit(ox+Math.sin(owner.yaw)*25,120,oz-Math.cos(owner.yaw)*25,10,12);
      for(let i=0;i<Math.min(2,dogs.length);i++){
        const d=dogs[i],x=d.x-owner.cx,z=d.y-owner.cy,y=(d.elevation||0)+20;
        fit(x,y,z,34,24);fit(x+speed[i].x*.45,y,z+speed[i].z*.45,34,24);
      }
      add(goal,aim,back,distance);
      // Critically damped velocity target, with bounded acceleration and speed.
      sub(q,goal,eye);
      const gap=Math.hypot(q.x,q.y,q.z),k=gap?Math.min(120,gap*3)/gap:0;
      q.x=q.x*k-vel.x;q.y=q.y*k-vel.y;q.z=q.z*k-vel.z;
      const change=Math.hypot(q.x,q.y,q.z),ak=change?Math.min(1,240*dt/change):0;
      vel.x+=q.x*ak;vel.y+=q.y*ak;vel.z+=q.z*ak;
      const speedLen=Math.hypot(vel.x,vel.y,vel.z),sk=speedLen>120?120/speedLen:1;
      eye.x+=vel.x*sk*dt;eye.y+=vel.y*sk*dt;eye.z+=vel.z*sk*dt;
      sub(rot,aim,eye);norm(rot);
      cross(axis,dir,rot);
      const angle=Math.atan2(Math.hypot(axis.x,axis.y,axis.z),clamp(dot(dir,rot),-1,1));
      const want=Math.min(45*RAD,angle*4);
      turnSpeed+=clamp(want-turnSpeed,-90*RAD*dt,90*RAD*dt);
      const move=Math.min(angle,turnSpeed*dt);
      if(angle>1e-9){
        const a=Math.sin(angle-move)/Math.sin(angle),b=Math.sin(move)/Math.sin(angle);
        dir.x=dir.x*a+rot.x*b;dir.y=dir.y*a+rot.y*b;dir.z=dir.z*a+rot.z*b;norm(dir);
      }
      copy(view.eye,eye);add(view.aim,eye,dir,Math.max(1,distance));
    }
  };
  return camera;
}
