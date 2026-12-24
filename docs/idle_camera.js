// Left alone for a minute the camera looks after itself (owner 12/23): it returns to him,
// and looks at a dog for a moment while she is up to something. Any touch hands it back.
export const FOLLOW_AFTER=60;

/** Seconds since the viewer last did something. Moving the mouse over the page does not count. */
export function createQuiet(target=globalThis.window){
  let seconds=0;
  const touched=e=>{if(e?.type!=='pointermove'||e.buttons)seconds=0;};
  for(const name of ['pointerdown','pointermove','wheel','keydown','touchstart','home3d:command'])
    target?.addEventListener?.(name,touched,{capture:true,passive:true});
  return {tick(dt){seconds+=Math.max(0,dt);return seconds;},touched,get seconds(){return seconds;}};
}

/** Lead a turned, slid or zoomed orbit gently back. True while it is still on its way. */
export function settle(orbit,dt){
  const s=orbit.state;
  if(!(s.yaw||s.pitch||s.panX||s.panY)&&s.scale===1)return false;
  s.yaw=Math.atan2(Math.sin(s.yaw),Math.cos(s.yaw));
  const k=Math.exp(-1.7*Math.max(0,dt));
  s.yaw*=k;s.pitch*=k;s.panX*=k;s.panY*=k;s.scale=1+(s.scale-1)*k;
  if(Math.abs(s.yaw)+Math.abs(s.pitch)+Math.abs(s.scale-1)<.012&&Math.abs(s.panX)+Math.abs(s.panY)<1.5)(orbit.letGo||orbit.reset)();
  return true;
}

/** Which dog is up to something? Speeds come from where the dogs are, so every kind of play counts. */
export function createLively(){
  const seen=new Map();
  return function lively(dogs,dt){
    let best=null;
    for(const dog of dogs){
      const d=seen.get(dog.id)||{x:dog.x,y:dog.y,speed:0};
      if(dt>0){
        const v=Math.min(400,Math.hypot(dog.x-d.x,dog.y-d.y)/dt);
        d.speed+=(v-d.speed)*(1-Math.exp(-dt*1.4));
      }
      d.x=dog.x;d.y=dog.y;seen.set(dog.id,d);
      if(d.speed>22&&(!best||d.speed>seen.get(best.id).speed))best=dog;
    }
    return best;
  };
}

export const DOG_SHOT={min:5,max:9,every:26};
/** A short look at the liveliest dog, from one spot in the room that follows her.
 * `rate(eye,dog)` gives the cost of a lens position (plan cm, height z); null means impossible. */
export function createDogShots({rate,radius=165,height=112}){
  const lively=createLively();
  let id=null, time=0, still=0, rest=DOG_SHOT.every, angle=0;
  const eye={x:0,y:0,z:height}, aim={x:0,y:0,z:26}, spot={x:0,y:0,z:height};
  const place=(dog,a,out)=>{out.x=dog.x+Math.sin(a)*radius;out.y=dog.y-Math.cos(a)*radius;out.z=height+(dog.elevation||0)*.5;return out;};
  function end(){id=null;rest=0;}
  return {
    get active(){return id!==null;},
    end(){if(id!==null)end();},
    tick(dt,dogs,allowed){
      const busy=lively(dogs,dt);
      if(id===null){
        rest+=dt;
        if(!allowed||!busy||rest<DOG_SHOT.every)return null;
        let best=Infinity;
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4+.3, cost=rate(place(busy,a,spot),busy);
          if(cost!=null&&cost<best){best=cost;angle=a;}
        }
        if(best>150){rest=DOG_SHOT.every-4;return null;}   // no clear spot: try again shortly
        id=busy.id;time=still=0;
        place(busy,angle,eye);aim.x=busy.x;aim.y=busy.y;aim.z=26+(busy.elevation||0);
        return {eye,aim,dog:busy};
      }
      const dog=dogs.find(d=>d.id===id);
      time+=dt;still=busy?.id===id?0:still+dt;
      if(!allowed||!dog||time>DOG_SHOT.max||time>DOG_SHOT.min&&still>1.5){end();return null;}
      const k=1-Math.exp(-3.2*dt), slow=1-Math.exp(-1.5*dt);
      place(dog,angle,spot);
      for(const c of ['x','y','z'])eye[c]+=(spot[c]-eye[c])*slow;
      aim.x+=(dog.x-aim.x)*k;aim.y+=(dog.y-aim.y)*k;aim.z+=(26+(dog.elevation||0)-aim.z)*k;
      return {eye,aim,dog};
    }
  };
}

