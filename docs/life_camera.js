import {ballOnCouplet,squeezeBall} from './squeeze_frame.js';
// The camera of automatic life mode (owner 12/26: professional, no jumping or shaking, a clear view of him).
// One composed shot per activity, held. While he walks it follows on damped springs. A change of
// place is one eased move, or one cut when a wall is in the way; cuts are MIN_SHOT apart.
// Scene centimetres, y up. Nothing is allocated per frame; a new composition is the only exception.
import {boxEntry} from './fpv_workout_view.js';
export {createFetchCamera} from './fetch_camera.js';

export const MIN_SHOT=6;                 // s a shot is held, unless he is out of it
const TURN=45*Math.PI/180;               // rad/s the lens may go round him
const GO=100, PAN=40*Math.PI/180;        // cm/s the lens may move, rad/s its view may turn, short of a cut
const NEAR=150;                          // cm: walking, a limit holding the lens this near him gives way
const DEAD=8;                            // cm he may sway before the camera cares
const AHEAD=45, FAR=240, HIGH=165, CHEST=110;
const DEG=180/Math.PI;
// Lens directions tried, in degrees off the way he faces; three-quarter front first.
const SIDES=[45,-45,60,-60,30,-30,75,-75,0,100,-100,130,-130,180];
const WORK_SIDES=[65,-65,80,-80,90,-90],WORK_HEIGHTS=[145,170,190];
const WALK=[55,-55,90,-90,140,-140];     // walking: leading him if there is room, else from his shoulder
const UNDER=-.76;                        // the menu covers the foot of the picture: nothing that matters lower
const SWING=110*Math.PI/180, REACH=380;  // a bigger change of place is a cut
const AZ=[1,-1,2,-2,3,-3,4,-4,5,-5,6].map(k=>k*Math.PI/6);
const OUT=[1,.75,.55,.4];                 // boom lengths tried while he walks, of FAR
const REEL=[6,17.5,27,37], REEL_COST=[0,12,35,24];   // the director's four set-ups, the wide one first
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

/** The director's set-up at reel time `t`, as a lens and an aim in scene centimetres (plan less cx, cy). */
export function shotOf({direct,frame},pose,anchor,walls,clip,t,cx=0,cy=0){
  // Feeding cuts to the bowls on its own beat; one view of the pour is held instead.
  const scene={...pose,t:pose.id==='feed'?6:t,weight:1,replaying:false};
  let v=direct({dx:0,dz:100,y:150,targetY:80},anchor,walls,scene);
  if(frame)v=frame(v,scene,anchor,clip);
  const x=anchor.x-cx,z=anchor.y-cy;
  return {eye:{x:x+v.dx,y:v.y,z:z+v.dz},aim:{x:x+v.targetX,y:v.targetY,z:z+v.targetZ}};
}

/** The counter's side view from the sink end, as the morning brew is filmed: for the dogs' meal there,
 * where a scored set-up stood behind the fridge wall. Scene cm; `pose.anchor` is the counter. */
export function counterShot(pose,cx=0,cy=0){
  if(pose.id==='trash'){
    const stop=pose.stops[pose.leg??0], p=stop.end, bin=stop.spot;
    // One setup for each visit. Aim high enough to keep the rim above the controls.
    const door=stop.kind==='deposit';
    const angle=Math.PI-stop.yaw+(door?35:-70)*Math.PI/180;
    return {eye:{x:p.x+170*Math.sin(angle)-cx,y:150,z:p.y+170*Math.cos(angle)-cy},
      aim:{x:(p.x+bin.x)/2-cx,y:65,z:(p.y+bin.y)/2-cy},urgent:true};
  }
  if(pose.id==='tea'){
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
    const at=(r,f,y)=>({x:pose.end.x+r*c+f*s-cx,y,z:pose.end.y+r*s-f*c-cy});
    return {eye:at(-90,70,165),aim:at(0,24,120),urgent:true};
  }
  if(pose.id==='juice'){
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
    const at=(right,ahead,y)=>({x:pose.end.x+right*c+ahead*s-cx,y,z:pose.end.y+right*s-ahead*c-cy});
    // From his right: the fruit, the cup and the board lie in front, both hands and his face are open.
    // Nearer than this the counter fades out of the lens's way.
    return {eye:at(90,60,150),aim:at(2,17,109)};
  }
  if(pose.id==='facewash'){
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
    const at=(r,f,y)=>({x:pose.end.x+r*c+f*s-cx,y,z:pose.end.y+r*s-f*c-cy});
    return {eye:at(-100,45,157),aim:at(0,24,124),urgent:true};
  }
  if(pose.id==='handwash'){
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
    const at=(r,f,y)=>({x:pose.end.x+r*c+f*s-cx,y,z:pose.end.y+r*s-f*c-cy});
    // From his right and a little ahead, high enough to see over the towel into the bowl.
    return {eye:at(-86,58,172),aim:at(0,28,112),urgent:true};
  }
  if(pose.id==='wipe'){
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw),o=pose.stops[0].end;
    const at=(right,ahead,y)=>({x:o.x+right*c+ahead*s-cx,y,z:o.y+right*s-ahead*c-cy});
    // Across the table from his left, one view for both places: face, both hands and the cloth.
    return {eye:at(-100,125,158),aim:at(20,22,68)};
  }
  const a=pose.anchor.angle||0,c=Math.cos(a),s=Math.sin(a);
  const at=(x,y,z)=>({x:pose.anchor.x+x*c+z*s-cx,y,z:pose.anchor.y-x*s+z*c-cy});
  return {eye:at(-46,190,20),aim:at(6,90,-24)};
}

/** The dogs eating the meal he carried over: from high at his left, clear of the food shelf over the
 * front of the dishes, so both dogs and both dishes show. It does not wait out the last shot. */
export function mealShot(pose,cx=0,cy=0){
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
  const at=(right,ahead,y)=>({x:pose.end.x+right*c+ahead*s-cx,y,z:pose.end.y+right*s-ahead*c-cy});
  // Keep the standing owner above both bowls in the same picture. A lens
  // near the floor framed the dogs but cropped his face and chest.
  return {eye:at(-100,150,165),aim:at(0,28,82),urgent:true};
}

/** What has to be in the picture with him: at a meal the two bowls, and the dogs' heads near him.
 * Fills `out` (reused, scene cm) and returns it. `dogs`: plan cm with heading. */
export function companions(out,pose,dogs,cx=0,cy=0){
  let n=0;
  const add=(x,y,z,heading)=>{const p=out[n]||(out[n]={x:0,y:0,z:0});p.x=x;p.y=y;p.z=z;p.heading=heading;n++;};
  if(pose?.id==='feed'&&pose.end&&Number.isFinite(pose.yaw)){
    const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
    for(let i=0;i<2;i++){
      const side=i?14:-13;
      add(pose.end.x+38*s+side*c-cx,12,pose.end.y-38*c+side*s-cy);
    }
  }
  if(pose?.id==='feed'||pose?.id==='wake')for(const d of dogs||[]){
    if(Math.hypot(d.x-pose.end?.x,d.y-pose.end?.y)<130)
      add(d.x+Math.cos(d.heading||0)*22-cx,36+(d.elevation||0),d.y+Math.sin(d.heading||0)*22-cy,d.heading||0);
  }
  out.length=n;
  return out;
}

