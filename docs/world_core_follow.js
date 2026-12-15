// Follow the recorded walking centerline. Rest offsets are checked against navigation.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function liftPassenger(p,c,height){
  const l=c.lift;
  return p.x>l.x0+13&&p.x<l.x1-13&&p.z>l.z0+13&&p.z<l.z1-13&&Math.abs(p.y-height)<15;
}
export function liftDogPassenger(p,c,height){
  return liftPassenger(p,c,height)&&p.x>c.lift.x0+30;
}
export function carryPassenger(p,c,before,after){
  return liftPassenger(p,c,before.height)?{...p,y:after.height}:p;
}
export function createCoreFollowers(nav,initial,core){
  const dogs=initial.map(point=>({point:{...point},cursor:0,resting:false,heading:0}));
  let trail=[],still=0;
  function reset(p){
    trail=[{...p}];still=0;
    dogs.forEach(d=>{d.cursor=0;d.resting=false;});
  }
  function reachable(from,to,state){
    const q=nav.move(from,to.x-from.x,to.z-from.z,state);
    return distance(q,to)<1&&Math.abs(q.y-to.y)<12?q:null;
  }
  function update(p,dt,state,yaw){
    if(!trail.length)reset(p);
    const last=trail.at(-1),d=distance(p,last);
    if(d>.15||Math.abs(p.y-last.y)>1){
      trail.push({...p});still=0;
      // A dog that rested beside the path rejoins the last center before advancing.
    }else still+=dt;
    let remaining=0;
    const lag=dogs.map((_,i)=>(i+1)*35);
    const limits=lag.map(()=>trail.length-1);
    if(still<.35){
      let i=trail.length-1;
      for(let k=0;k<dogs.length;k++){
        const wanted=lag[k];
        while(i>0&&remaining<wanted){remaining+=distance(trail[i],trail[i-1]);i--;}
        limits[k]=i;
      }
    }
    // Both dogs share a rear row when the entire row fits. The recorded
    // centerline remains available for doors, stairs and narrow turns.
    function rowAt(index,heading){
      const center=trail[index],right={x:-Math.sin(heading),z:Math.cos(heading)};
      const points=[-1,1].map(side=>({x:center.x+right.x*35*side,z:center.z+right.z*35*side,y:center.y}));
      return points.every(q=>reachable(center,q,state))?points:null;
    }
    let rearIndex=trail.length-1, rearDistance=0;
    while(rearIndex>0&&rearDistance<38){rearDistance+=distance(trail[rearIndex],trail[rearIndex-1]);rearIndex--;}
    const street=p.x< -180&&p.z> -1300&&p.z< -900;
    const facing=Number.isFinite(yaw)?Math.atan2(-Math.cos(yaw),Math.sin(yaw)):
      trail.length>1?Math.atan2(p.z-trail[Math.max(0,trail.length-2)].z,p.x-trail[Math.max(0,trail.length-2)].x):0;
    const movingRow=!street&&rowAt(rearIndex,facing);
    const restCenter={x:p.x-Math.cos(facing)*38,z:p.z-Math.sin(facing)*38,y:p.y};
    // Leave room for both dogs behind the passenger without occupying the door.
    if(core&&liftPassenger(p,core,state.height)){
      const l=core.lift;
      restCenter.x=Math.max(l.x0+35,Math.min(l.x1-14,restCenter.x));
      restCenter.z=Math.max(l.doorZ0+14,Math.min(l.doorZ1-14,restCenter.z));
    }
    const restPoints=[-1,1].map(side=>({x:restCenter.x-Math.sin(facing)*35*side,z:restCenter.z+Math.cos(facing)*35*side,y:p.y}));
    const restRow=!street&&reachable(p,restCenter,state)&&restPoints.every(q=>reachable(restCenter,q,state)&&
      (!core||!liftPassenger(p,core,state.height)||liftDogPassenger(q,core,state.height)));
    dogs.forEach((dog,i)=>{
      let budget=180*Math.min(.1,Math.max(0,dt));
      const moveTo=target=>{
        const dx=target.x-dog.point.x,dz=target.z-dog.point.z,len=Math.hypot(dx,dz);
        if(len<.01)return true;
        const step=Math.min(budget,len),old=dog.point;
        dog.point=nav.move(old,dx*step/len,dz*step/len,state);
        if(distance(old,dog.point)>.01)dog.heading=Math.atan2(dog.point.z-old.z,dog.point.x-old.x);
        budget-=step;
        return distance(dog.point,target)<1;
      };
      if(dog.resting&&still<.35&&dog.cursor<trail.length){
        const center=trail[Math.max(0,dog.cursor-1)];
        if(!moveTo(center))return;
        dog.resting=false;
      }
      const limit=movingRow?rearIndex:limits[i];
      while(dog.cursor<=limit&&dog.cursor<trail.length&&budget>0){
        const center=trail[dog.cursor];
        const row=movingRow&&rowAt(dog.cursor,facing);
        const target=row&&reachable(dog.point,row[i],state)?row[i]:center;
        if(!moveTo(target))break;
        if(row&&target===row[i])dog.heading=facing;
        dog.cursor++;
      }
      if(still>=.35&&restRow&&budget>0&&dog.cursor>=rearIndex){
        const dest=restPoints[i];
        if(reachable(dog.point,dest,state)&&!dogs.some(other=>other!==dog&&distance(other.point,dest)<22)){
          const arrived=moveTo(dest);dog.resting=arrived;
          if(arrived)dog.heading=facing;
          return;
        }
      }
      if(still>=.35&&dog.cursor<=trail.length-1&&movingRow) {
        // Resume the centerline when the rear row cannot be reached safely.
        if(budget>0&&moveTo(trail.at(-1)))dog.cursor=trail.length;
      }
      if(still>=.35&&dog.cursor===trail.length&&budget>0){
        const center=trail.at(-1);
        // Try both sides and fore/aft positions. Reject offsets across walls or steps.
        const street=center.x< -180&&center.z> -1300&&center.z< -900;
        const offsets=street?(i?[[0,30],[25,0],[-25,0],[0,-30]]:[[0,-30],[-25,0],[25,0],[0,30]]):
          i?[[25,0],[0,30],[-25,0],[0,-30]]:[[-25,0],[0,30],[25,0],[0,-30]];
        for(const [dx,dz] of offsets){
          const candidate={x:center.x+dx,z:center.z+dz,y:center.y};
          const dest=reachable(center,candidate,state);
          if(!dest||dogs.some(other=>other!==dog&&distance(other.point,dest)<22))continue;
          if(!reachable(dog.point,dest,state))continue;
          moveTo(dest);dog.resting=distance(dog.point,dest)<1;if(street&&dog.resting)dog.heading=0;break;
        }
      }
    });
    // Retain the previous center for a resting dog to rejoin.
    const trim=Math.max(0,Math.min(...dogs.map(d=>d.cursor))-2);
    if(trim>100){trail.splice(0,trim);dogs.forEach(d=>d.cursor-=trim);}
  }
  return {dogs,update,reset};
}
export function coreCamera(nav,p,yaw,state){
  const back=nav.move(p,-Math.sin(yaw)*240,Math.cos(yaw)*240,state);
  // A short camera arm places the lens inside the avatar. Use eye level there.
  const desired={x:p.x-Math.sin(yaw)*240,z:p.z+Math.cos(yaw)*240};
  if(Math.hypot(back.x-p.x,back.z-p.z)<140 || distance(back,desired)>40)return {eye:true,point:p};
  return {eye:false,point:back};
}

// Eye position follows the rig's actual heading and floor, including the lift.
export function dogEye(point,heading){
  return {x:point.x+Math.cos(heading)*12,y:point.y+30,z:point.z+Math.sin(heading)*12,
    rotationY:-heading-Math.PI/2};
}
export function dogMotion(speed,elapsed,index){
  return speed>1?'walk':(elapsed+index*2.8)%9>6.5?'eat':'stand';
}