/** Overview: him, or the dog that is on the move. Whoever is chosen stays for a while. */
export function createAttention(hold=9){
  const lively=createLively();
  let id=null, time=hold;
  return function choose(dogs,dt,ownerBusy){
    const busy=lively(dogs,dt);
    time+=dt;
    const next=ownerBusy?null:busy?.id??null;
    if(next!==id&&time>=hold){id=next;time=0;}
    return id===null?null:dogs.find(d=>d.id===id)??null;
  };
}

// The dogs' small things (owner 12/24: 「讓user有精彩畫面可先看看」) are too small to read from where the camera follows
// him: now and then, one short close shot from in front of her, with him behind her when it can be.
export const CLOSE={min:4,max:6,rest:70,near:150,far:220,low:35,high:70};
const READ=['gaze','lick','yawn','stretch','backStretch'];
const CHARM=[...READ,'scratch','shake','belly','sniff'];
const LOW={stretch:22,backStretch:24,sniff:16,belly:14};
// His own moments: what he does with his hands or his body is not to be cut away from.
const KEY_SCENES=['eat','feed','bowls','cook','brew','wash','fridge','laundry','takein','bed','brush','shower','stretch','taichi'];
// `night`: 21:00–06:00, the dogs' own hours — no close shot at all.
/** May the camera leave him for a moment? `opening`: the ball game on a page just opened has had its first return. */
export function closeAllowed(s){
  if(!s.auto||s.night||s.steered||s.walking||s.busyHands||s.exercising||s.guiding||s.outing||s.stillOpening)return false;
  if(KEY_SCENES.includes(s.scene))return false;
  return s.opening?s.quiet>=OPEN_QUIET:s.quiet>=FOLLOW_AFTER;
}
export const OPEN_QUIET=8;          // s without a touch before the opening's one close shot

/** The dog that has just come back to him after going off (the ball brought home), else null.
 * dog_games says nothing of its own when that happens, so it is read off the floor. */
export function createReturn(far=120,near=75){
  const away=new Set();
  return (dogs,owner)=>{
    for(const dog of dogs){
      const d=Math.hypot(dog.x-owner.x,dog.y-owner.y);
      if(d>far)away.add(dog.id);
      else if(d<near&&away.delete(dog.id))return dog;
    }
    return null;
  };
}

