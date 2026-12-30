// The third-person lens while he moves about indoors (owner 12/23): it glides instead of jumping when a
// wall or furniture shortens the boom, and it goes between the follow camera and a directed shot in one
// step. The viewer's own turning, sliding and zooming, and intended cuts, pass through unchanged.
const TURN=1.4, PITCH=.9;          // rad/s the lens may swing around and over him
const IN=360, OUT=240;             // cm/s the boom may shorten and lengthen
const PAN=1.9, LIFT=18;            // rad/s the held lens may turn after him, and cm higher: keep his head in
const LINGER=.55;                  // s the shot stays after it has gone: he is still getting up
const SNAP=690;                     // cm/s at most towards him when a wall comes between: no frame jumps
const NEAR=50*Math.PI/180, REACH=170;   // a bigger change than this is a cut, not a glide
const ease=(rate,dt)=>1-Math.exp(-rate*dt);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const step=(gap,rate,limit,dt)=>Math.max(-limit*dt,Math.min(limit*dt,gap*ease(rate,dt)));

// Set the initial petting view with room above his head as he starts down.
// The shot is composed once, before the bend, and then held.
export function petHeadroom(shot,owner,dog){
  if(!shot)return shot;
  const {eye:e,aim:a}=shot;
  const dx=dog.x-owner.x,dz=dog.y-owner.y,d=Math.hypot(dx,dz)||1;
  const ax=a.x-e.x,az=a.z-e.z,flat=Math.hypot(ax,az)||1;
  const ahead=((owner.x+10*dx/d-e.x)*ax+(owner.y+10*dz/d-e.z)*az)/flat;
  if(ahead<=0)return shot;
  const top=Math.atan2(174-e.y,ahead);
  const pitch=Math.atan2(a.y-e.y,flat);
  const limit=Math.atan(.85*Math.tan(73*Math.PI/360));
  const dogAhead=((dog.x-e.x)*ax+(dog.y-e.z)*az)/flat;
  if(dogAhead<=0)return shot;
  const ceiling=Math.atan2(35-e.y,dogAhead)+Math.atan(.70*Math.tan(73*Math.PI/360));
  const floor=top-limit;
  if(floor>ceiling)return shot;   // both cannot fit: as it was
  const adjusted=Math.max(floor,Math.min(ceiling,pitch));
  if(adjusted!==pitch)a.y=e.y+flat*Math.tan(adjusted);
  return shot;
}

