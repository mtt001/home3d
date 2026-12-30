// Seated tripod views. Keep the front composition until a room dog has been lost
// for eight seconds. Search incrementally; the running view stays on screen.
// Where no spot meets every rule, step down: a wider or higher front view, then one with his face and as
// many dogs as can be had, and at last leave the seat to the older search.
const HOLD=12, LOST=8, SETTLE=2.5, CHANGE=40;
const TURNS=[0,20,-20,35,-35,50,-50], FAR=[235,260,285,320,350], HIGH=[135,165];
const LOW=TURNS.length*FAR.length*HIGH.length, UP=[195,225], SPOTS=LOW+TURNS.length*FAR.length*UP.length;
const STEP=1e4, DOG=1e3, SEEK=6, YIELD=8;   // a step down; a dog less; s without a view, then s left to the older search
const step=v=>Math.floor(v/STEP);
export function createTurns({place,frame,hidden,inside,trunk,EDGE}){
  const at=()=>({x:0,y:0,z:0});
  const copy=(a,b)=>{a.x=b.x;a.y=b.y;a.z=b.z;};
  const pick=at(), trial=at(), aim=at(), point=at(), was=at(), home=at(), start=at(), target=at(), prior=at(), empty=[];
  const cut={eye:pick,aim};
  let scene, solid, calm=0, lost=0, next=-1, best=Infinity, wide=false, age=0, glide=0, duration=0, retry=0, level=0, seek=0, away=0;
  function clear(e,a){
    const h=scene.head,l=scene.lap;
    if(place(e,a,h)>EDGE||hidden(e,h))return false;
    // Check the head and trunk against furniture independently of dogs.
    const dogs=scene.dogs;scene.dogs=empty;
    let ok=true;
    for(const t of trunk){
      point.x=l.x+l.fx*t[0];point.y=t[1];point.z=l.z+l.fz*t[0];
      if(hidden(e,point))ok=false;
    }
    scene.dogs=dogs;return ok;
  }
  function nearObject(e,a){
    for(const box of solid){
      const {min:m,max:M}=box;
      const d=Math.hypot(Math.max(m.x-e.x,0,e.x-M.x),Math.max(m.y-e.y,0,e.y-M.y),Math.max(m.z-e.z,0,e.z-M.z));
      if(d>=120)continue;
      // Conservative projected bounds for objects near the lens.
      let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
      let fx=a.x-e.x,fy=a.y-e.y,fz=a.z-e.z;
      const len=Math.hypot(fx,fy,fz)||1;
      fx/=len;fy/=len;fz/=len;
      const flat=Math.hypot(fx,fz)||1,rx=-fz/flat,rz=fx/flat;
      const ux=-rz*fy,uy=rz*fx-rx*fz,uz=rx*fy;
      const tan=scene.tan||.74, aspect=scene.aspect||4/3;
      for(let i=0;i<8;i++){
        const x=(i&1?M.x:m.x)-e.x,y=(i&2?M.y:m.y)-e.y,z=(i&4?M.z:m.z)-e.z;
        const depth=x*fx+y*fy+z*fz;
        if(depth<=1)continue;
        const u=(x*rx+z*rz)/(depth*tan*aspect), v=(x*ux+y*uy+z*uz)/(depth*tan);
        loX=Math.min(loX,u);hiX=Math.max(hiX,u);loY=Math.min(loY,v);hiY=Math.max(hiY,v);
      }
      if(Math.max(0,Math.min(1,hiX)-Math.max(-1,loX))*Math.max(0,Math.min(1,hiY)-Math.max(-1,loY))> .2)return true;
    }
    return false;
  }
  function spot(i){
    const l=scene.lap, t=TURNS[i%TURNS.length]*Math.PI/180, f=FAR[(i/TURNS.length|0)%FAR.length];
    trial.x=l.x+(l.fx*Math.cos(t)-l.fz*Math.sin(t))*f;
    trial.z=l.z+(l.fz*Math.cos(t)+l.fx*Math.sin(t))*f;
    const h=i/(TURNS.length*FAR.length)|0;
    trial.y=h<HIGH.length?HIGH[h]:UP[h-HIGH.length];return trial;
  }
  function score(e,wideView){
    const l=scene.lap,dx=e.x-l.x,dz=e.z-l.z,dist=Math.hypot(dx,dz)||1;
    const front=(dx*l.fx+dz*l.fz)/dist;
    if(!inside(e.x,e.z)||front<.5||!clear(e,frame(e,aim)))return Infinity;
    let missing=0;
    for(const d of scene.dogs)if(place(e,aim,d)>EDGE||hidden(e,d))missing++;
    const near=nearObject(e,aim);
    const cost=Math.abs(dist-(wideView?320:250))+Math.abs(dx*l.fz-dz*l.fx)*.2+Math.max(0,e.y-165);
    if(front<.55||near||missing)return 2*STEP+missing*DOG+(near?DOG/2:0)+cost;
    // The far corner in R5 was about 5 m from his face.
    return (e.y>165||dist>(wideView?350:300)?STEP:0)+cost;
  }
  const turns={
    near:false,home,
    get gliding(){return glide>0;},
    remember(a){copy(prior,a);},
    limit(eye,aim,dt){
      let x=prior.x-eye.x,y=prior.y-eye.y,z=prior.z-eye.z;
      let u=aim.x-eye.x,v=aim.y-eye.y,w=aim.z-eye.z;
      const m=Math.hypot(x,y,z)||1,n=Math.hypot(u,v,w)||1;
      x/=m;y/=m;z/=m;u/=n;v/=n;w/=n;
      const angle=Math.acos(Math.max(-1,Math.min(1,x*u+y*v+z*w))), cap=dt*4*Math.PI/180;
      if(angle>cap&&angle<Math.PI-1e-6){
        const a=Math.sin(angle-cap)/Math.sin(angle),b=Math.sin(cap)/Math.sin(angle);
        aim.x=eye.x+n*(a*x+b*u);aim.y=eye.y+n*(a*y+b*v);aim.z=eye.z+n*(a*z+b*w);
      }
    },
    aimAt(e){return frame(e,aim);},
    // Until the seat has its own view, one from his side or back is a poor one.
    aside(e,now){
      const l=now.lap;
      return !turns.near&&!!l&&!now.seat&&(e.x-l.x)*l.fx+(e.z-l.z)*l.fz<.5*Math.hypot(e.x-l.x,e.z-l.z);
    },
    reset(){turns.near=false;calm=lost=age=glide=retry=level=seek=away=0;next=-1;wide=false;},
    step(dt,{scene:now,solid:boxes,shot,since,free}){
      scene=now;solid=boxes;
      const h=scene.head;
      const still=Math.hypot(h.x-was.x,h.y-was.y,h.z-was.z)<=12*dt;
      copy(was,h);calm=still?calm+dt:0;age+=dt;retry-=dt;
      if(glide>0){
        glide=Math.min(duration,glide+dt);
        const t=glide/duration, k=t*t*(3-2*t);
        shot.eye.x=start.x+(target.x-start.x)*k;
        shot.eye.y=start.y+(target.y-start.y)*k;
        shot.eye.z=start.z+(target.z-start.z)*k;
        if(t===1){glide=0;age=0;}
        return 1;
      }
      const a=frame(shot.eye,aim);
      let all=true;
      for(const d of scene.dogs)if(place(shot.eye,a,d)>EDGE)all=false;
      lost=all?0:lost+dt;
      const flat=Math.hypot(shot.eye.x-scene.lap.x,shot.eye.z-scene.lap.z);
      const facing=((shot.eye.x-scene.lap.x)*scene.lap.fx+(shot.eye.z-scene.lap.z)*scene.lap.fz)/(flat||1)>=.55;
      if(!turns.near&&facing&&flat>=215&&flat<=300&&clear(shot.eye,a)&&all){turns.near=true;wide=false;age=level=0;}
      if(turns.near&&!wide&&!level&&lost<LOST){
        next=-1;
        if(age>CHANGE&&calm>=SETTLE&&free&&retry<=0){
          retry=4;
          // A second front angle, eased over the whole move. No cut.
          for(let i=1;i<5;i++){
            const e=spot(i);
            if(score(e,false)<STEP&&Math.hypot(e.x-shot.eye.x,e.y-shot.eye.y,e.z-shot.eye.z)>30){
              copy(start,shot.eye);copy(target,e);
              duration=Math.max(1,1.5*Math.hypot(e.x-start.x,e.y-start.y,e.z-start.z)/10,1.5*20/4);
              glide=dt;break;
            }
          }
        }
        return 1;
      }
      // Nothing found, or he never settles: the older search has the seat for a while.
      if(!turns.near){
        if(away>0){away-=dt;return 0;}
        seek+=dt;
        if(seek>SEEK){seek=0;away=YIELD;next=-1;return 0;}
      }
      if(calm<.5||(turns.near&&since<HOLD)||!free)return 1;
      const wantWide=lost>=LOST;
      const wantFront=(!turns.near||level>0||wide&&all);
      if(!wantWide&&!wantFront)return 1;
      if(next<0){next=0;best=Infinity;}
      if(next<SPOTS){
        // By time, not by frame. The high spots are only for a seat the others cannot serve.
        for(let n=Math.ceil(dt*90);n>0&&next<SPOTS;n--){
          const e=spot(next++), cost=score(e,wantWide);
          if(cost<best){best=cost;copy(pick,e);}
          if(next===LOW&&best<STEP)next=SPOTS;
        }
        return 1;
      }
      if(calm<SETTLE)return 1;
      next=-1;
      const found=best<Infinity?score(pick,wantWide):Infinity;
      if(found===Infinity){
        if(turns.near)return 1;
        seek=0;away=YIELD;return 0;
      }
      // A lesser view is only worth a cut when it is a real step up from the one on screen.
      if(step(found)){
        const now=score(shot.eye,wantWide);
        if(now<Infinity&&step(found)>=step(now)&&found>now-DOG*.9){turns.near=true;level=step(now);seek=0;return 1;}
      }else if(turns.near&&level&&!wantWide&&score(shot.eye,false)<STEP){level=0;return 1;}
      frame(pick,aim);turns.near=true;wide=wantWide;level=step(found);age=lost=seek=0;
      return cut;
    }
  };
  return turns;
}
