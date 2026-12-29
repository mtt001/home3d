// A fetch is one take. Scene coordinates are centimetres, with Y up.
const RAD=Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const GLIDE_REACH=260,FACING=Math.cos(75*Math.PI/180);
// Which way his face points while he teases the dogs: his head turns to the one he looks at, up to 60 degrees.
export function faceYaw(x,z,yaw,to){
  if(!to)return yaw;
  const a=Math.atan2(to.x-x,z-to.z)-yaw;
  return yaw+Math.max(-Math.PI/3,Math.min(Math.PI/3,Math.atan2(Math.sin(a),Math.cos(a))));
}
// 1: the lens looks him straight in the face; 0: a profile; -1: the back of his head.
const showsFace=(eye,x,z,face)=>((eye.x-x)*Math.sin(face)-(eye.z-z)*Math.cos(face))/(Math.hypot(eye.x-x,eye.z-z)||1);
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
  let placed=null,active=false,turnSpeed=0,seen=0,setup=null,retry=0,refresh=0,extraFov=0,baseFov=null,taken=false,faced=false;
  const fallback={eye:point(),aim:point()};
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  function fallbackShot(op,pos,yaw,cx,cy,eye){
    const a=Math.atan2(eye.x-pos.x,eye.z-pos.z),front=Math.atan2(Math.sin(yaw),-Math.cos(yaw));
    const rad=clamp(Math.hypot(eye.x-pos.x,eye.z-pos.z),170,300);
    let best=Infinity;
    // Prefer a clear view of him. In a closed room, still ease around him
    // while the existing sightline fade reveals what is behind the panel.
    for(let pass=0;pass<2&&!Number.isFinite(best);pass++)
    for(const turn of [55,-55,85,-85,30,-30,110,-110,0,140,-140]){
      const b=front+turn*RAD,x=pos.x+Math.sin(b)*rad,z=pos.z+Math.cos(b)*rad;
      if(!op.fetchClear(x,eye.y,z)||(pass===0&&!op.fetchVisible(x,eye.y,z,pos.x,pos.z)))continue;
      const cost=Math.abs(wrap(b-a))+Math.abs(turn)*RAD*.2;
      if(cost<best){best=cost;fallback.eye.x=x;fallback.eye.y=eye.y;fallback.eye.z=z;}
    }
    if(!Number.isFinite(best))copy(fallback.eye,eye);
    fallback.aim.x=pos.x;fallback.aim.y=90;fallback.aim.z=pos.z;
    return fallback;
  }
  // The view as the viewer's hand found it, carried along only as far as he moves.
  const pinned={eye:point(),aim:point()},pin=point(),out={eye:point(),aim:point()};let held=false,handAt=null;
  const view={eye:point(),aim:point()},owner={x:0,z:0,yaw:0,cx:0,cy:0};
  function moveLens(dt,space,view,tan){
      // Critically damped velocity target, with bounded acceleration and speed.
      sub(q,goal,eye);
      const travel=Math.hypot(q.x,q.y,q.z),k=travel?Math.min(120,travel*3)/travel:0;
      q.x=q.x*k-vel.x;q.y=q.y*k-vel.y;q.z=q.z*k-vel.z;
      const change=Math.hypot(q.x,q.y,q.z),ak=change?Math.min(1,240*dt/change):0;
      vel.x+=q.x*ak;vel.y+=q.y*ak;vel.z+=q.z*ak;
      const speedLen=Math.hypot(vel.x,vel.y,vel.z),sk=speedLen>120?120/speedLen:1;
      // Sweep even on a slow frame. A 15 cm margin at each point also
      // protects the lens from thin partitions between samples.
      let fraction=1;
      const stride=speedLen*sk*dt,steps=Math.max(1,Math.ceil(stride/5));
      if(space)for(let i=1;i<=steps;i++){
        const t=sk*dt*i/steps;
        const x=eye.x+vel.x*t,y=eye.y+vel.y*t,z=eye.z+vel.z*t;
        if(!space.fetchClear(x,y,z)){
          fraction=(i-1)/steps;break;
        }
      }
      eye.x+=vel.x*sk*dt*fraction;eye.y+=vel.y*sk*dt*fraction;eye.z+=vel.z*sk*dt*fraction;
      if(fraction<1){vel.x*=fraction;vel.y*=fraction;vel.z*=fraction;}
      // Widen gradually when the wall prevents the requested dolly.
      const actual=Math.max(1,Math.hypot(eye.x-aim.x,eye.y-aim.y,eye.z-aim.z));
      const base=2*Math.atan(tan),need=2*Math.atan(tan*Math.max(1,distance/actual));
      const wanted=clamp((need-base)/RAD,0,12);
      extraFov+=clamp(wanted-extraFov,-12*dt,12*dt);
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
  const camera={
    get extraFov(){return extraFov;},
    /** The lens has just been cut to a new view: true once. */
    get cut(){const was=taken;taken=false;return was;},
    reset(lens){
      active=held=false;turnSpeed=0;seen=0;setup=placed=null;retry=refresh=extraFov=0;
      if(baseFov!==null&&lens){lens.fov=baseFov;baseFov=null;lens.updateProjectionMatrix();}
    },
    /** The viewer's hand turns round the take: drawn in before a wall or a tall
        piece, and turned no further than he can be seen from. */
    hold(op,shot,state,turned,him,dt=1/60){
      if(!held){held=true;handAt=null;copy(pinned.eye,shot.eye);copy(pinned.aim,shot.aim);pin.x=him.x;pin.z=him.z;}
      const mx=him.x-pin.x,mz=him.z-pin.z;pin.x=him.x;pin.z=him.z;
      for(const at of [pinned.eye,pinned.aim]){at.x+=mx;at.z+=mz;}
      shot=pinned;
      const dx=shot.eye.x-shot.aim.x,dz=shot.eye.z-shot.aim.z,base=Math.atan2(dx,dz);
      // How far out the lens may stand in one direction. Taking the nearby
      // directions into account lets it draw in ahead of a corner, not at it.
      const room=(a,y,far)=>{
        let best=far;
        for(let n=-6;n<=6;n++){
          const spare=Math.abs(n)*.12*260;
          if(spare>=best)continue;
          const sx=Math.sin(a+n*.12),cz=Math.cos(a+n*.12);
          for(let d=40;d+spare<best;d+=8)if(!op.fetchClear(shot.aim.x+sx*d,y,shot.aim.z+cz*d)){best=Math.min(best,d-8+spare);break;}
        }
        return best;
      };
      let to=shot,found=false;
      for(let k=20;k>=0&&!found;k--){
        const t=k/20;to=turned(shot,{yaw:state.yaw*t,pitch:state.pitch*t,scale:state.scale});
        const hx=to.eye.x-shot.aim.x,hz=to.eye.z-shot.aim.z,far=Math.hypot(hx,hz)||1,free=room(Math.atan2(hx,hz),to.eye.y,far);
        to.eye.x=shot.aim.x+hx*free/far;to.eye.z=shot.aim.z+hz*free/far;
        found=free>=Math.min(110,far)&&Math.hypot(to.eye.x-him.x,to.eye.z-him.z)>=80&&
          op.fetchClear(to.eye.x,to.eye.y,to.eye.z)&&op.fetchVisible(to.eye.x,to.eye.y,to.eye.z,him.x,him.z);
      }
      if(!found)to=shot;
      // Go round him to it at a pace the eye can follow, as long as that way is open.
      const at=(o)=>{const x=o.x-shot.aim.x,z=o.z-shot.aim.z;return [Math.atan2(x,z),Math.hypot(x,z)];};
      const [a1,r1]=at(to.eye);
      if(handAt===null)handAt={a:base,r:Math.hypot(dx,dz),y:shot.eye.y};
      const turnBy=wrap(a1-handAt.a),step=Math.min(1,7*dt/Math.max(1e-6,Math.abs(turnBy)));
      const a=handAt.a+turnBy*step,r=handAt.r+clamp(r1-handAt.r,-420*dt,420*dt),y=handAt.y+clamp(to.eye.y-handAt.y,-420*dt,420*dt);
      const ex=shot.aim.x+Math.sin(a)*r,ez=shot.aim.z+Math.cos(a)*r;
      if(op.fetchClear(ex,y,ez)&&op.fetchVisible(ex,y,ez,him.x,him.z)&&Math.hypot(ex-him.x,ez-him.z)>=75){handAt.a=a;handAt.r=r;handAt.y=y;}
      else{handAt.a=a1;handAt.r=r1;handAt.y=to.eye.y;}
      out.eye.x=shot.aim.x+Math.sin(handAt.a)*handAt.r;out.eye.y=handAt.y;out.eye.z=shot.aim.z+Math.cos(handAt.a)*handAt.r;
      // Close to him, look higher: his head stays in the picture.
      copy(out.aim,shot.aim);
      out.aim.y+=Math.max(0,132-out.aim.y)*clamp((190-handAt.r)/80,0,1);
      return out;
    },
    /** How much of a two-finger slide (0..1) the room allows, in the open and in sight of him. */
    slide(op,eye,sx,sy,sz,him){
      const steps=Math.max(1,Math.ceil(Math.hypot(sx,sy,sz)/8));
      for(let i=1;i<=steps;i++){
        const x=eye.x+sx*i/steps,y=eye.y+sy*i/steps,z=eye.z+sz*i/steps;
        if(y<35||y>235||!op.fetchClear(x,y,z)||!op.fetchVisible(x,y,z,him.x,him.z)||Math.hypot(x-him.x,z-him.z)<70)return (i-1)/steps;
      }
      return 1;
    },
    /** Start again from the lens as it stands now, for the same composed view. */
    resume(){active=held=false;placed=null;},
    // The take is over: true on the first frame only. A widened lens narrows
    // again at the rate it widened, unless the caller cuts and resets it.
    release(lens,dt){
      if(baseFov===null)return false;
      const over=active;
      held=false;
      if(over){active=false;turnSpeed=seen=0;setup=placed=null;retry=refresh=0;}
      extraFov=Math.max(0,extraFov-12*clamp(dt,0,.1));
      const fov=baseFov+extraFov;
      if(lens.fov!==fov){lens.fov=fov;lens.updateProjectionMatrix();}
      if(extraFov===0)baseFov=null;
      return over;
    },
    // May the lens glide into the take, or from it to the household view? Only
    // a short way through open air, clear of him; anything else is one cut.
    openWay(op,from,to,him,gap=5){
      const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,far=Math.hypot(dx,dy,dz);
      if(far>GLIDE_REACH)return false;
      const n=Math.max(1,Math.ceil(far/8));
      for(let i=0;i<=n;i++){
        const x=from.x+dx*i/n,y=from.y+dy*i/n,z=from.z+dz*i/n;
        if(!op.fetchClear(x,y,z,gap)||Math.hypot(x-him.x,z-him.z)<90)return false;
      }
      return true;
    },
    film(dt,frame,operator,pos,yaw,cx,cy,lens,shown,outEye,outAim,phase,look){
      baseFov??=lens.fov;
      const ok=camera.update(dt,frame,operator,pos,yaw,cx,cy,lens.position,shown,outEye,outAim,
        Math.tan(baseFov*Math.PI/360)/lens.zoom,lens.aspect,phase,look);
      const fov=baseFov+extraFov;
      if(ok&&lens.fov!==fov){lens.fov=fov;lens.updateProjectionMatrix();}
      return ok;
    },
    update(dt,frame,operator,pos,yaw,cx,cy,eye,shown,outputEye,outputAim,tan,aspect,phase,look){
      if(!frame.dogs?.length)return false;
      retry-=Math.max(0,dt);
      refresh-=Math.max(0,dt);
      if(refresh<=0){operator.fetchSpace();refresh=.5;}
      // The view was chosen while he walked up. He has turned to the dogs since: if his face is now
      // turned away, choose once more, before the first squeeze, and cut only to clearly more of it.
      const dog=frame.dogs.find(d=>d.id===frame.lead)??frame.dogs[0],face=faceYaw(pos.x,pos.z,yaw,look??{x:dog.x-cx,z:dog.y-cy});
      if(phase!=='tease')faced=false;
      else if(!faced){
        faced=true;
        const seen=showsFace(eye,pos.x,pos.z,face);
        if(setup&&seen<FACING){
          const next=operator.fetchShot({x:pos.x,z:pos.z,yaw,face,dogs:frame.dogs,eye:null,cx,cy,tan,aspect});
          if(next&&showsFace(next.eye,pos.x,pos.z,face)>seen+.4)setup=next;
        }
      }
      if(!setup||(setup===fallback&&retry<=0)){
        operator.fetchSpace();
        setup=operator.fetchShot({x:pos.x,z:pos.z,yaw,face,dogs:frame.dogs,eye,cx,cy,tan,aspect})||
          (setup===fallback?fallback:null)||fallbackShot(operator,pos,yaw,cx,cy,eye);
        retry=.5;
      }
      owner.x=pos.x;owner.z=pos.z;owner.yaw=yaw;owner.cx=cx;owner.cy=cy;
      copy(view.eye,eye);copy(view.aim,shown);
      camera.tick(dt,view,setup,owner,frame.liveDogs??frame.dogs,tan,aspect,operator);
      copy(outputEye,view.eye);copy(outputAim,view.aim);
      return true;
    },
    // setup is chosen once on the approach. eye/aim enter and leave in place.
    tick(dt,view,setup,owner,dogs,tan,aspect,space){
      if(!active){
        copy(eye,view.eye);sub(dir,view.aim,eye);norm(dir);
        vel.x=vel.y=vel.z=0;turnSpeed=0;seen=0;active=true;
      }
      // One decision for each composed view: dolly there, or cut once. A long
      // way round furniture would show his back until the ball is thrown.
      let fresh=false;
      if(setup&&placed!==setup){
        placed=setup;
        if(space&&space.fetchClear(setup.eye.x,setup.eye.y,setup.eye.z)&&!camera.openWay(space,eye,setup.eye,owner,15)){
          copy(eye,setup.eye);sub(dir,setup.aim,eye);norm(dir);vel.x=vel.y=vel.z=turnSpeed=0;taken=fresh=true;
        }
      }
      if(!setup||!dogs?.length||!(dt>0))return;
      dt=Math.min(dt,.1);
      sub(back,setup.eye,setup.aim);norm(back);
      cross(right,worldUp,back);norm(right);cross(up,back,right);norm(up);
      // Frame the head, the ball hand and each dog's nose and paws. Predict the
      // dog's position a short way ahead so the 120 cm/s dolly can keep up.
      l=lo=Infinity;r=hi=-Infinity;
      ox=owner.x;oz=owner.z;
      bounds(ox,180,oz,10,12);bounds(ox+Math.sin(owner.yaw)*25,120,oz-Math.cos(owner.yaw)*25,10,12);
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
      tx=Math.max(.1,tan*aspect*.80);ty=Math.max(.1,tan*.80);
      distance=170;
      fit(ox,180,oz,10,12);
      fit(ox+Math.sin(owner.yaw)*25,120,oz-Math.cos(owner.yaw)*25,10,12);
      for(let i=0;i<Math.min(2,dogs.length);i++){
        const d=dogs[i],x=d.x-owner.cx,z=d.y-owner.cy,y=(d.elevation||0)+20;
        fit(x,y,z,34,24);fit(x+speed[i].x*.45,y,z+speed[i].z*.45,34,24);
      }
      // Reserve the bottom 14% for the menu and leave air above the hair.
      aim.x+=up.x*distance*ty*.05/.80;
      aim.y+=up.y*distance*ty*.05/.80;
      aim.z+=up.z*distance*ty*.05/.80;
      add(goal,aim,back,distance);
      // A cut lands where the dolly would settle, with everyone in the picture.
      if(fresh&&space.fetchClear(goal.x,goal.y,goal.z)){copy(eye,goal);sub(dir,aim,eye);norm(dir);}
      moveLens(dt,space,view,tan);
    }
  };
  return camera;
}
