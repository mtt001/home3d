import {segmentBlocked,solidAt,solidsAround,cameraClear,smoothZone,firstHit} from './journey_view.js';
import {CORE} from '../building_core.js';
import {hardSolids} from './journey_seam.js';
const CORE_FLOOR1=CORE.floorHeights[0];
// Camera easing uses real frame time, independent of playback speed.
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>t*t*(3-2*t);
// Smoothed zones: the camera glides round the owner at a limited speed (120 cm per 0.1 s, real time).
const GLIDE_SPEED=1200,GLIDE_RATE=7,GLIDE_CUT=650;
function glide(held,goal,target,dt,restage=false){
  const dist=Math.hypot(...goal.map((v,i)=>v-held[i]));
  if(dist<1e-6)return goal;
  if(dist>GLIDE_CUT)return goal;
  const polar=p=>[Math.atan2(p[2]-target[2],p[0]-target[0]),Math.hypot(p[0]-target[0],p[2]-target[2]),p[1]];
  const [a0,r0,h0]=polar(held),[a1,r1,h1]=polar(goal);
  let da=a1-a0;da-=2*Math.PI*Math.round(da/(2*Math.PI));
  const at=f=>{const a=a0+da*f,r=r0+(r1-r0)*f;return [target[0]+Math.cos(a)*r,h0+(h1-h0)*f,target[2]+Math.sin(a)*r];};
  const cap=GLIDE_SPEED*Math.max(dt,1/240);
  let f=Math.min(1,1-Math.exp(-Math.max(dt,1/240)*GLIDE_RATE));
  let p=at(f);
  const moved=Math.hypot(...p.map((v,i)=>v-held[i]));
  if(moved>cap){f*=cap/moved;p=at(f);}
  // Never glide into a wall or behind one: shorten the radius, else cut to the goal.
  if(cameraClear(p,target))return p;
  // The arc is blocked: try the straight line and slightly shorter radii (small steps only), then
  // simply stay put while the old spot still sees the owner, and cut only as a last resort.
  const step=q=>Math.hypot(...q.map((v,i)=>v-held[i]));
  const lin=held.map((v,i)=>v+(goal[i]-v)*f);
  if(cameraClear(lin,target))return lin;
  for(const k of [.97,.94,.9,.85]){
    const q=[target[0]+(p[0]-target[0])*k,p[1],target[2]+(p[2]-target[2])*k];
    if(step(q)<=cap*1.6&&cameraClear(q,target))return q;
  }
  if(cameraClear(held,target))return held;
  // On the 1F seams only a slim post may stand between: keep gliding rather than cut.
  if(restage&&hardClear(p,target))return p;
  return goal;
}
function hardClear(c,t,margin=8){
  const list=hardSolids(t,true);
  for(const o of [t,[t[0],t[1]+80,t[2]]]){
    const mine=list.filter(s=>!solidAt(o,margin+1,[s]));
    if(solidAt(c,0,mine)||firstHit(o,c,margin,mine)<1)return false;
  }
  return true;
}
// Seconds for an ease along a seam path (a swing round the owner or through a door).
export const PATH_EASE=.9;
// Open doorways the camera may pass on the 1F: the lobby's street door and the 1F lift door (plan cm, camera height
// taken from the two ends).
export const SEAM_PORTALS=[[1100,-340],[1150,342]];
function clearPath(points,list){
  for(let i=1;i<points.length;i++)if(segmentBlocked(points[i-1],points[i],4,list)||solidAt(points[i],0,list))return false;
  return true;
}
function measured(points){
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(...points[i].map((v,k)=>v-points[i-1][k])));
  return {points,lengths,length:lengths.at(-1)};
}
export function pathPoint({points,lengths,length},t){
  const d=t*length;let i=1;
  while(i<points.length-1&&lengths[i]<d)i++;
  const a=points[i-1],b=points[i],f=(d-lengths[i-1])/Math.max(1e-6,lengths[i]-lengths[i-1]);
  return a.map((v,k)=>v+(b[k]-v)*Math.max(0,Math.min(1,f)));
}
// The shortest clear way from camera a to camera b: a swing round the look-at point (polar, as glide), or straight
// legs through an open 1F doorway. null when there is none (the caller cuts).
export function seamPath(a,b,target,list){
  const out=[];
  const polar=p=>[Math.atan2(p[2]-target[2],p[0]-target[0]),Math.hypot(p[0]-target[0],p[2]-target[2]),p[1]];
  const [a0,r0,h0]=polar(a),[a1,r1,h1]=polar(b);
  for(const turn of [0,1,-1]){
    let da=a1-a0;da-=2*Math.PI*Math.round(da/(2*Math.PI));da+=turn*2*Math.PI;
    if(Math.abs(da)>1.5*Math.PI)continue;
    const pts=[];
    for(let i=0;i<=16;i++){const f=i/16,an=a0+da*f,r=r0+(r1-r0)*f;pts.push([target[0]+Math.cos(an)*r,h0+(h1-h0)*f,target[2]+Math.sin(an)*r]);}
    if(clearPath(pts,list))out.push(measured(pts));
  }
  for(const [px,pz] of SEAM_PORTALS){
    if(Math.hypot(a[0]-px,a[2]-pz)>900||Math.hypot(b[0]-px,b[2]-pz)>900)continue;
    // Through the doorway at the lower camera height (the doors are 210-230 cm high).
    const door=[px,Math.min(a[1],b[1],CORE_FLOOR1+190),pz];
    const pts=[a,door,b];
    if(clearPath(pts,list))out.push(measured(pts));
  }
  // Under a soffit or lintel: dip through a point below both ends.
  for(const dip of [40,80]){
    const pts=[a,[(a[0]+b[0])/2,Math.min(a[1],b[1])-dip,(a[2]+b[2])/2],b];
    if(clearPath(pts,list))out.push(measured(pts));
  }
  out.sort((p,q)=>p.length-q.length);
  return out[0]??null;
}
// A stage camera that changes its spot by more than this (cm, relative to the look-at point) in one frame is a restage.
export const RESTAGE_CM=120;
// A scrub / chapter jump that moves the look-at point further than this (cm) is a cut: easing there would fly the lens
// across the neighbourhood, through walls and tree crowns, with nobody in the picture.
export const SEEK_CUT_CM=300;
export function createJourneyTransition(){
  let segment=null,region=null,from=null,offset=null,current=null,elapsed=0,fade=1,held=null,path=null,goal0=null;
  const lastGoal=[0,0,0];let haveGoal=false;
  return {
    // restage: on the 1F ground level (lobby door, courtyard, gate) a sudden change of the stage camera inside one
    // segment eases like a stage change instead of cutting (journey_seam.js onGroundFloor).
    // pace: playback speed; on the seams a fast walk (5x, 20x) finishes its eases sooner (at most 4x), so the lens is
    // never left behind a wall while the party hurries on.
    update(view,{segment:next,region:area,dt,seek=false,lobby=false,restage=false,pace=1}){
      let jumped=false;
      if(restage&&haveGoal&&!seek&&current!==null&&next===segment){
        const d=Math.hypot(view.camera[0]-view.target[0]-lastGoal[0],view.camera[1]-view.target[1]-lastGoal[1],view.camera[2]-view.target[2]-lastGoal[2]);
        jumped=d>RESTAGE_CM;
      }
      for(let i=0;i<3;i++)lastGoal[i]=view.camera[i]-view.target[i];haveGoal=true;
      let cut=false;
      if(current===null){
        current={camera:[...view.camera],target:[...view.target]};
        segment=next;region=area;elapsed=.6;held=null;cut=true;
      }else if(seek&&Math.hypot(view.target[0]-current.target[0],view.target[1]-current.target[1],view.target[2]-current.target[2])>SEEK_CUT_CM){
        current={camera:[...view.camera],target:[...view.target]};
        segment=next;from=null;path=null;held=null;elapsed=.6;cut=true;
      }else if(next!==segment||seek||jumped){
        from={camera:[...current.camera],target:[...current.target]};
        elapsed=0;segment=next;
        // Ease relative to the (moving) goal, so a fast ride never leaves the old camera behind.
        offset={camera:from.camera.map((v,i)=>v-view.target[i]),target:from.target.map((v,i)=>v-view.target[i])};
        // A straight ease that would pass through a wall is a cut instead. On the 1F seams (restage) the camera may
        // instead swing round the owner or pass through the open lobby / lift door (seamPath).
        path=null;
        {const list=hardSolids(view.target,restage);if(segmentBlocked(from.camera,view.camera,4,list)||solidAt(from.camera,0,list)){
          path=restage&&!seek&&!solidAt(from.camera,0,list)?seamPath(from.camera,view.camera,view.target,list):null;
          if(path){goal0=[...view.camera];}
          else{elapsed=.6;held=null;cut=true;}
        }}
      }
      // Indoor <-> outdoor: the camera eases across the seam in full view; the dark curtain only covers a cut or a seek.
      if(area!==region){region=area;held=null;if(cut||seek)fade=0;}
      const step=Math.max(0,Math.min(.1,dt||0));
      const span=path?PATH_EASE:.6;
      elapsed=Math.min(span,elapsed+step*(restage?Math.min(4,Math.max(1,pace)):1));fade=Math.min(1,fade+step/.4);
      const t=ease(clamp(elapsed/span));
      if(path&&t<1){
        // Along the clear path, carried along by the goal's own motion since the ease began.
        const p=pathPoint(path,t);
        current={camera:p.map((v,i)=>v+(view.camera[i]-goal0[i])*t),target:view.target.map((v,i)=>v+offset.target[i]*(1-t))};
        if(solidAt(current.camera,0,hardSolids(view.target,true))){current={camera:[...view.camera],target:[...view.target]};path=null;elapsed=.6;}
        held=[...current.camera];
        return {...current,opacity:fade<1?Math.sin(Math.PI*fade):0};
      }
      if(path)path=null;
      current=from&&t<1?{
        camera:view.target.map((v,i)=>v+offset.camera[i]+(view.camera[i]-view.target[i]-offset.camera[i])*t),
        target:view.target.map((v,i)=>v+offset.target[i]*(1-t))}:
        {camera:[...view.camera],target:[...view.target]};
      // The goal itself may move during the ease; never show a camera inside a solid.
      if(from&&t<1&&(solidAt(current.camera,0,hardSolids(view.target,restage))||segmentBlocked(current.camera,view.camera,2,hardSolids(view.target,restage))))
        current={camera:[...view.camera],target:[...view.target]};
      // Abrupt goal changes inside the 4F flat, lobby and stairwell glide instead of jumping.
      if(held&&!seek&&area===region&&!(restage&&from&&t<1)&&smoothZone(view.target,lobby)&&smoothZone(current.target,lobby)){
        current={camera:glide(held,current.camera,current.target,dt||1/60,restage),target:current.target};
      }
      held=[...current.camera];
      return {...current,opacity:fade<1?Math.sin(Math.PI*fade):0};
    }
  };
}