// A lens that has come close while he walks to it fills the picture with his chest and loses his head,
// and a new spot can be taken before he has walked into it (owner 12/30). The last step of every
// automatic view: turn the aim just enough to keep the top of his head in. The lens does not move.
const TOP=.84, SIDE=.9;            // how far out the crown may stand (1: the edge)
const RAISE=.69, PANNING=.69, BACK=.35;  // rad/s the aim may tilt up, turn aside (with the camera under it, 40°/s), and go back
const LATE=.9, CHASE=1.4;                // rad/s once his head is past the edge: that goes first
export function createHeadKeeper(){
  let tilt=0,pan=0,last=null,rose=0,eased=null;
  const toward=(now,want,fast,step)=>now+Math.max(-fast*step,Math.min(fast*step,want-now));
  return {
    reset(){tilt=pan=0;last=eased=null;},
    /**
     * `aim` is changed in place. `crown`: the top of his head; `tan`: tan of half the vertical view;
     * `cut`: a new spot, so there is nothing to turn smoothly from.
     */
    keep(dt,eye,aim,crown,tan,aspect,cut=false){
      const x=aim.x-eye.x,y=aim.y-eye.y,z=aim.z-eye.z,flat=Math.hypot(x,z);
      const step=Math.max(0,dt),heading=Math.atan2(z,x);
      // How far the camera under this one turned by itself: what is added to it comes out of the same speed.
      const turned=last===null?0:Math.abs(Math.atan2(Math.sin(heading-last),Math.cos(heading-last)));
      // What is left of the turning speed once the camera under this one has had its own.
      const pitch=Math.atan2(y,flat), free=Math.max(0,PANNING*step-(last===null?0:Math.hypot(turned,pitch-rose)));
      last=heading;rose=pitch;
      let up=0,aside=0,lost=true;
      if(flat>1){
        const cx=crown.x-eye.x,cz=crown.z-eye.z;
        const off=Math.atan2(x*cz-z*cx,x*cx+z*cz),wide=Math.atan(SIDE*tan*aspect);
        // Behind the lens there is no small turn that shows him.
        // Nor when he is right under it, where every side is beside him.
        if(Math.abs(off)<Math.PI/2&&Math.hypot(cx,cz)>25){
          lost=false;
          // The camera under this one has swung past him: the pan held from before never takes him out itself.
          // Giving it back as fast as that swing holds the picture still.
          if(pan>0&&pan>off+wide)pan=toward(pan,Math.max(0,off+wide),1,turned+PANNING*step);
          else if(pan<0&&pan<off-wide)pan=toward(pan,Math.min(0,off-wide),1,turned+PANNING*step);
          aside=Math.sign(off)*Math.max(0,Math.abs(off)-wide);
          const ahead=Math.hypot(cx,cz)*Math.cos(off-aside);
          if(ahead>10)up=Math.max(0,Math.atan2(crown.y-eye.y,ahead)-Math.atan(TOP*tan)-Math.atan2(y,flat));
        }
      }
      eased=cut||eased===null||up===0||up>eased?up:eased+(up-eased)*ease(2.5,step);
      const before=tilt, gone=up-tilt>Math.atan(tan)-Math.atan(TOP*tan)||
        Math.abs(aside-pan)>Math.atan(tan*aspect)-Math.atan(SIDE*tan*aspect);
      const rise=toward(tilt,eased,eased>tilt?gone?LATE:RAISE:BACK,step);
      tilt=cut?up:gone?rise:toward(tilt,rise,1,free);
      const rest=gone?Math.max(0,CHASE*step-turned):Math.max(0,free-Math.abs(tilt-before));
      const out=Math.abs(aside)>Math.abs(pan);
      pan=cut?aside:out?toward(pan,aside,1,rest):toward(pan,aside,1,Math.min(rest,(lost?PANNING:BACK)*step));
      if(flat>1&&(tilt||pan)){
        const c=Math.cos(pan),n=Math.sin(pan);
        aim.x=eye.x+x*c-z*n;aim.z=eye.z+x*n+z*c;
        aim.y=eye.y+flat*Math.tan(Math.min(1.3,Math.atan2(y,flat)+tilt));
      }
      return tilt;
    }
  };
}

