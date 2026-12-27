// Seat poses follow the explicit furniture geometry in index.html.
const SEATS = new Set(['chair', 'woodchair', 'foldchair', 'armchair', 'sofa', 'daybed', 'bed', 'futon']);

export function isSeatFurniture(item) {
  return !!item && item.visible !== false && item.hidden !== true && SEATS.has(item.category) &&
    Number.isFinite(item.x) && Number.isFinite(item.y) && Number(item.w) > 0 && Number(item.d) > 0;
}

export function seatPose(item, originX = 0, originY = 0, from = null) {
  if (!isSeatFurniture(item)) return null;
  const a = Number(item.angle) || 0, w = Number(item.w), d = Number(item.d);
  let lx = 0, lz = 0, localYaw = 0; // Poses face local -Z unless a case turns them.
  let seatHeight = 46, arms = null;
  switch (item.category) {
    // The drawn plain chair has its back at local -Z, and its seat top 3 cm over half height.
    case 'chair': seatHeight = Math.min(46, Number(item.h) * .5) + 3; localYaw = Math.PI; break;
    case 'woodchair': seatHeight = 50.5; break;
    case 'foldchair': seatHeight = 53.5; break;
    case 'armchair': seatHeight = 47; arms = { half: w / 2 - 3, top: 64.5 }; break; // arm rests are 5 x 4 cm boards, top at 64 cm (index.html)
    case 'sofa': {
      seatHeight = Number(item.h) * .5; localYaw = Math.PI; lz = d * .08; // back at -Z
      const localFromX = from ? Math.cos(a)*(from.x-Number(item.x)) + Math.sin(a)*(from.y-Number(item.y)) : 0;
      lx = Math.max(-w/2 + 30, Math.min(w/2 - 30, localFromX));
      break;
    }
    case 'daybed': {
      seatHeight = 41;
      const fromX=from ? Math.cos(a)*(from.x-Number(item.x)) + Math.sin(a)*(from.y-Number(item.y)) : 0;
      const localFromZ = from ? -Math.sin(a)*(from.x-Number(item.x)) + Math.cos(a)*(from.y-Number(item.y)) : 0;
      if(from && localFromZ>d/2+10 && Math.abs(fromX)<w/2+90){
        // The open foot of the daybed can also be approached from its end.
        lx=Math.max(-w/2+25,Math.min(w/2-25,fromX));
        lz=d/2-20; localYaw=Math.PI; break;
      }
      lx = -w/2 + 20;
      lz = Math.max(-d/2 + 35, Math.min(d/2 - 58, localFromZ));
      localYaw = -Math.PI/2; // open long side, face -X
      break;
    }
    case 'bed': case 'futon':
      seatHeight = item.category === 'bed' ? Number(item.h) * .7 : Number(item.h);
      // Sit 20 cm inside the nearer long edge, facing out from the mattress.
      const localFromX = from ? Math.cos(a)*(from.x-Number(item.x)) + Math.sin(a)*(from.y-Number(item.y)) : 0;
      lx = (localFromX < 0 ? -1 : 1) * (w/2-20);
      const localFromZ = from ? -Math.sin(a)*(from.x-Number(item.x)) + Math.cos(a)*(from.y-Number(item.y)) : 0;
      lz = Math.max(-d/2 + 30, Math.min(d/2 - 30, localFromZ));
      localYaw = lx < 0 ? -Math.PI/2 : Math.PI/2;
      break;
  }
  const x = Number(item.x) + Math.cos(a) * lx - Math.sin(a) * lz;
  const y = Number(item.y) + Math.sin(a) * lx + Math.cos(a) * lz;
  const yaw = localYaw + a;
  // The computed position is the seated hip point; the GLB hip sits 20 cm behind its root.
  const rootX = x + 20 * Math.sin(yaw), rootY = y - 20 * Math.cos(yaw);
  const height = (Number(item.elev) || 0) + seatHeight;
  return { x:rootX, y:rootY, yaw, height, seatOffset:height - 40, arms: arms && { half: arms.half, top: (Number(item.elev) || 0) + arms.top }, worldX:rootX-originX, worldZ:rootY-originY };
}

// The nearest open floor in front of a seat at `x,y`, or null. Never behind it: there may be a wall.
export function standBeside(free,{x,y,yaw}){
  for(let r=0;r<=140;r+=10)for(const turn of [0,.4,-.4,.8,-.8,1.2,-1.2,1.6,-1.6]){
    const p={x:x+Math.sin(yaw+turn)*r,y:y-Math.cos(yaw+turn)*r};
    if(free(p.x,p.y))return p;
  }
  return null;
}

// Put the standing hips just in front of the seat before transferring.
export function seatStandingPoint(nav, seat) {
  if (!nav?.free || !seat) return null;
  const front={x:seat.x+Math.sin(seat.yaw)*28,y:seat.y-Math.cos(seat.yaw)*28,yaw:seat.yaw};
  return standBeside((x,y)=>nav.free(x,y),front);
}

// Pick the sofa facing this screen, keeping the hips inside the cushion.
export function tvSeat(items,screen){
  let best=null,score=Infinity;
  for(const item of items||[]){
    if(!['daybed','sofa'].includes(item.category))continue;
    // The screen centre can face a fold chair beside the bed. Prefer the
    // middle cushion so the knees clear the end bolster and nearby furniture.
    const pose=seatPose(item,0,0,item);
    if(!pose)continue;
    const dx=pose.x-screen.x,dz=pose.y-screen.y,d=Math.hypot(dx,dz);
    if(d<90||d>290||dx*screen.nx+dz*screen.ny<.75*d)continue;
    if(-dx*Math.sin(pose.yaw)+dz*Math.cos(pose.yaw)<.7*d)continue;
    if(d<score){score=d;best={...pose,id:item.id};}
  }
  return best;
}
