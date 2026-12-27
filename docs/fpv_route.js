// Consume centimetres from FPV's waypoint queue without skipping corners.
export function consumeRoute(point, route, distance) {
  let remaining=Math.max(0,distance);
  while(remaining>0&&route.length){
    const next=route[0],dx=next.x-point.x,dy=next.y-point.y,d=Math.hypot(dx,dy);
    if(d<=remaining+.01){point=route.shift();remaining-=d;}
    else{point={x:point.x+dx/d*remaining,y:point.y+dy/d*remaining};remaining=0;}
  }
  return point;
}

// A dog that will not get up (eating, nowhere to go): take the way round it.
// Edits the live queue in place, once per dog; the last point never moves, and
// if no clean bend clears the dog the way is left as it was.
export function goRound(point, route, dog, free) {
  if(!dog||!route.length||(route.round??=new Set()).has(dog.id))return false;
  route.round.add(dog.id);
  const c=Math.cos(dog.heading),s=Math.sin(dog.heading);
  const gap=p=>{const t=limit((p.x-dog.x)*c+(p.y-dog.y)*s,19);return Math.hypot(p.x-dog.x-t*c,p.y-dog.y-t*s);};
  const dense=[point];
  for(const next of route){
    const last=dense.at(-1),n=Math.max(1,Math.ceil(Math.hypot(next.x-last.x,next.y-last.y)/4));
    for(let i=1;i<n;i++)dense.push({x:last.x+(next.x-last.x)*i/n,y:last.y+(next.y-last.y)*i/n});
    dense.push(next);
  }
  const first=dense.findIndex(p=>gap(p)<30);
  if(first<0)return false;
  const last=dense.findLastIndex(p=>gap(p)<30),mid=dense[(first+last)>>1];
  const line=(a,b,clear)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/4)),out=[];
    for(let i=1;i<=n;i++){
      const p={x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n};
      // Leaving a spot that is already close is fine, closing in on the dog is not.
      if(!free(p.x,p.y)||gap(p)<Math.min(clear,gap(a)+i*.5,gap(b)+(n-i)*4))return null;
      out.push(p);
    }
    return out;
  };
  // Widest first: room to spare, else just clear of the fur.
  for(const clear of [30,23])for(const run of [40,64,24]){
    const i0=Math.max(0,first-run/4),i1=Math.min(dense.length-1,last+run/4),a=dense[i0],b=dense[i1];
    const l=Math.hypot(b.x-a.x,b.y-a.y)||1,nx=(a.y-b.y)/l,ny=(b.x-a.x)/l;
    const lean=(mid.x-dog.x)*nx+(mid.y-dog.y)*ny>=0?1:-1;
    for(const side of [lean,-lean])for(let out=clear;out<=clear+36;out+=6){
      const via={x:dog.x+nx*side*out,y:dog.y+ny*side*out};
      const one=line(a,via,clear),two=one&&line(via,b,clear);
      if(!two)continue;
      route.splice(0,route.length,...dense.slice(1,i0+1),...one,...two,...dense.slice(i1+1));
      return true;
    }
  }
  return false;
}

// Plan yaw: +X is right, -Y is forward. Use the direction of the unobstructed
// leg, not the final tap: a doorway can be behind the owner's shoulder.
const difference = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const limit = (v, n) => Math.max(-n, Math.min(n, v));

/** Aim the controller and the visible torso independently. The rig already
 * smooths yaw, so use its actual facing to decide when to lift the first foot.
 * No animation timer: coasting into a straight segment needs no pause. */
export function turnTo(yaw, facing, goal, dt) {
  const delta = difference(goal, yaw);
  const gap = difference(goal, facing);
  const camera = yaw + limit(delta * (1 - Math.exp(-dt * 10)), dt * 4.5);
  return { yaw: camera, bodyYaw: facing + limit(gap, .56), gap: Math.abs(gap) };
}