// Things that hang or are put up while the page runs, outside the furniture's own shapes: the washing
// on the pole (life_chores_rig.js) and the Christmas tree (christmas_tree.js). Both sit in the scene.
export const HANGING=['house-wash','festive-corner'];
const RACKS=['dryrack','garmentrack','cliphanger'];   // furniture whose cloth hangs where his head is
/** What can hang between the lens and him, as boxes in scene cm: each piece of washing, the tree and
 * the clothes on the racks. A new list each time: it is asked for only when a shot is composed. */
export function hangingBoxes(T,furniture,scene,cx=0,cy=0){
  const out=[],add=object=>{
    if(!object.visible)return;
    const box=new T.Box3().setFromObject(object);
    if(!box.isEmpty())out.push(box);
  };
  for(const f of furniture){
    if(!RACKS.includes(f.category)||f.visible===false||f.hidden)continue;
    // The cloth hangs from the rail; below it and past the rail's ends the way is open.
    const c=Math.abs(Math.cos(f.angle||0)),s=Math.abs(Math.sin(f.angle||0)),w=f.w*.9,d=f.category==='dryrack'?8:f.d;
    const hx=(w*c+d*s)/2,hz=(w*s+d*c)/2,top=(f.elev||0)+f.h;
    out.push(new T.Box3(new T.Vector3(f.x-cx-hx,top-Math.min(80,f.h),f.y-cy-hz),new T.Vector3(f.x-cx+hx,top,f.y-cy+hz)));
  }
  for(const root of scene.children){
    if(!HANGING.includes(root.name)||!root.visible)continue;
    root.updateWorldMatrix(true,true);
    for(const piece of root.children){
      if(root.name==='house-wash'){if(piece.name.startsWith('wash-'))add(piece);}
      else if(!piece.isMesh)add(piece);      // the tree; the door papers lie flat on their walls
    }
  }
  return out;
}

/** The pack on its hook by the door fades while the lens glides past it: near, it would fill the picture. */
export function packFade(T,scene,camera){
  let pack=null;const box=new T.Box3(),eye=new T.Vector3();
  return ()=>{
    if(!pack){
      pack=scene.children.find(o=>o.name==='held-pack')??null;
      if(pack)pack.material=pack.material.clone();   // the one on his back keeps its own
    }
    if(!pack?.visible)return;
    const near=box.setFromObject(pack).distanceToPoint(camera.getWorldPosition(eye));
    const m=pack.material,o=Math.min(1,Math.max(0,(near-25)/45));
    if(m.transparent!==o<1){m.transparent=o<1;m.needsUpdate=true;}   // or the shader keeps drawing it solid
    m.opacity=o;m.depthWrite=o>.5;
  };
}

// Critically damped spring, exact for any frame length.
function spring(s,goal,w,dt){
  const d=s.p-goal,k=Math.exp(-w*dt),t=(s.v+w*d)*dt;
  s.v=(s.v-w*t)*k;s.p=goal+(d+t)*k;
  return s.p;
}
const axis=()=>({p:0,v:0});

/**
 * `boxes()`: furniture and walls as boxes. `between(ex,ey,ez,x,z)`: walls and doors on the way to a spot.
 * `inside(x,z)`: a spot within the flat.
 */
