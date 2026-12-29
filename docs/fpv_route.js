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
      rounded.add(route); // Preserve the dog clearance of this detour.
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

// Round only ordinary floor routes. Keep the original corner when the same
// navigation clearance used by the path finder cannot admit the curve.
const rounded = new WeakSet();
const sweepEnd = {x:0,y:0};
function roundFloorRoute(start, route, nav, preserve) {
  if (rounded.has(route)) return;
  rounded.add(route);
  if (preserve || route.length < 3) return;
  const vertices = [start];
  for (let i = 0; i < route.length; i++) {
    const a = vertices.at(-1), b = route[i], c = route[i + 1];
    if (c) {
      const u = Math.atan2(b.y-a.y,b.x-a.x), v = Math.atan2(c.y-b.y,c.x-b.x);
      if (Math.abs(difference(v,u)) < .035) continue;
    }
    vertices.push(b);
  }
  if (vertices.length < 3) return;
  const out = [];
  let last = start;
  function line(a,b) {
    const n = Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/4));
    for(let j=1;j<=n;j++) out.push({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n});
  }
  function clear(a,b) {
    if (nav.clearsFurniture?.(a,b) === false) return false;
    const n = Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/2));
    for(let j=0;j<=n;j++) if(!nav.free(a.x+(b.x-a.x)*j/n,a.y+(b.y-a.y)*j/n)) return false;
    return true;
  }
  for(let i=1;i<vertices.length-1;i++) {
    const a=vertices[i-1],b=vertices[i],c=vertices[i+1];
    const ab=Math.hypot(b.x-a.x,b.y-a.y),bc=Math.hypot(c.x-b.x,c.y-b.y);
    let trim=Math.min(55,ab*.42,bc*.42),curve=null;
    const angle=Math.abs(difference(Math.atan2(c.y-b.y,c.x-b.x),Math.atan2(b.y-a.y,b.x-a.x)));
    if(angle < 2.2 && trim > 4) for(;trim>4;trim*=.7) {
      const from={x:b.x+(a.x-b.x)*trim/ab,y:b.y+(a.y-b.y)*trim/ab};
      const to={x:b.x+(c.x-b.x)*trim/bc,y:b.y+(c.y-b.y)*trim/bc};
      const points=[from], n=Math.ceil(trim/2);
      for(let j=1;j<=n;j++){
        const t=j/n,s=1-t;
        points.push({x:s*s*from.x+2*s*t*b.x+t*t*to.x,y:s*s*from.y+2*s*t*b.y+t*t*to.y});
      }
      if(clear(last,from)&&points.every((p,k)=>!k||clear(points[k-1],p))) {curve=points;break;}
    }
    if(curve){line(last,curve[0]);out.push(...curve.slice(1));last=curve.at(-1);}
    else {line(last,b);last=b;}
  }
  line(last,vertices.at(-1));
  // Even shallow vertices removed above can be essential at a wall.
  let previous=start;
  for(const p of out){if(!clear(previous,p))return;previous=p;}
  route.splice(0,route.length,...out);
}

