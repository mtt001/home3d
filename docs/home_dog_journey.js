const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const length = route => route.slice(1).reduce((n,p,i)=>n+distance(p,route[i]),0);

// Routes and positions belong to the runtime brain only.
export function createHomeDogJourney({getBrain,getDogs}) {
  let phase='idle', entries=[], brain=null, elapsed=0;
  function cancel(){
    for(const e of entries){brain?.setGuideRoute?.(e.id,null);brain?.resumeDog?.(e.id);}
    entries=[];brain=null;phase='idle';elapsed=0;
  }
  function start(targets, returning=false){
    cancel(); brain=getBrain(); const dogs=getDogs();
    phase=returning?'return':'depart';
    if(!brain) return;
    for(const dog of dogs){
      const pose=brain.poses.find(p=>p.id===dog.id), target=targets(dog);
      if(!pose||!target) continue;
      const route=brain.findDogPath(dog.id,target);
      // The brain snaps goals to its nearest reachable grid cell.
      if(route.length<2 || distance(route.at(-1),target)>65) continue;
      const total=length(route);
      brain.pauseDog(dog.id);brain.setGuideRoute(dog.id,route,0);
      entries.push({id:dog.id,total,done:false});
    }
  }
  function update(dt){
    if(phase==='idle')return;
    const step=Math.min(.25,Math.max(0,dt));elapsed+=step;
    for(const e of entries){
      if(e.done)continue;
      e.progress=Math.min(e.total,(e.progress||0)+75*step);
      brain?.setGuideProgress(e.id,e.progress);
      if(e.progress>=e.total){e.done=true;brain?.setGuideRoute(e.id,null);brain?.pauseDog(e.id);}
    }
    if(phase==='return' && entries.every(e=>e.done)){cancel();return;}
    // A bounded fallback keeps the door usable even with an unreachable layout.
    if(elapsed>45){for(const e of entries)e.done=true;if(phase==='return')cancel();}
  }
  return {start,update,cancel,get phase(){return phase;},get ready(){return phase==='depart'&&entries.every(e=>e.done);},
    get progress(){return entries.length?Math.round(100*entries.reduce((n,e)=>n+(e.done?1:(e.progress||0)/(e.total||1)),0)/entries.length):100;}};
}

export function dogCamera(pose,cx,cy){
  if(!pose||![pose.x,pose.y,pose.heading].every(Number.isFinite))return null;
  return {x:pose.x-cx,y:30,z:pose.y-cy,yaw:pose.heading+Math.PI/2};
}
