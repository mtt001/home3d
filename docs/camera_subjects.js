// The last word on the automatic indoor view (plan P1-01): his head and hands and the heads of the dogs
// in the room with him stay in the picture, not behind furniture and not too small to read. The view it
// is given is left alone while that is so. Otherwise it first turns towards them, then goes round, and
// only then changes distance. The change is eased, and a view the viewer has taken is left as it stands.
// Scene centimetres, y up. Nothing is allocated per frame.
import {boxEntry} from './fpv_workout_view.js';

export const HEAD=24, DOG=16;          // cm: how tall each head reads
export const SMALLEST=.05;             // of the picture's height
const TURN=35*Math.PI/180, REACH=.35, PAN=.8;   // at most per second: round, distance (log), turn to them
const HOLD=3, BETTER=40, PER_FRAME=4;  // s between changes; what a change must gain; spots tried a frame
export const YAWS=[0,15,-15,30,-30,50,-50,75,-75].map(d=>d*Math.PI/180);
export const SCALES=[1,.85,1.2,.7,1.45,.55], MIXES=[0,.5,1];
export const CANDIDATES=YAWS.length*SCALES.length*MIXES.length;

/**
 * `clear(x,z,dx,dz)`: the part of that way no wall cuts off. `inside(x,z)`: a spot in a room.
 * `boxes()`: furniture standing in the home.
 */
