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