/**
 * Third person only. Preserve a camera-relative stick, but give the visible
 * feet time to turn. Read the legal direction before beginning a step: a
 * diagonal stick can slide straight along the side of a cabinet. The caller
 * still resolves collisions on the actual, eased displacement.
 */
export function steerManual(nav, point, {x,y,driveX,driveY,facing,dt}) {
  const reach=Math.max(1,150*dt);
  const next=nav.move?.(point,x*reach,y*reach);
  if(!next)return null;
  const dx=next.x-point.x, dy=next.y-point.y;
  const blocked=Math.hypot(dx,dy)<.001;
  const heading=blocked?Math.atan2(x,-y):Math.atan2(dx,-dy);
  const gap=difference(heading,facing);
  const pace=Math.hypot(driveX,driveY);
  // Finish the old stride while braking, even on an immediate reversal.
  if(Math.abs(gap)>.40&&pace>0) {
    const brake=Math.max(0,1-13*dt/pace);
    return {x:driveX*brake,y:driveY*brake,bodyYaw:facing};
  }
  // The rig's planted turn owns the feet. Ease forward only after the
  // hips catch up; small corrections keep full speed through an arc.
  const ramp=Math.max(0,Math.min(1,(.40-Math.abs(gap))/.22));
  const ease=1-Math.exp(-12*dt);
  const weight=ramp*ramp*(3-2*ramp)/reach;
  return { x:driveX+(dx*weight-driveX)*ease, y:driveY+(dy*weight-driveY)*ease,
    bodyYaw:facing+limit(gap,.48) };
}

/** Heading of the path `reach` cm further on, so the eyes can go round a corner first. */
export function headingAhead(point, route, reach = 45) {
  let last = point, gone = 0;
  for (const next of route) {
    const dx = next.x - last.x, dy = next.y - last.y, length = Math.hypot(dx, dy);
    if (length < 1e-6) continue;
    gone += length; last = next;
    if (gone >= reach) return Math.atan2(dx, -dy);
  }
  return null;
}

/** Plan the next stride without consuming the route. The caller can still
 * shorten this stride to wait behind the guide dog. Distances in cm. */
export function steerRoute(point, route, {yaw, facing = yaw, speed, maxSpeed = 150, dt, brakeAtEnd = false}) {
  let last = point, heading, straight = 0;
  // Segments are sampled every 4 cm on floor paths, but map paths can have
  // metre-long legs. Look ahead in centimetres, independent of sample count.
  for (const next of route) {
    const dx = next.x - last.x, dy = next.y - last.y, length = Math.hypot(dx, dy);
    if (length < 1e-6) continue;
    const angle = Math.atan2(dx, -dy);
    if (heading === undefined) heading = angle;
    if (Math.abs(difference(angle, heading)) > .29) break;
    straight += length;
    last = next;
    if (straight >= 30) break;
  }
  // A tap at the current location, or a repeated waypoint, still has to be
  // drained by consumeRoute. Never manufacture a northward turn for it.
  if (heading === undefined) return {yaw, bodyYaw:facing, speed:0, distance:.001};
  const turn = turnTo(yaw, facing, heading, dt);
  // Decelerate into sharp corners and never spend the remainder on the next
  // leg before turning. Keep a little tolerance for a gently winding path.
  const ready = turn.gap <= (speed > 0 ? .31 : .17);
  // An ordinary floor destination needs a full final step to slow down.
  // Leave the pace of guided walks and corner handling to their own clocks.
  let endLimit = Infinity;
  if (brakeAtEnd) {
    let p = point, remaining = 0;
    for (const q of route) {
      remaining += Math.hypot(q.x - p.x, q.y - p.y);
      p = q;
      if (remaining > 60) break;
    }
    if (remaining <= 60) endLimit = Math.sqrt(2 * 215 * remaining);
  }
  const nextSpeed = ready ? Math.min(speed + 950 * dt, maxSpeed, Math.sqrt(1800 * straight), endLimit) : 0;
  return {...turn, speed: nextSpeed, distance: Math.min(straight, nextSpeed * dt)};
}
