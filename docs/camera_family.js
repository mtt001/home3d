// While he stands or sits and the viewer leaves the camera alone, the picture should hold his face and
// the heads of the dogs in the room with him (owner 12/23). The view it is given is kept while that is
// true; otherwise it looks for a side or three-quarter front spot, one candidate per frame.
// Scene centimetres, y up. Nothing is allocated per frame.
import {boxEntry} from './fpv_workout_view.js';

export const HOLD=8;            // s at least between two changes of view
const STILL=1.2, BAD=1;         // s he must have stopped; s the view must have been lacking
const GOOD=110, GAIN=55;        // a clear side view is worth taking over a blocked portrait
const CUT=70*Math.PI/180;       // a bigger swing than this is a cut
const BACK=60, FAR=420;         // cm/s the held lens draws back for a dog leaving the picture, at most this far out
// Sides and rear quarters come last: when he faces a wall, the dogs can still be held.
const AZ=[40,-40,60,-60,20,-20,75,-75,105,-105,140,-140].map(d=>d*Math.PI/180), OUT=[160,220,300,400], UP=[145,195];
export const CANDIDATES=AZ.length*OUT.length*UP.length;
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

/**
 * `clear(x,z,dx,dz)`: the part of the way from (x,z) that no wall cuts off. `inside(x,z)`: a spot in a room.
 * `boxes()`: furniture boxes standing in the home.
 */