export function createOperator({boxes,between=()=>0,inside=()=>true,hanging=()=>[],standing=()=>[]}){
  const shot={eye:{x:0,y:0,z:0},aim:{x:0,y:0,z:0}};
  // The lens stands at centre + (az, rad) at height `high` and looks at `aim`.
  const cx=axis(),cz=axis(),az=axis(),rad=axis(),high=axis(),ax=axis(),ay=axis(),az2=axis();
  const springs=[cx,cz,az,rad,high,ax,ay,az2], last=new Float64Array(8);
  const goal={x:0,z:0,turn:0,rad:FAR,high:HIGH,ax:0,ay:CHEST,az:0};
  const held={x:0,z:0}, way={x:0,z:0}, composed={x:0,z:0,key:null,head:160,aspect:0};
  let on=false,since=0,check=0,hidden=0,lost=0,missing=0,barrier=0,coveredWork=0,wait=null,solid=null,following=false,jump=false,none=false,theirs=null,tall=.74,wide=.98,others=null,hung=[];

  // Furniture or wall on the line from `eye` to a point of his body? What he touches does not count.
  function covered(eye,x,y,z,touch=25,list=solid){
    const dx=x-eye.x,dy=y-eye.y,dz=z-eye.z,far=Math.hypot(dx,dy,dz)||1;
    for(let i=0;i<list.length;i++){
      const b=list[i];
      const near=Math.hypot(Math.max(b.min.x-x,0,x-b.max.x),Math.max(b.min.y-y,0,y-b.max.y),Math.max(b.min.z-z,0,z-b.max.z));
      if(near<touch)continue;
      if(boxEntry(b,eye,dx/far,dy/far,dz/far)<far-Math.min(20,touch))return true;
    }
    return false;
  }
  // Is the lens within `gap` of a wall or a piece of furniture?
  function crowded(eye,gap=30){
    for(let i=0;i<solid.length;i++){
      const b=solid[i];
      if(Math.hypot(Math.max(b.min.x-eye.x,0,eye.x-b.max.x),Math.max(b.min.y-eye.y,0,eye.y-b.max.y),
        Math.max(b.min.z-eye.z,0,eye.z-b.max.z))<gap)return true;
    }
    return false;
  }
  // Head, chest and waist hidden; `head` is the height of the top of him.
  function blocked(eye,x,z,head){
    let n=0;
    if(covered(eye,x,head-8,z))n++;
    if(covered(eye,x,head*.72,z))n++;
    if(covered(eye,x,head*.55,z))n++;
    return n;
  }
  // Is a ball of radius `r` at this spot outside the middle of the picture?
  function outside(eye,aim,x,y,z,r=0){
    let fx=aim.x-eye.x,fy=aim.y-eye.y,fz=aim.z-eye.z;
    const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
    const flat=Math.hypot(fx,fz)||1,px=x-eye.x,py=y-eye.y,pz=z-eye.z,ahead=px*fx+py*fy+pz*fz;
    const side=(px*-fz+pz*fx)/flat, up=(px*-fx*fy+py*flat*flat+pz*-fz*fy)/flat;
    return ahead<30||Math.abs(side)+r>ahead*wide*.7||Math.abs(up)+r>ahead*tall*.7;
  }
  // Is a bowl or a dog's head out of the picture? No rays, and no closure: it is asked every frame.
  function strayed(){
    for(let i=0;i<others.length;i++){
      const p=others[i];
      if(missed(project(shot.eye,shot.aim,p.x,p.y,p.z),.97))return true;
    }
    return false;
  }
  // Where a spot falls in the picture: -1..1 both ways, written into `seen`.
  const seen={x:0,y:0};
  function project(eye,aim,x,y,z){
    let fx=aim.x-eye.x,fy=aim.y-eye.y,fz=aim.z-eye.z;
    const l=Math.hypot(fx,fy,fz)||1;fx/=l;fy/=l;fz/=l;
    const flat=Math.hypot(fx,fz)||1,px=x-eye.x,py=y-eye.y,pz=z-eye.z,ahead=Math.max(1,px*fx+py*fy+pz*fz);
    seen.x=(px*-fz+pz*fx)/flat/(ahead*wide);
    seen.y=(px*-fx*fy+py*flat*flat+pz*-fz*fy)/flat/(ahead*tall);
    return seen;
  }
  const missed=(p,top=.92)=>Math.abs(p.x)>.88||p.y>top||p.y<UNDER;
  // What a set-up lacks, as film practice sees it: his face, his hands, the dogs' faces, a level lens,
  // a figure of the right size. Lower is better.
  function score(eye,aim,now){
    const {x,z,head}=now,fx=Math.sin(now.yaw||0),fz=-Math.cos(now.yaw||0);
    const dx=eye.x-x,dz=eye.z-z,flat=Math.hypot(dx,dz)||1;
    const off=Math.acos(Math.max(-1,Math.min(1,(dx*fx+dz*fz)/flat)))*DEG;
    let c=off<25?(25-off)*1.5:off<=70?0:off<=90?(off-70)*4:160+(off-90)*3;
    // At a work surface the back of his body hides the hands even if every
    // object in the room is clear of the lens.
    if(now.surface&&off>75)c+=(off-75)*14;
    // Faded walls are no obstacle; furniture that stays solid is.
    const walls=between(eye.x,eye.y,eye.z,x,z),each=walls?35:110;
    // On the balcony even one solid partition can fill the whole picture. Prefer a clear
    // lens on the same side of the wall over a prettier angle beyond it.
    c+=now.surface?walls*500:walls>1?90:walls*20;
    if(between.contains?.(eye.x,eye.y,eye.z))c+=2400;
    const brush=!!now.key?.startsWith('brush'),work=now.work??(brush?head-22:head<160?75:100), hx=x+fx*32, hz=z+fz*32;
    // At the basin the mirror is within a hand of his head: it counts too, or the lens ends up behind it.
    const touch=now.surface||brush?5:25;
    const hidHead=covered(eye,x,head-12,z,touch), hidChest=covered(eye,x,head*.65,z,touch);
    if(hidHead)c+=each*1.5;
    if(hidChest)c+=each;
    // What he is using is never faded: from behind the basin's mirror there is nothing of him to see.
    if(brush&&(hidHead||hidChest))c+=5000;
    if(covered(eye,hx,work,hz,5))c+=each*.7;
    if(off>105)c+=60;                                    // his own back hides his hands
    // Washing across his face spoils a shot more than anything that only has to fade.
    if(covered(eye,x+fx*8,head-12,z+fz*8,3,hung))c+=300;
    if(covered(eye,x,head-12,z,3,hung))c+=150;
    if(covered(eye,x,head*.65,z,3,hung))c+=150;
    if(covered(eye,hx,work,hz,3,hung))c+=90;
    if(brush&&walls)c+=60;                               // a small room: better from inside it
    if(crowded(eye,10))c+=500;else if(crowded(eye))c+=60;
    if(!inside(eye.x,eye.z))c+=600;                      // never out in the street
    if(missed(project(eye,aim,x,head,z),.97))c+=200;
    // At the basin the picture is from the waist up.
    const top=seen.y,foot=project(eye,aim,x,brush?95:0,z).y,size=(top-foot)/2;
    const low=brush?.55:wide>=tall?.55:.45;
    c+=Math.max(0,low-size,size-low-(brush?.3:.2))*350;
    if(missed(project(eye,aim,x+fx*8,head-12,z+fz*8)))c+=200;
    // At the board and the pole the hands are the story: a shot without them is no shot.
    if(missed(project(eye,aim,hx,work,hz)))c+=now.surface?600:90;
    const flatAim=Math.hypot(aim.x-eye.x,aim.z-eye.z)||1,pitch=Math.atan2(eye.y-aim.y,flatAim)*DEG;
    c+=Math.max(0,pitch-(others?.length?25:now.surface?30:15),-pitch-5)*12;
    if(others?.length){
      let left=project(eye,aim,x,head*.6,z).x-.08,right=seen.x+.08;
      for(const p of others){
        project(eye,aim,p.x,p.y,p.z);
        left=Math.min(left,seen.x);right=Math.max(right,seen.x);
        if(missed(seen))c+=170;
        else if(covered(eye,p.x,p.y,p.z,5))c+=70;
        if(covered(eye,p.x,p.y,p.z,3,hung))c+=150;
        if(wide>=tall&&p.heading!==undefined&&project(eye,aim,p.x,8,p.z).y<UNDER)c+=40;
        // Behind his legs.
        const px=p.x-eye.x,pz=p.z-eye.z,t=((x-eye.x)*px+(z-eye.z)*pz)/(px*px+pz*pz||1);
        if(t>0&&t<.93&&Math.hypot(eye.x+px*t-x,eye.z+pz*t-z)<18)c+=90;
        // A dog's face, not its rear.
        if(p.heading!==undefined){
          const towards=(Math.cos(p.heading)*-px+Math.sin(p.heading)*-pz)/(Math.hypot(px,pz)||1);
          if(towards<0)c+=50-towards*40;
        }
      }
      const span=(right-left)/2;
      c+=Math.max(0,.6-span,span-.8)*80;
    }
    return c;
  }
  const trial={x:0,y:0,z:0};
  // Where the lens would stand on side `a` of him while he walks, `k` of the way out.
  function around(x,z,a,k){
    trial.x=x+Math.sin(a)*FAR*k;trial.y=HIGH;trial.z=z+Math.cos(a)*FAR*k;
    return trial;
  }
  // Check the whole route. A concave balcony can have two indoor endpoints
  // with open street between them.
  function clearRoute(a,b){
    const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/12));
    for(let i=0;i<=n;i++){
      const t=i/n;
      if(!inside(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t))return false;
    }
    return !between(a.x,a.y,a.z,b.x,b.z);
  }
  // The longest boom on side `a` with no wall or door in it.
  function reach(x,z,a){
    for(const k of OUT){
      const eye=around(x,z,a,k);
      if(inside(eye.x,eye.z)&&!between(eye.x,eye.y,eye.z,x,z))return k;
    }
    return OUT[OUT.length-1];
  }
  function place(){
    shot.eye.x=cx.p+Math.sin(az.p)*rad.p;shot.eye.y=high.p;shot.eye.z=cz.p+Math.cos(az.p)*rad.p;
    shot.aim.x=ax.p;shot.aim.y=ay.p;shot.aim.z=az2.p;
  }
  // Holds this frame's eased step to GO and PAN; `last` is where the springs stood before it.
  // Walking: never held nearer to `him` than the free step would take it, or he walks into the lens.
  function pace(dt,him,walking){
    const ex=last[0]+Math.sin(last[2])*last[3], ey=last[4], ez=last[1]+Math.cos(last[2])*last[3];
    const far=Math.hypot(cx.p+Math.sin(az.p)*rad.p-ex,high.p-ey,cz.p+Math.cos(az.p)*rad.p-ez);
    if(far>GO*dt){
      const k=GO*dt/far;
      if(walking){
        const fx=cx.p+Math.sin(az.p)*rad.p, fz=cz.p+Math.cos(az.p)*rad.p;
        const held=Math.hypot(ex+(fx-ex)*k-him.x,ez+(fz-ez)*k-him.z);
        if(held<NEAR&&held<Math.hypot(fx-him.x,fz-him.z))return;
      }
      for(let i=0;i<5;i++){const s=springs[i];s.p=last[i]+(s.p-last[i])*k;s.v*=k;}
    }
    place();
    // The rubbish route crosses the passage beside the bathroom. Never ease
    // the lens through a partition on that walk.
    if(him.trashWalk&&!clearRoute({x:ex,y:ey,z:ez},shot.eye)){
      for(let i=0;i<8;i++){springs[i].p=last[i];springs[i].v=0;}
      place();return;
    }
    const x=shot.eye.x, y=shot.eye.y, z=shot.eye.z;
    const u=last[5]-ex, v=last[6]-ey, w=last[7]-ez, a=ax.p-x, b=ay.p-y, c=az2.p-z;
    const before=Math.hypot(u,v,w)||1, after=Math.hypot(a,b,c)||1;
    const turn=Math.hypot(wrap(Math.atan2(a,c)-Math.atan2(u,w)),Math.asin(b/after)-Math.asin(v/before));
    if(turn>PAN*dt){
      const k=PAN*dt/turn, q=after/before;
      ax.p=x+u*q+(a-u*q)*k;ay.p=y+v*q+(b-v*q)*k;az2.p=z+w*q+(c-w*q)*k;
      ax.v*=k;ay.v*=k;az2.v*=k;
    }
  }
  // Cut: everything is where it was going, at rest.
  function cut(){
    for(const [s,k] of [[cx,'x'],[cz,'z'],[az,'turn'],[rad,'rad'],[high,'high'],[ax,'ax'],[ay,'ay'],[az2,'az']]){s.p=goal[k];s.v=0;}
    since=0;lost=hidden=0;place();
  }
  // Take over from wherever the camera is, without moving it.
  function begin(eye,aim){
    const dx=eye.x-aim.x,dz=eye.z-aim.z;
    goal.x=goal.ax=aim.x;goal.z=goal.az=aim.z;goal.ay=aim.y;
    goal.rad=Math.hypot(dx,dz);goal.high=eye.y;
    const angle=Math.atan2(dx,dz);
    for(const [s,p] of [[cx,aim.x],[cz,aim.z],[az,angle],[rad,goal.rad],[high,eye.y],[ax,aim.x],[ay,aim.y],[az2,aim.z]]){s.p=p;s.v=0;}
    goal.turn=angle;
    on=true;since=MIN_SHOT;check=lost=hidden=0;composed.key=null;wait=null;following=false;
  }
  // The set-up for a figure standing or sitting: the lens `turn` radians off his face, `d` out, `h` up.
  // His eyes go near the upper third, with room on the side he looks to.
  function setUp(now,turn,d,h){
    const {x,z,head}=now,fx=Math.sin(now.yaw||0),fz=-Math.cos(now.yaw||0);
    let mx=x,mz=z,lowest=now.work??(now.key?.startsWith('brush')?head-30:head<160?75:100);
    if(others?.length){
      let ox=0,oz=0;
      // On a wide screen the dogs are kept whole above the menu, not just their heads.
      for(const p of others){ox+=p.x;oz+=p.z;lowest=Math.min(lowest,wide>=tall&&p.heading!==undefined?-6:p.y-6);}
      mx=(x+ox/others.length)/2;mz=(z+oz/others.length)/2;
    }
    const a=Math.atan2(fx,fz)+turn,sin=Math.sin(a),cos=Math.cos(a);
    const eye={x:mx+sin*d,y:h,z:mz+cos*d};
    const most=Math.tan((others?.length?25:now.surface?30:15)/DEG)*d;
    const y=Math.max(h-most,Math.min(h+d*.08,head-12-.3*tall*d,lowest-UNDER*tall*d));
    const lead=(fx*cos-fz*sin)*.14*wide*d;
    return {eye,aim:{x:mx+cos*lead,y,z:mz-sin*lead}};
  }
  // The best set-up for what he is doing, all of them scored.
  function choose(now){
    const {x,z,head,compose}=now;
    let best=null,low=Infinity;
    hung=hanging();
    if(now.fixed&&inside(now.fixed.eye.x,now.fixed.eye.z)&&!between.contains?.(now.fixed.eye.x,now.fixed.eye.y,now.fixed.eye.z)&&
      !between(now.fixed.eye.x,now.fixed.eye.y,now.fixed.eye.z,x,z))return {...now.fixed,cost:0,cut:true};
    const offer=(v,extra)=>{
      if(!inside(v.eye.x,v.eye.z)||between.contains?.(v.eye.x,v.eye.y,v.eye.z))return;
      // At a doorway pick a side that also sees the next fraction of a stride.
      if(now.trashWalk&&between(v.eye.x,v.eye.y,v.eye.z,x+way.x*.18,z+way.z*.18))extra+=500;
      // The same side of him as before, when there is a choice.
      const side=Math.abs(wrap(Math.atan2(v.eye.x-v.aim.x,v.eye.z-v.aim.z)-az.p));
      const c=extra+side*8+score(v.eye,v.aim,now);
      if(c<low){low=c;best=v;}
    };
    // The open fridge door occupies the right side of his working space.
    // Film across his left shoulder so the hand, face and shelves remain
    // visible together. Keep one side for the whole opening and return.
    if(now.key?.startsWith('fridge')){
      const yaw=now.yaw||0, fx=Math.sin(yaw), fz=-Math.cos(yaw);
      for(const turn of [-1.85,-1.95,-1.70,-1.60])for(const d of [135,155,115])for(const h of [150,165]){
        const a=Math.atan2(fx,fz)+turn;
        const v={eye:{x:x+Math.sin(a)*d,y:h,z:z+Math.cos(a)*d},
          aim:{x:x+fx*20,y:112,z:z+fz*20}};
        offer(v,Math.abs(turn+1.85)*220+Math.abs(d-135)*.25+Math.abs(h-150)*.1);
      }
    }
    // Lying in bed he has no upright figure to frame: the director's high set-ups serve.
    else if(now.key?.startsWith('sleep'))for(let i=0;i<REEL.length;i++)offer(compose(REEL[i]),REEL_COST[i]);
    else{
      // How far out his height fills the wished share of the picture.
      const brush=now.key?.startsWith('brush'),seatedLow=head<160;
      const d=brush?1.2*(head-90)/(2*tall*.62):head/(2*tall*(wide>=tall?.65:.55));
      // At the basin it is near enough already.
      for(const turn of SIDES)for(const k of brush?[.85,1,1.2,1.45]:[.7,.85,1,1.25])for(const h of seatedLow?[105,128]:[135,162])
        offer(setUp(now,turn/DEG,d*k,h),Math.abs(k-1)*20);
      // A tight room with nothing good from there: come closer.
      if(low>=130&&!brush)for(const turn of SIDES)for(const h of seatedLow?[105,128]:[135,162])offer(setUp(now,turn/DEG,d*.55,h),9);
      // A close side view can fit between the washer and the opposite wall.
      if(now.surface)for(const turn of WORK_SIDES)for(const h of WORK_HEIGHTS)
        offer(setUp(now,turn/DEG,d*.4,h),15);
    }
    if(!best)return null;                               // nothing could be scored: keep the shot there is
    best.cost=low;
    return best;
  }
  // The fetch is one scene: his face and ball above the dogs, and all four paws
  // above the toolbar. Compose once, before the first squeeze, and hold to release.
  // Fetch has a moving lens. Keep its centre a hand's breadth from solid
  // partitions and tall furniture. Low pieces can be faded by the sightline.
  let fetchSolids=[];
  // Pieces the household list leaves out (the Christmas tree) hide him just as well.
  function fetchSpace(){fetchSolids=[...boxes(),...standing()];}
  function fetchVisible(x,y,z,tx,tz){return !between(x,y,z,tx,tz);}
  function fetchClear(x,y,z,gap=15){
    if(!inside(x,z)||between.near?.(x,y,z,gap)||between.contains?.(x,y,z))return false;
    if(gap>0){
      // The plan can end without a wall (for example at the edge of the flat).
      if(!inside(x+gap,z)||!inside(x-gap,z)||!inside(x,z+gap)||!inside(x,z-gap)||
        !inside(x+gap*.707,z+gap*.707)||!inside(x-gap*.707,z+gap*.707)||
        !inside(x+gap*.707,z-gap*.707)||!inside(x-gap*.707,z-gap*.707))return false;
    }
    for(const b of fetchSolids){
      if(b.max.y<110)continue;
      const dx=Math.max(b.min.x-x,0,x-b.max.x),dy=Math.max(b.min.y-y,0,y-b.max.y),dz=Math.max(b.min.z-z,0,z-b.max.z);
      if(dx*dx+dy*dy+dz*dz<=gap*gap)return false;
    }
    return true;
  }
  function fetchShot(now){
    const {x,z,yaw}=now;
    if(!now.dogs?.length)return null;
    const dogs=now.dogs.map(d=>({x:d.x-now.cx,y:d.elevation||0,z:d.y-now.cy,heading:Math.atan2(z+now.cy-d.y,x+now.cx-d.x)}));
    fetchSpace();solid=fetchSolids;hung=hanging();others=dogs;
    if(now.tan){tall=now.tan;wide=now.tan*now.aspect;}
    const fx=Math.sin(yaw),fz=-Math.cos(yaw);
    // His head is turned further to the dogs than his body: the view is laid round his face.
    const face=now.face??yaw,gx=Math.sin(face),gz=-Math.cos(face);
    let mx=x,mz=z;
    for(const d of dogs){mx+=d.x;mz+=d.z;}
    mx/=dogs.length+1;mz/=dogs.length+1;
    let best=null,low=Infinity;
    for(let pass=0;pass<2&&!best;pass++)
    for(const turn of [0,-25,25,-45,45,-65,65,-85,85])
      for(const distance of [170,210,260,315,375,440])
        for(const height of [85,110,135,160]){
          const a=Math.atan2(gx,gz)+turn/DEG;
          const eye={x:mx+Math.sin(a)*distance,y:height,z:mz+Math.cos(a)*distance};
          if(!fetchClear(eye.x,eye.y,eye.z))continue;
          // A partition between the lens and his chest is never a fetch view.
          if(!fetchVisible(eye.x,eye.y,eye.z,x,z))continue;
          if(!pass&&now.eye&&(eye.x-x)*(now.eye.x-x)+(eye.z-z)*(now.eye.z-z)<0)continue;
          for(const y of [65,80,95]){
            const aim={x:mx,y,z:mz};
            const dirX=eye.x-x,dirZ=eye.z-z,dirLen=Math.hypot(dirX,dirZ)||1;
            let cost=score(eye,aim,{x,z,yaw:face,head:172,work:125,key:'fetch'})+
              Math.max(0,.3-(dirX*gx+dirZ*gz)/dirLen)*1500;
            let fit=0;
            const point=(px,py,pz,r=0)=>{
              const q=project(eye,aim,px,py,pz);
              const overflow=Math.max(0,Math.abs(q.x)+r/200-.86,q.y+r/200-.92,-.67-q.y+r/200);
              fit=Math.max(fit,overflow);cost+=overflow*3500;
              if(covered(eye,px,py,pz,3,hung))cost+=180;
              if(between(eye.x,eye.y,eye.z,px,pz))cost+=700;
            };
            // Leave room above the hair and around the ball. Prefer an oblique
            // view so the ball is separated from the wall decorations.
            point(x,182,z,8);point(x+fx*25,125,z+fz*25,8);
            cost+=Math.max(0,.72-Math.abs((dirX*fz-dirZ*fx)/dirLen))*380;
            // Avoid hanging red decorations directly behind the ball.
            const ball=squeezeBall(x,z,yaw,{x:0,y:0,z:0});
            if(ballOnCouplet(eye,ball,now.cx,now.cy))cost+=5000;
            const bx=ball.x,bz=ball.z;
            if(covered(eye,bx+(bx-eye.x)*1.5,125+(125-eye.y)*1.5,
              bz+(bz-eye.z)*1.5,0,hung))cost+=1200;
            let prevX=0,prevY=0,index=0;
            for(const d of dogs){
              const center=project(eye,aim,d.x,d.y+22,d.z),sx=center.x,sy=center.y;
              // Separate the projected bodies so one dog does not hide the other.
              if(index)cost+=Math.max(0,1-Math.hypot((sx-prevX)/.24,(sy-prevY)/.22))*1400;
              prevX=sx;prevY=sy;index++;
              const hx=Math.cos(d.heading||0),hz=Math.sin(d.heading||0);
              const ex=eye.x-d.x,ez=eye.z-d.z,el=Math.hypot(ex,ez)||1;
              // Prefer a side or a front view of each muzzle.
              cost+=Math.max(0,.08-(hx*ex+hz*ez)/el)*350;
              point(d.x+hx*27,d.y+32,d.z+hz*27,4);
              point(d.x-hx*27,d.y+29,d.z-hz*27,4);
              point(d.x,d.y+3,d.z,2);
              if(covered(eye,d.x+hx*22,d.y+33,d.z+hz*22,3))cost+=350;
            }
            if(cost<low){low=cost;best={eye,aim,cost,fit};}
          }
        }
    others=null;
    return best;
  }
  function aimFor(v){
    goal.x=goal.ax=v.aim.x;goal.z=goal.az=v.aim.z;goal.ay=v.aim.y;
    goal.rad=Math.hypot(v.eye.x-v.aim.x,v.eye.z-v.aim.z);goal.high=v.eye.y;
    goal.turn=Math.atan2(v.eye.x-v.aim.x,v.eye.z-v.aim.z);
  }
  // A move when the way is open and short; otherwise a cut, once the shot has had its time.
  function go(v,urgent){
    const swing=Math.abs(wrap(Math.atan2(v.eye.x-v.aim.x,v.eye.z-v.aim.z)-az.p));
    const far=Math.hypot(v.eye.x-shot.eye.x,v.eye.z-shot.eye.z);
    const open=swing<=SWING&&far<=REACH&&clearRoute(shot.eye,v.eye);
    if(!open&&since<MIN_SHOT&&!urgent&&!jump)return false;
    aimFor(v);
    if(!open||jump||v.cut){cut();return 'cut';}
    return 'move';
  }

  return {
    shot,fetchShot,fetchSpace,fetchClear,fetchVisible,
    get on(){return on;},
    reset(){on=false;},
    /**
     * `now`: {dt, x, z (him), head (height of his head), walking, key (the activity once he is at it),
     * compose(t) → {eye,aim}, eye, aim (where the camera is), still (reduced motion), fresh (the last
     * picture was another camera's: start with a cut), steered (the viewer has turned or slid the view)}.
     * Returns 'cut' on a cut.
     */
    tick(now){
      const {dt,x,z,head,walking,key,still}=now;
      if(now.tan){tall=now.tan;wide=now.tan*now.aspect;}
      others=now.others||null;
      let did=false;
      jump=!on&&!!now.fresh;
      if(jump){
        // The aim left behind by another camera would sweep across the room: cut to him instead.
        solid=boxes();
        const a=Math.atan2(Math.sin(now.yaw||0),-Math.cos(now.yaw||0))+55/DEG;
        begin(around(x,z,a,reach(x,z,a)),{x,y:CHEST,z});did='cut';
      }else if(!on)begin(now.eye,now.aim);
      if(since===MIN_SHOT&&composed.key===null&&!following){held.x=x;held.z=z;way.x=way.z=0;place();}
      since+=dt;check-=dt;
      // The dead zone: the point followed moves only when he has really moved.
      const gap=Math.hypot(x-held.x,z-held.z),px=held.x,pz=held.z;
      if(gap>DEAD){held.x=x-(x-held.x)*DEAD/gap;held.z=z-(z-held.z)*DEAD/gap;}
      if(dt>0){
        const k=1-Math.exp(-3*dt);
        way.x+=((held.x-px)/dt-way.x)*k;way.z+=((held.z-pz)/dt-way.z)*k;
      }
      if(now.steered){
        // A view the viewer has turned is theirs: nothing is chosen, cut or swung. It only goes with him.
        if(!theirs){
          theirs={x:cx.p-held.x,z:cz.p-held.z,ax:ax.p-held.x,az:az2.p-held.z};
          az.v=rad.v=high.v=ay.v=0;wait=null;
        }
        goal.x=held.x+theirs.x;goal.z=held.z+theirs.z;goal.ax=held.x+theirs.ax;goal.az=held.z+theirs.az;
        goal.turn=az.p;goal.rad=rad.p;goal.high=high.p;goal.ay=ay.p;
        lost=hidden=missing=0;
        for(const [s,k] of [[cx,'x'],[cz,'z'],[ax,'ax'],[az2,'az']]){
          if(still){s.p=goal[k];s.v=0;}else if(dt>0)spring(s,goal[k],5,dt);
        }
        place();
        return did;
      }
      // Handed back (恢復自動): compose afresh, at once.
      if(theirs){theirs=null;composed.key=null;wait=null;following=false;since=MIN_SHOT;check=0;}
      // The screen was turned or clearly reshaped: the held shot is composed again for it.
      if(key!==null&&!walking&&key===composed.key&&now.aspect&&composed.aspect&&Math.abs(now.aspect/composed.aspect-1)>.15&&since>=1){
        solid=boxes();
        const v=choose(now);
        if(v){aimFor(v);cut();did='cut';composed.aspect=now.aspect;}
      }
      // A dog has walked out of the picture, or come into the meal: compose again once the shot has had its time.
      missing=key!==null&&key===composed.key&&others?.length&&strayed()?missing+dt:0;
      if(missing>1.5&&since>=MIN_SHOT&&check<=0){
        check=.5;missing=0;solid=boxes();
        const v=choose(now);
        if(v&&v.cost<score(shot.eye,shot.aim,now)-100)wait=v,composed.key=null;
      }
      const recompose=key!==null&&!walking&&(key!==composed.key||Math.hypot(x-composed.x,z-composed.z)>60||Math.abs(head-composed.head)>30);
      if(recompose){
        // Held back by the minimum shot length, the choice is kept current.
        if(!wait&&!none||check<=0){
          check=wait?.5:.25;solid=boxes();
          wait=choose(now);none=!wait;
        }
        let done;
        // A work shot must show his hands as soon as he arrives. Cut from
        // behind him instead of travelling around his back during the task.
        if(wait&&key?.startsWith('brush')&&key!==composed.key&&
          (covered(shot.eye,x,head-12,z,5)||covered(shot.eye,x,head*.65,z,5))){
          aimFor(wait);cut();done='cut';
        }else if(wait&&now.surface&&key!==composed.key&&
          (shot.eye.x-x)*Math.sin(now.yaw||0)-(shot.eye.z-z)*Math.cos(now.yaw||0)<0){
          aimFor(wait);cut();done='cut';
        }else if(wait)done=go(wait,lost>.5||wait.urgent);
        if(done){composed.key=key;composed.x=x;composed.z=z;composed.head=head;composed.aspect=now.aspect;wait=null;following=false;did=done==='cut'&&'cut';}
      }else if(walking||key===null){
        wait=null;composed.key=null;
        const speed=Math.hypot(way.x,way.z),lead=speed>15?Math.min(AHEAD,speed*.45)/speed:0;
        goal.x=held.x;goal.z=held.z;goal.ax=held.x+way.x*lead;goal.az=held.z+way.z*lead;goal.ay=now.trashCarry?70:CHEST;
        // Lead him three-quarters from the front or go beside him; never straight behind his neck.
        const heading=speed>40?Math.atan2(way.x,way.z):null;
        const neck=heading!==null&&Math.abs(wrap(goal.turn-heading-Math.PI))<Math.PI/6;
        const fresh=heading!==null&&!following;
        if(fresh)following=true;
        if(!following)goal.turn=az.p;
        if(fresh||neck&&check<=0){
          solid=boxes();
          let turn=goal.turn,low=Infinity;
          for(const t of WALK){
            const a=heading+t/DEG,far=reach(x,z,a),eye=around(x,z,a,far);
            const c=blocked(eye,x,z,head)*100+(1-far)*300+(crowded(eye)?80:0)+Math.max(0,Math.abs(t)-90)+
              Math.abs(wrap(a-az.p))*30;
            if(c<low){low=c;turn=a;}
          }
          goal.turn=wrap(turn);
        }
        if(check<=0){
          check=.25;solid=boxes();
          // As far out as stays on his side of the walls: the lens goes through the doors with him.
          const want=reach(x,z,goal.turn);
          goal.rad=FAR*want;goal.high=HIGH-(1-want)*30;
          hidden=want<.6||blocked(shot.eye,x,z,head)>1?hidden+.25:0;
          if(hidden>=.75){
            // Another side of him, the nearest clear one. It is swung to, not cut to.
            let turn=0,low=Infinity;
            for(const t of [0,...AZ]){
              const a=goal.turn+t,far=reach(x,z,a),eye=around(x,z,a,far);
              const c=blocked(eye,x,z,head)*120+(1-far)*300+(crowded(eye)?100:0)+Math.abs(t)*25;
              if(c<low){low=c;turn=t;}
            }
            goal.turn=wrap(goal.turn+turn);hidden=0;
          }
        }
      }
      // A held composition can become blocked as he moves to the board.
      // Recheck the actual lens, including when it lies inside a partition.
      // Cut across a wall instead of interpolating through it.
      const wall=key!==null&&!walking&&
        (between.contains?.(shot.eye.x,shot.eye.y,shot.eye.z)||between(shot.eye.x,shot.eye.y,shot.eye.z,x,z));
      barrier=wall?barrier+dt:0;
      if(barrier>.35&&since>=MIN_SHOT){
        barrier=0;solid=boxes();
        const v=choose(now);
        if(v&&score(v.eye,v.aim,now)<score(shot.eye,shot.aim,now)-100){
          aimFor(v);cut();composed.key=key;composed.x=x;composed.z=z;
          composed.head=head;composed.aspect=now.aspect;wait=null;did='cut';
        }
      }
      // A working surface cannot be made transparent, nor can the basin he is using.
      // If it hides him, move the camera to a clearer set-up instead.
      coveredWork=(now.surface||key?.startsWith('brush'))&&!walking&&key!==null&&
        (covered(shot.eye,x,head-12,z,5)||covered(shot.eye,x,head*.65,z,5))?coveredWork+dt:0;
      if(coveredWork>.35){
        coveredWork=0;solid=boxes();
        const v=choose(now);
        if(v&&v.cost<score(shot.eye,shot.aim,now)-80){
          aimFor(v);cut();composed.key=key;composed.x=x;composed.z=z;
          composed.head=head;composed.aspect=now.aspect;wait=null;did='cut';
        }
      }
      // Gone from the picture: that alone may cut a shot short.
      lost=outside(shot.eye,shot.aim,x,head*.7,z)?lost+dt:0;
      if(lost>1&&did!=='cut'){
        if(walking||key===null){goal.x=goal.ax=x;goal.z=goal.az=z;cut();did='cut';}
        else composed.key=null;
      }
      if(still){
        // Reduced motion: no drifting, only the shot itself.
        cx.p=goal.x;cz.p=goal.z;az.p=goal.turn;rad.p=goal.rad;high.p=goal.high;ax.p=goal.ax;ay.p=goal.ay;az2.p=goal.az;
      }else if(did!=='cut'&&dt>0){
        for(let i=0;i<8;i++)last[i]=springs[i].p;
        spring(cx,goal.x,3,dt);spring(cz,goal.z,3,dt);
        // Round him no faster than TURN.
        const from=az.p;
        spring(az,from+wrap(goal.turn-from),2.6,dt);
        const step=az.p-from;
        if(Math.abs(step)>TURN*dt){az.p=from+Math.sign(step)*TURN*dt;az.v=Math.sign(step)*TURN;}
        spring(rad,goal.rad,2.6,dt);spring(high,goal.high,2.6,dt);
        spring(ax,goal.ax,4,dt);spring(ay,goal.ay,4,dt);spring(az2,goal.az,4,dt);
        pace(dt,now,walking);
      }
      place();
      const eye=shot.eye;
      const blockedWalk=now.trashWalk&&(between.contains?.(eye.x,eye.y,eye.z)||between(eye.x,eye.y,eye.z,x,z));
      if(!now.steered&&(blockedWalk||!inside(eye.x,eye.z))){
        solid=boxes();
        const safe=choose(now);
        if(safe){aimFor(safe);cut();did='cut';}
        else {
          goal.x=goal.ax=x;goal.z=goal.az=z;goal.rad=0;goal.high=HIGH;
          goal.ay=CHEST;cut();did='cut';
        }
      }
      return did;
    }
  };
}