/** Where her face is, plan cm (z: height). */
export function dogFace(dog,out={}){
  out.x=dog.x+Math.cos(dog.heading||0)*22;out.y=dog.y+Math.sin(dog.heading||0)*22;
  out.z=(LOW[dog.activity]??36)+(dog.elevation||0);
  return out;
}
// Does the straight line from a to b (scene x, height, z) pass through the box, or end inside it?
function crosses(box,ax,ay,az,bx,by,bz){
  const {min,max}=box;
  let t0=0,t1=1;
  for(let axis=0;axis<3;axis++){
    const a=axis===0?ax:axis===1?ay:az, d=(axis===0?bx:axis===1?by:bz)-a;
    const lo=axis===0?min.x:axis===1?min.y:min.z, hi=axis===0?max.x:axis===1?max.y:max.z;
    if(!d){if(a<lo||a>hi)return false;continue;}
    const u=(lo-a)/d,v=(hi-a)/d;
    t0=Math.max(t0,Math.min(u,v));t1=Math.min(t1,Math.max(u,v));
    if(t0>t1)return false;
  }
  return true;
}
// How near the plan line from a to b passes to p, short of b.
function passes(ax,ay,bx,by,p){
  const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(.9,((p.x-ax)*dx+(p.y-ay)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(ax+dx*t-p.x,ay+dy*t-p.y);
}

/** `clear(x,y,dx,dy)`: how much of that plan line the walls leave (1: all); `inside(x,y)`: in a room;
 * `solids()`: boxes of the furniture, scene coordinates (plan minus cx, cy). */
export function createCloseShots({clear,inside,solids,cx=0,cy=0}){
  const eye={x:0,y:0,z:0},aim={x:0,y:0,z:0},face={x:0,y:0,z:0},spot={x:0,y:0,z:0},shot={eye,aim,dog:null};
  const seen=new Map();
  let id=null,time=0,hidden=0,since=CLOSE.rest,at=null,opened=false,again=0;
  // Is her face in plain sight from `from`, and is that a place a lens can be?
  function sees(from,to,dog,dogs,owner,boxes){
    if(!inside(from.x,from.y)||clear(to.x,to.y,from.x-to.x,from.y-to.y)<1)return false;
    const ax=from.x-cx,az=from.y-cy,bx=to.x-cx,bz=to.y-cy;
    for(const box of boxes){
      if(ax>box.min.x-12&&ax<box.max.x+12&&az>box.min.z-12&&az<box.max.z+12&&from.z<box.max.y+12&&from.z>box.min.y-12)return false;
      if(crosses(box,ax,from.z,az,bx,to.z,bz))return false;
    }
    if(owner&&passes(from.x,from.y,to.x,to.y,owner)<24)return false;
    for(const other of dogs)if(other.id!==dog.id&&passes(from.x,from.y,to.x,to.y,other)<22&&from.z<75)return false;
    return true;
  }
  function find(dog,dogs,owner,lens,boxes){
    dogFace(dog,face);
    let best=Infinity;
    for(const turn of [0,.4,-.4,.75,-.75,1.05,-1.05])for(const far of [165,190,215,152])for(const high of [48,66,70]){
      const a=(dog.heading||0)+turn;
      spot.x=face.x+Math.cos(a)*far;spot.y=face.y+Math.sin(a)*far;spot.z=high+(dog.elevation||0);
      if(!sees(spot,face,dog,dogs,owner,boxes))continue;
      // The lens eases there in a straight line: not across the whole flat, not through him,
      // not through a piece of furniture on the way.
      if(lens&&Math.hypot(spot.x-lens.x,spot.y-lens.y)>400)continue;
      if(owner&&lens&&passes(spot.x,spot.y,lens.x,lens.y,owner)<45)continue;
      if(lens?.z!=null&&boxes.some(box=>crosses(box,lens.x-cx,lens.z,lens.y-cy,spot.x-cx,spot.z,spot.y-cy)))continue;
      let cost=Math.abs(turn)*30+Math.abs(far-165)*.3;
      if(owner){
        // Him behind her: the same way from the lens, and farther off.
        const ox=owner.x-spot.x,oy=owner.y-spot.y,fx=face.x-spot.x,fy=face.y-spot.y,d=Math.hypot(ox,oy)||1;
        const off=Math.acos(Math.max(-1,Math.min(1,(ox*fx+oy*fy)/(d*(Math.hypot(fx,fy)||1)))));
        cost+=d>far+30&&off<.7?off*40:45;
      }
      // Rather not a way there that goes through a wall: the glide would have to go over it.
      if(lens&&clear(lens.x,lens.y,spot.x-lens.x,spot.y-lens.y)<1)cost+=60;
      if(cost<best){best=cost;eye.x=spot.x;eye.y=spot.y;eye.z=spot.z;}
    }
    return best<Infinity;
  }
  // Which dog has just begun something worth a look?
  // Resting dogs seldom do the small things alone, so after twice the wait anything charming will do.
  function begun(dogs,dry){
    let best=null;
    for(const dog of dogs){
      // Looking up begins with the turn to him: the face is worth seeing once that is done.
      const kind=dog.consider?'tilt':CHARM.includes(dog.activity)&&!(dog.activity==='gaze'&&dog.actionTime<1.2)?dog.activity:'';
      const was=seen.get(dog.id);seen.set(dog.id,kind);
      if(!kind||kind===was)continue;
      const other=dogs.find(d=>d.id!==dog.id);
      const together=other&&(other.consider||CHARM.includes(other.activity))&&Math.hypot(other.x-dog.x,other.y-dog.y)<130;
      if(kind==='tilt'||READ.includes(kind)||together||dry)best??=dog;
    }
    return best;
  }
  const end=()=>{id=null;shot.dog=null;since=0;};
  return {
    get active(){return id!==null;},
    end(){if(id!==null)end();},
    /** `give`: this dog now, whatever she does (the opening's return); `lens`: where the camera is, plan cm. */
    tick(dt,dogs,{allowed,owner,lens,give}={}){
      since+=dt;
      const fresh=begun(dogs,since>=CLOSE.rest*2);
      if(id===null){
        // Once she has run off after the next throw, the moment is over.
        const near=give&&(!owner||Math.hypot(give.x-owner.x,give.y-owner.y)<=90);
        const gift=near&&!opened&&(again-=dt)<=0?give:null;
        const dog=gift??(since>=CLOSE.rest?fresh:null);
        if(!allowed||!dog)return null;
        if(!find(dog,dogs,owner,lens,solids())){if(gift)again=.5;return null;}
        if(dog===give)opened=true;                 // the opening has one
        id=dog.id;time=hidden=0;at={x:dog.x,y:dog.y};shot.dog=dog;
        dogFace(dog,aim);
        return shot;
      }
      const dog=dogs.find(d=>d.id===id);
      time+=dt;
      if(!allowed||!dog||time>CLOSE.max||Math.hypot(dog.x-at.x,dog.y-at.y)>45||time>=CLOSE.min&&!dog.consider&&!READ.includes(dog.activity)){end();return null;}
      dogFace(dog,face);
      hidden=sees(eye,face,dog,dogs,owner,solids())?0:hidden+dt;
      if(hidden>.3){end();return null;}
      const k=1-Math.exp(-3*dt);
      aim.x+=(face.x-aim.x)*k;aim.y+=(face.y-aim.y)*k;aim.z+=(face.z-aim.z)*k;
      shot.dog=dog;
      return shot;
    }
  };
}
