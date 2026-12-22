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
export function steerRoute(point, route, {yaw, facing = yaw, speed, maxSpeed = 150, dt}) {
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
  const nextSpeed = ready ? Math.min(speed + 950 * dt, maxSpeed, Math.sqrt(1800 * straight)) : 0;
  return {...turn, speed: nextSpeed, distance: Math.min(straight, nextSpeed * dt)};
}
