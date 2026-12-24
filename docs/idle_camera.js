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