// A lens passing straight over its aim turns the whole picture upside down in one frame (the aim's bearing jumps by 180
// degrees). Near overhead the bearing turns at a limited rate instead; the aim moves by at most twice that small offset.
export const OVERHEAD_CM=80;
export function createOverheadHold({rate=2.5,glide=300}={}){
  let held=null,catching=false,reach=0,height=0;
  return {step(camera,target,dt,reset=false){
    const x=target[0]-camera[0],z=target[2]-camera[2],h=Math.hypot(x,z),yaw=Math.atan2(z,x);
    if(held===null||reset||!(dt>0)){held=yaw;catching=false;reach=h;height=target[1];return target;}
    let d=yaw-held;d-=2*Math.PI*Math.round(d/(2*Math.PI));
    const limit=rate*dt,over=h<OVERHEAD_CM;
    catching=(over||catching)&&Math.abs(d)>limit;
    held=catching?held+Math.sign(d)*limit:yaw;
    // So close under the lens, a small jump of the aim is a big jump of the picture: reach and height glide too.
    const near=(from,to)=>over?from+Math.max(-glide*dt,Math.min(glide*dt,to-from)):to;
    reach=near(reach,h);height=near(height,target[1]);
    if(!catching&&reach===h&&height===target[1])return target;
    return [camera[0]+Math.cos(held)*reach,height,camera[2]+Math.sin(held)*reach];
  },reset(){held=null;catching=false;}};
}

