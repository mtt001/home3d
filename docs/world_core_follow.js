// Follow the recorded walking centerline. Rest offsets are checked against navigation.
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export function liftPassenger(p,c,height){
  const l=c.lift;
  return p.x>l.x0+13&&p.x<l.x1-13&&p.z>l.z0+13&&p.z<l.z1-13&&Math.abs(p.y-height)<15;
}
export function carryPassenger(p,c,before,after){
  return liftPassenger(p,c,before.height)?{...p,y:after.height}:p;
}
export function createCoreFollowers(nav,initial){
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
  function update(p,dt,state){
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
      if(dog.resting&&dog.cursor<trail.length){
        const center=trail[Math.max(0,dog.cursor-1)];
        if(!moveTo(center))return;
        dog.resting=false;
      }
      while(dog.cursor<=limits[i]&&dog.cursor<trail.length&&budget>0){
        if(!moveTo(trail[dog.cursor]))break;
        dog.cursor++;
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
