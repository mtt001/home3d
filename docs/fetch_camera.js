import {createFetchRoute} from './fetch_route.js';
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
  let active=false,turnSpeed=0,seen=0,setup=null,retry=0,refresh=0,extraFov=0,baseFov=null,returning=false,returnWait=0,returnInit=false;
  const fallback={eye:point(),aim:point()},route=createFetchRoute(),waypoint=point();
  // Directions for escaping a lens already within the clearance margin.
  const escape=[];
  for(let y=-1;y<=1;y++)for(let i=0;i<8;i++)
    escape.push({x:Math.sin(i*Math.PI/4),y:y*.7,z:Math.cos(i*Math.PI/4)});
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
  const view={eye:point(),aim:point()},owner={x:0,z:0,yaw:0,cx:0,cy:0};
  let swingSide=0;
  // The straight line between front and rear views goes through his body.
  function aroundOwner(x,z){
    const ex=eye.x-x,ez=eye.z-z,gx=goal.x-x,gz=goal.z-z,dx=gx-ex,dz=gz-ez;
    const t=clamp(-(ex*dx+ez*dz)/(dx*dx+dz*dz||1),0,1);
    if(Math.hypot(ex+dx*t,ez+dz*t)>=125){swingSide=0;return false;}
    const r=Math.max(160,Math.hypot(ex,ez)),from=Math.atan2(ex||.001,ez);
    let turn=wrapAngle(Math.atan2(gx,gz)-from);
    if(!swingSide)swingSide=Math.sign(turn)||1;
    if(turn*swingSide<0&&Math.abs(turn)>Math.PI/2)turn+=swingSide*2*Math.PI;
    const a=from+clamp(turn,-.35,.35);
    goal.x=x+Math.sin(a)*r;goal.z=z+Math.cos(a)*r;
    return true;
  }
  function wrapAngle(a){return Math.atan2(Math.sin(a),Math.cos(a));}
  function moveLens(dt,space,view,tan){
      // Critically damped velocity target, with bounded acceleration and speed.
      // A wall may separate the starting lens from him. Follow a route
      // through the doorway, then return to the composed dolly target.
      const clearance=space?.fetchClear&&!space.fetchClear(eye.x,eye.y,eye.z)?
        (space.fetchClearance?.(eye.x,eye.y,eye.z)??Infinity):Infinity;
      if(clearance<15){
        let best=clearance,chosen=null;
        for(const d of escape){
          const c=space.fetchClearance(eye.x+d.x*4,eye.y+d.y*4,eye.z+d.z*4);
          if(c>best+.001){best=c;chosen=d;}
        }
        if(chosen){
          goal.x=eye.x+chosen.x*20;goal.y=eye.y+chosen.y*20;goal.z=eye.z+chosen.z*20;
          // Discard momentum only when it points back into the obstruction.
          if(dot(vel,chosen)<0)vel.x=vel.y=vel.z=0;
        }
      }else if(space&&route.steer(space,eye,goal,waypoint,dt))copy(goal,waypoint);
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
        if(!space.fetchClear(x,y,z)&&!(clearance<15&&space.fetchClearance?.(x,y,z)>clearance)){
          fraction=(i-1)/steps;break;
        }
      }
      eye.x+=vel.x*sk*dt*fraction;eye.y+=vel.y*sk*dt*fraction;eye.z+=vel.z*sk*dt*fraction;
      if(fraction<1){vel.x*=fraction;vel.y*=fraction;vel.z*=fraction;}
      // Widen gradually when the wall prevents the requested dolly.
      if(tan!==null){
      const actual=Math.max(1,Math.hypot(eye.x-aim.x,eye.y-aim.y,eye.z-aim.z));
      const base=2*Math.atan(tan),need=2*Math.atan(tan*Math.max(1,distance/actual));
      const wanted=clamp((need-base)/RAD,0,12);
      extraFov+=clamp(wanted-extraFov,-12*dt,12*dt);
      }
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
    reset(lens){
      active=returning=false;swingSide=turnSpeed=0;seen=0;setup=null;retry=refresh=extraFov=0;
      route.reset();
      if(baseFov!==null&&lens){lens.fov=baseFov;baseFov=null;lens.updateProjectionMatrix();}
    },
    // After the take the household lens inherits the current FOV and returns
    // it at the same rate as the widening during the take.
    release(lens,dt){
      if(baseFov===null)return;
      if(active&&!returning){
        returning=true;returnInit=false;returnWait=0;active=false;turnSpeed=seen=0;
        setup=null;retry=refresh=0;route.reset();
      }
      extraFov=Math.max(0,extraFov-12*clamp(dt,0,.1));
      const fov=baseFov+extraFov;
      if(lens.fov!==fov){lens.fov=fov;lens.updateProjectionMatrix();}
      if(extraFov===0)baseFov=null;
    },
    // The household view takes over only after the dolly has safely reached
    // it. A destination in furniture is held until it becomes clear.
    returnView(op,e,a,previous,shown,dt=1/60){
      if(!returning||!op)return false;
      if(!returnInit){
        copy(eye,previous);sub(dir,shown,eye);norm(dir);
        vel.x=vel.y=vel.z=turnSpeed=0;returnInit=true;
      }
      returnWait-=dt;
      if(returnWait<=0){returnWait=.5;op.fetchSpace();}
      if(!op.fetchClear(e.x,e.y,e.z)){
        copy(e,eye);add(a,eye,dir,100);return true;
      }
      copy(goal,e);copy(aim,a);
      // Swing around him on the way back. A straight chord between two
      // clear lenses can still pass through his collar.
      let gx=goal.x-aim.x,gz=goal.z-aim.z,gr=Math.hypot(gx,gz);
      const ex=eye.x-aim.x,ez=eye.z-aim.z;
      let adjusted=gr<145;
      if(adjusted){
        if(gr<1){gx=ex||1;gz=ez;gr=Math.hypot(gx,gz);}
        gx*=160/gr;gz*=160/gr;gr=160;
        goal.x=aim.x+gx;goal.z=aim.z+gz;
      }
      if(aroundOwner(aim.x,aim.z))adjusted=true;
      distance=Math.max(1,Math.hypot(e.x-a.x,e.y-a.y,e.z-a.z));
      moveLens(clamp(dt,0,.1),op,view,null);
      const arrived=!adjusted&&Math.hypot(eye.x-goal.x,eye.y-goal.y,eye.z-goal.z)<2&&dot(dir,rot)>.999;
      copy(e,view.eye);copy(a,view.aim);
      if(arrived){returning=false;route.reset();}
      return true;
    },
    film(dt,frame,operator,pos,yaw,cx,cy,lens,shown,outEye,outAim){
      baseFov??=lens.fov;
      const ok=camera.update(dt,frame,operator,pos,yaw,cx,cy,lens.position,shown,outEye,outAim,
        Math.tan(baseFov*Math.PI/360)/lens.zoom,lens.aspect);
      const fov=baseFov+extraFov;
      if(ok&&lens.fov!==fov){lens.fov=fov;lens.updateProjectionMatrix();}
      return ok;
    },
    update(dt,frame,operator,pos,yaw,cx,cy,eye,shown,outputEye,outputAim,tan,aspect){
      if(!frame.dogs?.length)return false;
      retry-=Math.max(0,dt);
      refresh-=Math.max(0,dt);
      if(refresh<=0){operator.fetchSpace();refresh=.5;}
      if(!setup||(setup===fallback&&retry<=0)){
        operator.fetchSpace();
        setup=operator.fetchShot({x:pos.x,z:pos.z,yaw,dogs:frame.dogs,eye,cx,cy,tan,aspect})||
          fallbackShot(operator,pos,yaw,cx,cy,eye);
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
        returning=false;
        copy(eye,view.eye);sub(dir,view.aim,eye);norm(dir);
        vel.x=vel.y=vel.z=0;turnSpeed=0;seen=0;active=true;
        // A first-person eye is inside his collar. Cut once to the composed
        // take instead of dollying out through his body.
        const outside=space?.fetchClearance&&space.fetchClearance(eye.x,eye.y,eye.z)===-Infinity;
        if(setup&&(outside||Math.hypot(eye.x-owner.x,eye.y-172,eye.z-owner.z)<90)&&
          (!space||space.fetchClear(setup.eye.x,setup.eye.y,setup.eye.z))){
          copy(eye,setup.eye);sub(dir,setup.aim,eye);norm(dir);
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
      tx=Math.max(.1,tan*aspect*.80);ty=Math.max(.1,tan*.80);
      distance=170;
      fit(ox,172,oz,10,12);
      fit(ox+Math.sin(owner.yaw)*25,120,oz-Math.cos(owner.yaw)*25,10,12);
      for(let i=0;i<Math.min(2,dogs.length);i++){
        const d=dogs[i],x=d.x-owner.cx,z=d.y-owner.cy,y=(d.elevation||0)+20;
        fit(x,y,z,34,24);fit(x+speed[i].x*.45,y,z+speed[i].z*.45,34,24);
      }
      // Reserve the bottom 14% for the menu. The head retains 6% above it.
      aim.x-=up.x*distance*ty*.08/.80;
      aim.y-=up.y*distance*ty*.08/.80;
      aim.z-=up.z*distance*ty*.08/.80;
      add(goal,aim,back,distance);
      aroundOwner(ox,oz);
      moveLens(dt,space,view,tan);
    }
  };
  return camera;
}