// Prepare the reusable frame for the life-mode operator.
export function prepareFilm(filmAt,dt,avatarPosition,seated,walking,at,yaw,dogs,cx,cy,camera,shownAim,reducedMotion,thirdShown,steering,hold){
  filmAt.dt=Math.min(.1,Math.max(0,dt));
  filmAt.x=avatarPosition.x;filmAt.z=avatarPosition.z;filmAt.head=seated?140:172;
  filmAt.walking=walking;filmAt.yaw=at?.yaw??yaw;
  // The narrow balcony only: in the kitchen these rules filmed the washing-up without his hands
  // and the cooking from behind the hood (review 12/28).
  filmAt.surface=at?.id==='takein'||at?.id==='laundry';
  const eating=!!at?.fromKitchen&&at.t>11.3;
  filmAt.key=at?at.id+':'+(eating?'eat':at.id==='wipe'?0:at.leg??0):null;
  companions(filmAt.others,at,dogs,cx,cy);
  filmAt.fixed=at?.id==='trash'||at?.id==='bowls'||at?.id==='juice'||at?.id==='wipe'||at?.id==='facewash'||at?.id==='handwash'||at?.id==='tea'?counterShot(at,cx,cy):eating?mealShot(at,cx,cy):null;
  filmAt.eye=camera.position;filmAt.aim=shownAim;filmAt.still=reducedMotion.matches;
  filmAt.tan=Math.tan(camera.fov*Math.PI/360)/camera.zoom;filmAt.aspect=camera.aspect;
  filmAt.fresh=!thirdShown;filmAt.steered=steering||hold;
}