function steerFloor(point,route,opts) {
  const {yaw,facing=yaw,speed,maxSpeed=150,dt,brakeAtEnd,nav}=opts;
  roundFloorRoute(point,route,nav,opts.preservePath);
  let first;
  for(let i=0;i<route.length;i++)if(Math.hypot(route[i].x-point.x,route[i].y-point.y)>1e-6){first=route[i];break;}
  if(!first)return {yaw,bodyYaw:facing,speed:0,distance:.001};
  let last=point, ahead=first, walked=0,remaining=0,hard=Infinity;
  let previousAngle=NaN, bend=0;
  for(const p of route){
    const dx=p.x-last.x,dy=p.y-last.y,len=Math.hypot(dx,dy);
    if(len>1e-6){
      if(walked<16)ahead=p;
      const angle=Math.atan2(dx,-dy);
      if(Number.isFinite(previousAngle)){
        const change=Math.abs(difference(angle,previousAngle));
        if(change>.65&&hard===Infinity)hard=walked;
        if(walked<65)bend+=change;
      }
      previousAngle=angle;
      walked+=len;
    }
    remaining+=len;last=p;
    if(walked>90)break;
  }
  const heading=Math.atan2(ahead.x-point.x,point.y-ahead.y);
  const turn=turnTo(yaw,facing,heading,dt);
  // Begin the weight transfer during the turn. A reversal still needs a
  // planted pivot, and a sharp unrounded corner retains its stopping limit.
  const ready=turn.gap<1.95 || (opts.preservePath&&speed>0);
  // Brake ahead of curvature, including already-smoothed Life approaches.
  const curveSpeed=150-65*Math.min(1,Math.max(0,(bend-.12)/.7));
  const pace=Math.min(curveSpeed,Math.max(80,150-65*Math.max(0,turn.gap-.3)));
  const endLimit=brakeAtEnd&&remaining<=60?Math.sqrt(2*215*remaining):Infinity;
  // Life approaches already contain a sampled, clearance-checked curve.
  // A short change of tangent on that curve is not a stopping point.
  const cornerLimit=Number.isFinite(hard)
    ? (opts.preservePath ? Math.max(85,Math.sqrt(1800*hard)) : Math.sqrt(1800*hard))
    : Infinity;
  // Keep the slower pace until the torso has followed the feet through the bend.
  const accel=speed>=85 ? (turn.gap>.08 ? 0 : 90) : (turn.gap>.08 ? 120 : 340);
  const nextSpeed=ready?Math.min(speed+accel*dt,maxSpeed,pace,endLimit,cornerLimit):0;
  let distance=nextSpeed*dt*(opts.stride??1);
  // consumeRoute can cross a sample in one frame. Check the actual chord
  // too, since a thin rotated obstacle can lie between two clear legs.
  let left=distance,x=point.x,y=point.y,crossed=false;
  for(const p of route){
    const d=Math.hypot(p.x-x,p.y-y);
    if(d>=left){if(d){x+=(p.x-x)*left/d;y+=(p.y-y)*left/d;}break;}
    left-=d;x=p.x;y=p.y;crossed=true;
  }
  if(crossed){
    sweepEnd.x=x;sweepEnd.y=y;
    let clear=nav.clearsFurniture?.(point,sweepEnd)!==false;
    for(let j=1,n=Math.max(1,Math.ceil(distance));clear&&j<=n;j++)
      clear=nav.free(point.x+(x-point.x)*j/n,point.y+(y-point.y)*j/n);
    if(!clear){
      const floor=Math.min(distance,Math.hypot(first.x-point.x,first.y-point.y));
      // A chord can clear again beyond a tiny waypoint. Retain the longest
      // swept-clear advance rather than stopping on that waypoint.
      let trial=distance-.25;
      for(;trial>floor;trial-=.25){
        let rest=trial,tx=point.x,ty=point.y;
        for(const p of route){
          const d=Math.hypot(p.x-tx,p.y-ty);
          if(d>=rest){if(d){tx+=(p.x-tx)*rest/d;ty+=(p.y-ty)*rest/d;}break;}
          rest-=d;tx=p.x;ty=p.y;
        }
        sweepEnd.x=tx;sweepEnd.y=ty;
        let ok=nav.clearsFurniture?.(point,sweepEnd)!==false;
        for(let j=1,n=Math.max(1,Math.ceil(trial));ok&&j<=n;j++)
          ok=nav.free(point.x+(tx-point.x)*j/n,point.y+(ty-point.y)*j/n);
        if(ok)break;
      }
      distance=Math.max(floor,trial);
    }
  }
  return {...turn,speed:nextSpeed,distance,strideHandled:true};
}

/** Plan the next stride without consuming the route. The caller can still
 * shorten this stride to wait behind the guide dog. Distances in cm. */
export function steerRoute(point, route, options) {
  if(options.nav)return steerFloor(point,route,options);
  const {yaw, facing = yaw, speed, maxSpeed = 150, dt, brakeAtEnd = false}=options;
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

export const floorStrideSupported=true;
