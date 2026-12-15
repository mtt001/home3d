const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const length = route => route.slice(1).reduce((n,p,i)=>n+distance(p,route[i]),0);

// Routes and positions belong to the runtime brain only.
export function createHomeDogJourney({getBrain,getDogs}) {
  let phase='idle', entries=[], brain=null, failures=[];
  function cancel(){
    for(const e of entries){brain?.setGuideRoute?.(e.id,null);brain?.resumeDog?.(e.id);}
    entries=[];brain=null;phase='idle';failures=[];
  }
  function routeTo(e,pose){
    const route=brain.findDogPath(e.id,e.target);
    if(route.length<2 || distance(route.at(-1),e.target)>45)return false;
    e.end=route.at(-1);e.total=length(route);e.travelled=0;e.last={x:pose.x,y:pose.y};e.stall=0;
    brain.pauseDog(e.id);brain.setGuideRoute(e.id,route,e.total);
    return true;
  }
  function fail(e){
    e.done=true;failures.push(e.id);
    brain?.setGuideRoute?.(e.id,null);brain?.resumeDog?.(e.id);
  }
  function start(targets, returning=false){
    cancel();brain=getBrain();phase=returning?'return':'depart';
    for(const dog of getDogs()){
      const pose=brain?.poses.find(p=>p.id===dog.id),target=targets(dog);
      const e={id:dog.id,target,done:false,retries:0};entries.push(e);
      if(!pose||!target){e.done=true;failures.push(e.id);continue;}
      if(distance(pose,target)<=12){e.done=true;continue;}
      if(!routeTo(e,pose))fail(e);
    }
  }
  function update(dt){
    if(phase==='idle')return;
    // Brain clamps its own dt to .5 seconds. Completion uses observed poses.
    const step=Math.min(.5,Math.max(0,Number(dt)||0));
    for(const e of entries){
      if(e.done)continue;
      const pose=brain?.poses.find(p=>p.id===e.id);
      if(!pose){fail(e);continue;}
      if(distance(pose,e.end)<=12){
        e.done=true;brain.setGuideRoute(e.id,null);brain.pauseDog(e.id);continue;
      }
      if(distance(pose,e.last)>.5){e.travelled+=distance(pose,e.last);e.last={x:pose.x,y:pose.y};e.stall=0;}
      else e.stall+=step;
      if(e.stall>3){
        if(e.retries++>=2 || !routeTo(e,pose))fail(e);
      }
    }
    if(phase==='return' && entries.every(e=>e.done)){
      // Keep the final runtime poses available for the caller's handoff.
      phase='returned';
    }
  }
  return {start,update,cancel,get phase(){return phase;},get failures(){return [...failures];},
    get ready(){return phase==='depart'&&entries.every(e=>e.done);},
    get progress(){return entries.length?Math.round(100*entries.reduce((n,e)=>n+(e.done?1:Math.min(.99,(e.travelled||0)/(e.total||1))),0)/entries.length):100;}};

}

export function dogCamera(pose,cx,cy){
  const heading=pose?.heading ?? pose?.angle;
  if(!pose||![pose.x,pose.y,heading].every(Number.isFinite))return null;
  return {x:pose.x-cx,y:30,z:pose.y-cy,yaw:heading+Math.PI/2};
}

// Choose reachable indoor staging positions along the entry wall. Grid endpoints
// can differ from requested points, so check their separation as well.
export function indoorDepartureTargets(point,dogs,brain){
  const targets=new Map(),ends=[];
  for(let i=0;i<dogs.length;i++){
    const dog=dogs[i],y=point.y+(i===0?-30:30),baseX=Math.min(900,point.x-10);
    let chosen=null;
    for(const offset of [0,-12,-24,-36,6]){
      const target={x:Math.min(900,baseX+offset),y};
      const route=brain?.findDogPath(dog.id,target),end=route?.at(-1);
      if(!end||distance(end,target)>25||ends.some(p=>distance(p,end)<30))continue;
      chosen=target;ends.push(end);break;
    }
    targets.set(dog.id,chosen);
  }
  return targets;
}