export function createFamilyView({clear,inside,boxes,ownerBlocks=()=>false}){
  const shot={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  const eye={x:0,y:0,z:0}, aim={x:0,y:0,z:0}, best={x:0,y:0,z:0,cost:Infinity};
  const bestAim={x:0,y:0,z:0};
  let on=false, still=0, since=HOLD, bad=0, check=0, next=0, cramped=false, solid=null;
  let scene=null;   // this frame's {head, fx, fz, dogs, tan, aspect}

  // Is `p` out of the picture (2), behind furniture (1) or plain to see (0)?
  function look(e,a,p){
    let fx=a.x-e.x,fy=a.y-e.y,fz=a.z-e.z;
    const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
    const r=Math.hypot(fx,fz)||1, rx=-fz/r, rz=fx/r, ux=-rz*fy, uy=rz*fx-rx*fz, uz=rx*fy;
    const x=p.x-e.x,y=p.y-e.y,z=p.z-e.z, ahead=x*fx+y*fy+z*fz;
    if(ahead<30||Math.abs(x*rx+z*rz)>.86*ahead*scene.tan*scene.aspect||Math.abs(x*ux+y*uy+z*uz)>.86*ahead*scene.tan)return 2;
    const far=Math.hypot(x,y,z);
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      // The piece that holds the point (his chair, the table over a dog) does not count.
      if(p.x>box.min.x&&p.x<box.max.x&&p.y>box.min.y&&p.y<box.max.y&&p.z>box.min.z&&p.z<box.max.z)continue;
      if(boxEntry(box,e,x/far,y/far,z/far)<far-6)return 1;
    }
    return 0;
  }
  const point={x:0,y:0,z:0};
  /** How much a view lacks. 0: face and every dog, from a comfortable distance. */
  function rate(e,a){
    const head=scene.head, x=e.x-head.x, z=e.z-head.z, flat=Math.hypot(x,z)||1, far=Math.hypot(flat,e.y-head.y);
    const front=(scene.fx*x+scene.fz*z)/flat;
    let cost=front<0?100-45*front:(1-front)*45;
    const face=look(e,a,head);
    cost+=face===2?300:face===1?200:0;
    for(const dog of scene.dogs){
      point.x=dog.x;point.y=dog.y;point.z=dog.z;
      const seen=look(e,a,point);
      cost+=seen===2?200:seen===1||ownerBlocks(e,point,scene.head)?200:0;
    }
    cost+=Math.max(0,far-270)*.4+Math.max(0,150-far)*3+Math.max(0,e.y-170)*.3;
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      if(e.y<box.max.y+20&&Math.hypot(Math.max(box.min.x-e.x,0,e.x-box.max.x),Math.max(box.min.y-e.y,0,e.y-box.max.y),
        Math.max(box.min.z-e.z,0,e.z-box.max.z))<30){cost+=400;break;}
    }
    return cost;
  }
  // The middle of him and the dogs.
  function middle(out){
    const head=scene.head;
    let x0=head.x,x1=head.x,z0=head.z,z1=head.z,low=head.y;
    for(const dog of scene.dogs){
      x0=Math.min(x0,dog.x);x1=Math.max(x1,dog.x);z0=Math.min(z0,dog.z);z1=Math.max(z1,dog.z);low=Math.min(low,dog.y);
    }
    // Lean the aim to him: he is the taller and the one looked at.
    out.x=(x0+x1)/2*.85+head.x*.15;out.z=(z0+z1)/2*.85+head.z*.15;
    out.y=scene.dogs.length?(head.y+low)/2+6:head.y-25;
    return out;
  }
  function tryOne(i){
    const out=OUT[(i/UP.length|0)%OUT.length], up=UP[i%UP.length];
    const angle=Math.atan2(scene.fx,scene.fz)+AZ[i/(UP.length*OUT.length)|0];
    const head=scene.head, dx=Math.sin(angle)*out, dz=Math.cos(angle)*out;
    eye.x=head.x+dx;eye.y=up;eye.z=head.z+dz;
    // Never out through a wall: the whole way from him to the lens is open.
    if(!inside(eye.x,eye.z)||clear(head.x,head.z,dx,dz)<1)return;
    middle(aim);
    if(clear(aim.x,aim.z,eye.x-aim.x,eye.z-aim.z)<1)return;
    const cost=rate(eye,aim);
    if(cost<best.cost){best.cost=cost;best.x=eye.x;best.y=eye.y;best.z=eye.z;bestAim.x=aim.x;bestAim.y=aim.y;bestAim.z=aim.z;}
  }
  function release(){if(on){on=false;since=0;}bad=next=0;cramped=false;best.cost=Infinity;}
  // Is one of the dogs outside the held picture?
  function spills(){
    for(const dog of scene.dogs){
      point.x=dog.x;point.y=dog.y;point.z=dog.z;
      if(look(shot.eye,shot.aim,point)!==0||ownerBlocks(shot.eye,point,scene.head))return true;
    }
    return false;
  }
  function drawBack(dt){
    const dx=shot.eye.x-shot.aim.x,dz=shot.eye.z-shot.aim.z,flat=Math.hypot(dx,dz);
    if(!(flat>1&&flat<FAR))return;
    const k=1+BACK*dt/flat, x=shot.aim.x+dx*k, z=shot.aim.z+dz*k, head=scene.head;
    // Never out through a wall to get everyone in.
    if(inside(x,z)&&clear(head.x,head.z,x-head.x,z-head.z)>=1){shot.eye.x=x;shot.eye.z=z;}
  }
  function take(){
    shot.eye.x=best.x;shot.eye.y=best.y;shot.eye.z=best.z;
    shot.aim.x=bestAim.x;shot.aim.y=bestAim.y;shot.aim.z=bestAim.z;
    on=true;since=bad=0;
  }
  return {
    shot,
    get on(){return on;},
    reset(){release();still=0;since=HOLD;},
    /** The viewer takes the view in mid-glide: it is held where the lens stands, not where it was going. */
    keep(lens,lensAim){
      if(!on)return;
      shot.eye.x=lens.x;shot.eye.y=lens.y;shot.eye.z=lens.z;
      shot.aim.x=lensAim.x;shot.aim.y=lensAim.y;shot.aim.z=lensAim.z;
    },
    /**
     * `now`: {head, fx, fz, dogs, tan, aspect, lens, lensAim, base, baseAim}; `lens` is where the camera is,
     * `base` the view to use without this. `allowed`: the camera is free for it. `held`: the viewer has
     * taken it, so nothing changes. Returns {cut} through `this.cut`, the shot through `this.shot`.
     */
    cut:false,
    tick(dt,now,{allowed,moving,held=false}){
      this.cut=false;
      since+=dt;
      if(!allowed||moving){still=0;release();return false;}
      still+=dt;
      if(held)return on;
      if(still<STILL)return on;
      scene=now;solid=boxes();
      // The aim drifts after the dogs; the lens stays where it is.
      if(on){
        middle(aim);
        const k=1-Math.exp(-1.2*dt);
        shot.aim.x+=(aim.x-shot.aim.x)*k;shot.aim.y+=(aim.y-shot.aim.y)*k;shot.aim.z+=(aim.z-shot.aim.z)*k;
        if(cramped)drawBack(dt);
      }
      check-=dt;
      if(check<=0){
        check=.25;
        const current=on?rate(shot.eye,shot.aim):rate(now.base,now.baseAim);
        bad=current>GOOD?bad+.25:0;
        this.current=current;
        if(!on||!spills())cramped=false;
      }
      if(next<CANDIDATES){tryOne(next++);return on;}
      // A sweep is done: use it if the view has lacked something for a while.
      const due=bad>=BAD&&since>=HOLD;
      // The dogs have moved on while the spots were tried: rate the winner as things stand now.
      if(due&&best.cost<Infinity){middle(bestAim);best.cost=rate(best,bestAim);}
      if(due&&best.cost<this.current-GAIN&&best.cost<(now.atMost??Infinity)){
        const from=now.lens, to=Math.atan2(best.x-bestAim.x,best.z-bestAim.z);
        this.cut=Math.hypot(best.x-from.x,best.y-from.y,best.z-from.z)>170||
          Math.abs(wrap(to-Math.atan2(from.x-now.lensAim.x,from.z-now.lensAim.z)))>CUT;
        take();
      }else if(on&&due&&rate(now.base,now.baseAim)<Math.min(GOOD,this.current-GAIN)){
        release();
      }else if(on&&due)cramped=spills(); // draw back only after trying the side views
      next=0;best.cost=Infinity;
      return on;
    },
    current:0
  };
}