export function createGlide(){
  let has=false, locked=false, linger=0;
  const at={x:0,y:0,z:0}, aim={x:0,y:0,z:0}, last={x:0,y:0,z:0};
  const boom={yaw:0,pitch:0,len:0}, want={yaw:0,pitch:0,len:0};
  const measure=(eye,target,out)=>{
    const x=eye.x-target.x,y=eye.y-target.y,z=eye.z-target.z;
    out.len=Math.hypot(x,y,z)||1;out.yaw=Math.atan2(x,z);out.pitch=Math.asin(y/out.len);return out;
  };
  const copy=(to,from)=>{to.x=from.x;to.y=from.y;to.z=from.z;};
  function take(eye,target){copy(at,eye);copy(aim,target);has=true;linger=0;}
  return {
    reset(){has=locked=false;linger=0;},
    /**
     * `eye`, `target`: the wanted view, changed in place to the view to use. `weight`: how much of a directed
     * shot is in it (0..1). `cut`: take it as it is. `clip(target,dx,dz)`: the part of the boom the walls allow.
     */
    tick(dt,eye,target,{weight=0,cut=false,clip,level}={}){
      const moved=has?Math.hypot(target.x-last.x,target.z-last.z):0;
      copy(last,target);
      if(!has||cut||moved>150){take(eye,target);locked=weight>=.99;return;}
      if(weight>=.99&&locked){take(eye,target);return;}
      if(!(dt>0)){copy(eye,at);copy(target,aim);return;}
      const before=measure(at,aim,boom).len;
      const blending=weight>0&&weight<.99;
      if(blending){linger=LINGER;locked=false;}
      else if(weight>=.99)locked=false;
      const held=blending||linger>0&&weight===0&&(linger-=dt)>0;
      if(held){
        // The lens stays where it is and only turns after him.
        measure(at,target,want);
        const k=ease(4,dt), up=target.y+LIFT-aim.y, turn=Math.hypot(target.x-aim.x,up,target.z-aim.z)*k/want.len;
        const part=turn>PAN*dt?k*PAN*dt/turn:k;
        aim.x+=(target.x-aim.x)*part;aim.y+=up*part;aim.z+=(target.z-aim.z)*part;
      }else{
        measure(eye,target,want);
        const far=Math.abs(wrap(want.yaw-boom.yaw))>NEAR||Math.hypot(eye.x-at.x,eye.y-at.y,eye.z-at.z)>REACH;
        // A directed shot, or the end of one, a long way off: one clean cut.
        if(far&&(weight>=.99||linger<0)){take(eye,target);locked=weight>=.99;return;}
        linger=0;
        boom.yaw+=step(wrap(want.yaw-boom.yaw),5,TURN,dt);
        boom.pitch+=step(want.pitch-boom.pitch,5,PITCH,dt);
        boom.len+=step(want.len-boom.len,5,want.len<boom.len?IN:OUT,dt);
        const k=ease(10,dt);
        aim.x+=(target.x-aim.x)*k;aim.y+=(target.y-aim.y)*k;aim.z+=(target.z-aim.z)*k;
        const flat=boom.len*Math.cos(boom.pitch), dx=flat*Math.sin(boom.yaw), dz=flat*Math.cos(boom.yaw);
        const full=boom.len*(clip?clip(aim,dx,dz):1), shown=Math.max(full,Math.min(boom.len,before-SNAP*dt));
        const room=shown/boom.len;
        const rise=boom.len*Math.sin(boom.pitch);
        // `level`: a wall that shortens the boom mid-turn brings the lens down too, never over his head.
        at.x=aim.x+dx*room;at.y=aim.y+(level?Math.min(rise,flat*room*level):rise);at.z=aim.z+dz*room;
        if(weight>=.99&&Math.hypot(eye.x-at.x,eye.y-at.y,eye.z-at.z)<4)locked=true;
      }
      copy(eye,at);copy(target,aim);
    }
  };
}

export function createViewHandoff(){
 let yaw=0,pitch=0,ly=0,lp=0,held=false,known=false;
 const turn=(e,a)=>Math.atan2(a.x-e.x,a.z-e.z), rise=(e,a)=>Math.atan2(a.y-e.y,Math.hypot(a.x-e.x,a.z-e.z));
 return {
  reset(){yaw=pitch=ly=lp=0;held=known=false;},
  apply(dt,eye,base,draw,manual){
   if(manual&&!held&&known){yaw=ly;pitch=lp;}
   held=manual;
   if(!manual){const k=Math.exp(-2.5*Math.max(0,dt));yaw*=k;pitch*=k;}
   if(manual||Math.abs(yaw)+Math.abs(pitch)>1e-6){
    const length=Math.hypot(draw.x-eye.x,draw.y-eye.y,draw.z-eye.z),a=turn(eye,draw)+yaw,b=rise(eye,draw)+pitch;
    draw.x=eye.x+length*Math.cos(b)*Math.sin(a);
    draw.y=eye.y+length*Math.sin(b);
    draw.z=eye.z+length*Math.cos(b)*Math.cos(a);
   }
   const d=turn(eye,draw)-turn(eye,base);
   ly=Math.atan2(Math.sin(d),Math.cos(d));
   lp=rise(eye,draw)-rise(eye,base);known=true;
  }
 };
}