// While he clips the leashes his crown bobs across the frame's edge, and the aim flipped between the raised one and the
// plain one several times. Once raised it stays raised for that clip, and it gets there as a short glide.
export function createClipAim({speed=120}={}){
  let segment=null,raised=null,shown=null;
  return {step(target,{segment:s,active,floor,dt,reset=false}){
    if(!active||reset||s!==segment){segment=active?s:null;raised=null;shown=active?target.slice():null;}
    if(!active)return target;
    if(target[1]-floor>=90)raised=target.slice();
    const want=raised??target,d=want.map((v,i)=>v-shown[i]),len=Math.hypot(...d),step=speed*Math.max(0,dt);
    shown=!(dt>0)||len<=step?want.slice():shown.map((v,i)=>v+d[i]*step/len);
    return shown;
  },reset(){segment=null;raised=null;shown=null;}};
}

// Last word on where the lens looks: whatever the stages upstream decide, the picture turns at most `rate` degrees a
// second and gets there with a limited start (`accel`, degrees/s/s), so a re-aim in one frame becomes a short swing.
// A cut (seek, dark curtain, the lens moved across the room) passes unchanged. Writes into `out`, allocates nothing.
export const AIM_RATE=130,AIM_ACCEL=900,AIM_CUT_CM=100;
export function createAimTurn({rate=AIM_RATE,accel=AIM_ACCEL,cut=AIM_CUT_CM}={}){
  let yaw=0,pitch=0,speed=0,x=0,y=0,z=0,have=false;
  return {
    step(out,camera,target,dt,{reset=false,pace=1}={}){
      const k=Math.min(4,Math.max(1,pace)),dx=target[0]-camera[0],dy=target[1]-camera[1],dz=target[2]-camera[2];
      const flat=Math.hypot(dx,dz),reach=Math.hypot(flat,dy),wantYaw=Math.atan2(dz,dx),wantPitch=Math.atan2(dy,flat);
      const jumped=have&&Math.hypot(camera[0]-x,camera[1]-y,camera[2]-z)>cut*k;
      x=camera[0];y=camera[1];z=camera[2];
      let turn=0,side=0,up=0;
      if(have&&!reset&&!jumped&&dt>0){
        side=wantYaw-yaw;side-=2*Math.PI*Math.round(side/(2*Math.PI));up=wantPitch-pitch;
        turn=Math.hypot(side*Math.cos((wantPitch+pitch)/2),up);
      }
      const step=Math.min(.1,dt||0);
      speed=Math.min(turn/(step||1),speed+accel*k*Math.PI/180*step,rate*k*Math.PI/180);
      if(turn>1e-6&&speed*step<turn-1e-6){const f=speed*step/turn;yaw+=side*f;pitch+=up*f;}
      else{yaw=wantYaw;pitch=wantPitch;if(!turn)speed=0;}
      have=true;
      out[0]=camera[0]+Math.cos(yaw)*Math.cos(pitch)*reach;out[1]=camera[1]+Math.sin(pitch)*reach;
      out[2]=camera[2]+Math.sin(yaw)*Math.cos(pitch)*reach;
      return out;
    },
    reset(){have=false;speed=0;}
  };
}