export function createSubjectKeeper({clear,inside,boxes}){
  const cur={yaw:0,scale:1,mix:0}, goal={yaw:0,scale:1,mix:0};
  const eye={x:0,y:0,z:0}, aim={x:0,y:0,z:0}, mid={x:0,y:0,z:0};
  const best={yaw:0,scale:1,mix:0,cost:Infinity}, trial={yaw:0,scale:1,mix:0};
  let next=0, since=HOLD, check=0, lacking=0, now=null, solid=null, base=null, baseAim=null;

  // Is point `p` (a head `h` cm tall) out of the picture (3), behind furniture (2), too small (1) or fine (0)?
  function look(p,h){
    let fx=aim.x-eye.x,fy=aim.y-eye.y,fz=aim.z-eye.z;
    const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
    const r=Math.hypot(fx,fz)||1, rx=-fz/r, rz=fx/r, ux=-rz*fy, uy=rz*fx-rx*fz, uz=rx*fy;
    const x=p.x-eye.x,y=p.y-eye.y,z=p.z-eye.z, ahead=x*fx+y*fy+z*fz;
    if(ahead<30||Math.abs(x*rx+z*rz)>.88*ahead*now.tan*now.aspect||Math.abs(x*ux+y*uy+z*uz)>.84*ahead*now.tan)return 3;
    const far=Math.hypot(x,y,z);
    for(let i=0;i<solid.length;i++){
      const box=solid[i];
      // The piece that holds the point (his chair, the table over a dog) does not count.
      if(p.x>box.min.x&&p.x<box.max.x&&p.y>box.min.y&&p.y<box.max.y&&p.z>box.min.z&&p.z<box.max.z)continue;
      if(boxEntry(box,eye,x/far,y/far,z/far)<far-8)return 2;
    }
    return h&&h<SMALLEST*1.04*2*far*now.tan?1:0;
  }
  const HIS=[0,150,200,300], HERS=[0,110,130,160], HAND=[0,15,30,30];
  // Place the view `p` makes of the base one, and say how much it lacks; Infinity: no place for a lens.
  function rate(p){
    aim.x=baseAim.x+(mid.x-baseAim.x)*p.mix;aim.y=baseAim.y+(mid.y-baseAim.y)*p.mix;aim.z=baseAim.z+(mid.z-baseAim.z)*p.mix;
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw),dx=base.x-baseAim.x,dz=base.z-baseAim.z;
    eye.x=baseAim.x+(dx*c+dz*s)*p.scale;eye.z=baseAim.z+(dz*c-dx*s)*p.scale;eye.y=baseAim.y+(base.y-baseAim.y)*p.scale;
    const head=now.head, moved=p.yaw!==0||p.scale!==1;
    if(moved){
      if(eye.y>260||eye.y<60||!inside(eye.x,eye.z)||clear(head.x,head.z,eye.x-head.x,eye.z-head.z)<1)return Infinity;
      for(let i=0;i<solid.length;i++){
        const b=solid[i];
        if(eye.x>b.min.x-14&&eye.x<b.max.x+14&&eye.y>b.min.y-14&&eye.y<b.max.y+14&&eye.z>b.min.z-14&&eye.z<b.max.z+14)return Infinity;
      }
    }
    let cost=HIS[look(head,HEAD)];
    for(let i=0;i<now.dogs.length;i++)cost+=HERS[look(now.dogs[i],DOG)];
    for(let i=0;i<now.hands.length;i++)cost+=HAND[look(now.hands[i],0)];
    return cost;
  }
  // Turning costs least, going round more, a change of distance most.
  const change=p=>p.mix*12+Math.abs(p.yaw)*30+Math.abs(Math.log(p.scale))*90;
  function middle(){
    const head=now.head;let x0=head.x,x1=head.x,z0=head.z,z1=head.z,low=head.y;
    for(let i=0;i<now.dogs.length;i++){
      const d=now.dogs[i];
      x0=Math.min(x0,d.x);x1=Math.max(x1,d.x);z0=Math.min(z0,d.z);z1=Math.max(z1,d.z);low=Math.min(low,d.y);
    }
    mid.x=(x0+x1)/2;mid.z=(z0+z1)/2;mid.y=(head.y+low)/2;
  }
  const same=(a,b)=>a.yaw===b.yaw&&a.scale===b.scale&&a.mix===b.mix;
  const ease=(a,b,most,dt)=>a+Math.max(-most*dt,Math.min(most*dt,(b-a)*(1-Math.exp(-4*dt))));
  function still(){goal.yaw=0;goal.scale=1;goal.mix=0;next=0;lacking=0;best.cost=Infinity;}
  return {
    /** The change in force: {yaw, scale, mix}. */
    cur,goal,
    reset(){still();cur.yaw=0;cur.scale=1;cur.mix=0;since=HOLD;},
    /**
     * `from`, `to`: the wanted eye and aim, changed in place. `scene`: {head, hands, dogs, tan, aspect}.
     * `allowed`: the view is free for this. `held`: the viewer has taken it, so nothing changes.
     */
    tick(dt,from,to,scene,{allowed=true,held=false}={}){
      since+=dt;
      if(!allowed&&!held)still();
      else if(!held){
        now=scene;solid=boxes();base=from;baseAim=to;middle();
        check-=dt;
        if(check<=0){check=.25;const c=rate(goal);lacking=c>0?lacking+.25:0;}
        for(let n=0;n<PER_FRAME&&lacking>0&&next<CANDIDATES;n++,next++){
          trial.mix=MIXES[next%MIXES.length];
          trial.scale=SCALES[(next/MIXES.length|0)%SCALES.length];
          trial.yaw=YAWS[next/(MIXES.length*SCALES.length)|0];
          const cost=rate(trial)+change(trial);
          if(cost<best.cost){best.cost=cost;best.yaw=trial.yaw;best.scale=trial.scale;best.mix=trial.mix;}
        }
        if(next>=CANDIDATES){
          if(lacking>=.5&&since>=HOLD&&!same(best,goal)){
            // Rate the winner and what is in force as things stand now.
            const a=rate(best)+change(best), b=rate(goal)+change(goal);
            if(a<b-BETTER){goal.yaw=best.yaw;goal.scale=best.scale;goal.mix=best.mix;since=0;}
          }
          next=0;best.cost=Infinity;
        }
      }
      if(!held){
        cur.yaw=ease(cur.yaw,goal.yaw,TURN,dt);
        cur.scale=Math.exp(ease(Math.log(cur.scale),Math.log(goal.scale),REACH,dt));
        cur.mix=ease(cur.mix,goal.mix,PAN,dt);
      }
      if(Math.abs(cur.yaw)<1e-4&&Math.abs(cur.scale-1)<1e-4&&cur.mix<1e-4)return false;
      now=scene;base=from;baseAim=to;middle();
      // Where the change puts the lens now; a way that has since closed is not taken.
      const c=Math.cos(cur.yaw),s=Math.sin(cur.yaw),dx=from.x-to.x,dz=from.z-to.z;
      const ex=to.x+(dx*c+dz*s)*cur.scale, ez=to.z+(dz*c-dx*s)*cur.scale, ey=to.y+(from.y-to.y)*cur.scale, head=scene.head;
      if(!held&&(cur.yaw||cur.scale!==1)&&clear(head.x,head.z,ex-head.x,ez-head.z)<1){still();return false;}
      from.x=ex;from.y=ey;from.z=ez;
      to.x+=(mid.x-to.x)*cur.mix;to.y+=(mid.y-to.y)*cur.mix;to.z+=(mid.z-to.z)*cur.mix;
      return true;
    }
  };
}