// The shared camera uses the drawn head and nearby dogs, including during a seated take.
export function createFamilySubjects({avatar,now,marks,point,cx,cy,wall,room,tree=()=>null}){
  let headBone=null;
  const isHead=o=>o.isBone&&/^head$/i.test(o.name);
  function found(){
    let p=headBone;while(p&&p!==avatar.root)p=p.parent;
    if(!p){headBone=null;avatar.root?.traverse?.(o=>{if(!headBone&&isHead(o))headBone=o;});}
    return !!headBone;
  }
  // The top of his head, for the lens to keep in the picture. Only read: `now` is the family's.
  function crown(out){
    if(!found())return false;
    headBone.getWorldPosition(out);
    const m=headBone.matrixWorld.elements,l=Math.hypot(m[8],m[10])||1;
    out.x+=m[8]/l*10;out.y+=18;out.z+=m[10]/l*10;
    return true;
  }
  function faceOwner(){
    if(!found())return false;
    const head=now.head;
    headBone.getWorldPosition(head);
    // The head bone's +z is where he looks; the face is a little ahead of and above the joint.
    const m=headBone.matrixWorld.elements,l=Math.hypot(m[8],m[10])||1;
    const fx=m[8]/l,fz=m[10]/l;now.fx=fx;now.fz=fz;
    head.x+=fx*10;head.y+=8;head.z+=fz*10;
    const at=avatar.root.matrixWorld?.elements;
    if(at){now.legs??={x:0,z:0};now.legs.x=at[12];now.legs.z=at[14];}
    return true;
  }
  function withDogs(seenDogs){
    const head=now.head;
    now.dogs.length=0;
    const here=room(head.x,head.z);
    for(let i=0;i<seenDogs.length;i++){
      const d=seenDogs[i];
      // A dog in another room is not in this picture, unless it is on its way here: then its place is kept.
      const away=room(d.x,d.z)!==here;
      if(away&&!(d.going&&room(d.tx,d.tz)===here))continue;
      const mark=marks[i];
      mark.x=d.x+12*Math.cos(d.heading);mark.y=d.y+29;mark.z=d.z+12*Math.sin(d.heading);
      // Its head at the end of its way, turned to him.
      mark.pet=!!d.pet;
      mark.going=!!d.going&&room(d.tx,d.tz)===here;
      if(mark.going){
        const far=Math.hypot(head.x-d.tx,head.z-d.tz)||1;
        mark.tx=d.tx+12*(head.x-d.tx)/far;mark.tz=d.tz+12*(head.z-d.tz)/far;
        mark.up=d.rise||0;mark.ty=mark.y+mark.up;   // up on the cushion beside him
        if(away){mark.x=mark.tx;mark.z=mark.tz;}
      }
      now.dogs.push(mark);
    }
  }
  const still={allowed:true,moving:false,held:false}, treeAt={x:0,z:0};
  let stands=null, treeCheck=0, seeking=0;
  const heldEye={x:0,y:0,z:0}, heldAim={x:0,y:0,z:0};
  const RESTING=7, SEEK=1.3;   // s a view of him at rest is kept; s the last picture may wait for the next
  // `held`: a hand is on the view. `rest`: he sits with a book or the television, and the dogs come and go.
  // `previous`: where the lens looked last; that picture stays until the shared one has been found.
  function shared(family,dogs,camera,dt,eye,aim,held,sinceLeap,rest=false,previous=null){
    if(!faceOwner())return false;
    withDogs(dogs);
    if(rest&&!now.dogs.length&&!family.on){seeking=0;return false;}
    if(family.on||rest||!previous)seeking=SEEK;
    else{
      if(!seeking){heldEye.x=camera.position.x;heldEye.y=camera.position.y;heldEye.z=camera.position.z;
        heldAim.x=previous.x;heldAim.y=previous.y;heldAim.z=previous.z;}
      seeking+=Math.max(1e-3,dt);
    }
    now.hold=rest?RESTING:2;   // called: the dogs take a few seconds to settle, then one correction may come sooner
    now.greets=!rest;now.urgent=true;now.tan=Math.tan(camera.fov*Math.PI/360)/camera.zoom;
    now.aspect=camera.aspect;now.atMost=rest?380:Infinity;
    if((treeCheck-=dt)<=0){treeCheck=2;stands=tree();}
    now.tree=stands?treeAt:null;
    if(stands){treeAt.x=(stands.min.x+stands.max.x)/2;treeAt.z=(stands.min.z+stands.max.z)/2;}
    now.settled=sinceLeap>2.5||seeking<SEEK;still.held=held;
    family.tick(Math.min(.1,Math.max(0,dt)),now,still);now.urgent=false;now.settled=true;
    if(!family.on){
      if(seeking>=SEEK||held)return false;
      eye.copy(heldEye);aim.copy(heldAim);return true;
    }
    eye.copy(family.shot.eye);aim.copy(family.shot.aim);return true;
  }
  // Cap only automatic family motion. A hand on the view and a cut take precedence.
  function limit(eye,aim,camera,previous,dt){
    const from=camera.position, step=Math.min(16,Math.max(0,dt)*100);
    let dx=eye.x-from.x,dy=eye.y-from.y,dz=eye.z-from.z;
    const dist=Math.hypot(dx,dy,dz), k=dist>step?step/dist:1;
    dx*=k;dy*=k;dz*=k;
    point.x=from.x+cx;point.y=from.z+cy;
    const clear=wall(point,dx,dz);
    eye.set(from.x+dx*clear,from.y+dy*clear,from.z+dz*clear);
    let ax=previous.x-from.x,ay=previous.y-from.y,az=previous.z-from.z;
    let bx=aim.x-eye.x,by=aim.y-eye.y,bz=aim.z-eye.z;
    const a=Math.hypot(ax,ay,az)||1,b=Math.hypot(bx,by,bz)||1;
    ax/=a;ay/=a;az/=a;bx/=b;by/=b;bz/=b;
    const angle=Math.acos(Math.max(-1,Math.min(1,ax*bx+ay*by+az*bz))), cap=Math.min(4*Math.PI/180,Math.max(0,dt)*40*Math.PI/180);
    // At a steep view the picture turns by the change of heading, more than the angle between the two lines.
    const turned=Math.max(angle,Math.hypot(wrap(Math.atan2(bx,bz)-Math.atan2(ax,az)),Math.asin(by)-Math.asin(ay)));
    if(angle>=Math.PI-1e-6&&angle>cap){
      const n=Math.hypot(ax,az);
      bx=n?-az/n:1;by=0;bz=n?ax/n:0;
      aim.set(eye.x+b*(ax*Math.cos(cap)+bx*Math.sin(cap)),eye.y+b*ay*Math.cos(cap),eye.z+b*(az*Math.cos(cap)+bz*Math.sin(cap)));
    }else if(turned>cap&&angle>1e-6){
      const part=angle*cap/turned, u=Math.sin(angle-part)/Math.sin(angle),v=Math.sin(part)/Math.sin(angle);
      aim.set(eye.x+b*(ax*u+bx*v),eye.y+b*(ay*u+by*v),eye.z+b*(az*u+bz*v));
    }
  }
  return {faceOwner,crown,withDogs,shared,limit,fresh(){seeking=0;}};
}

// Test the ray against his torso and head, including when he is seated. Furniture
// boxes alone cannot tell when his outfit hides a dog's head.
export function ownerBlocks(e,p,h){
  const dx=p.x-e.x,dz=p.z-e.z,d=dx*dx+dz*dz;
  if(!d)return false;
  const t=((h.x-e.x)*dx+(h.z-e.z)*dz)/d;
  if(t<=0||t>=.98)return false;
  const y=e.y+(p.y-e.y)*t;
  return y>Math.max(10,h.y-125)&&y<h.y+14&&
    Math.hypot(e.x+dx*t-h.x,e.z+dz*t-h.z)<24;
}
