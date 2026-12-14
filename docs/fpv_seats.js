// Seat poses follow the explicit furniture geometry in index.html.
const SEATS = new Set(['chair', 'woodchair', 'foldchair', 'armchair', 'sofa', 'daybed', 'bed', 'futon']);

export function isSeatFurniture(item) {
  return !!item && item.visible !== false && item.hidden !== true && SEATS.has(item.category) &&
    Number.isFinite(item.x) && Number.isFinite(item.y) && Number(item.w) > 0 && Number(item.d) > 0;
}

export function seatPose(item, originX = 0, originY = 0, from = null) {
  if (!isSeatFurniture(item)) return null;
  const a = Number(item.angle) || 0, w = Number(item.w), d = Number(item.d);
  let lx = 0, lz = 0, localYaw = 0; // Chairs face local -Z; their backs are +Z.
  let seatHeight = 46;
  switch (item.category) {
    case 'chair': seatHeight = Math.min(46, Number(item.h) * .5); break;
    case 'woodchair': seatHeight = 50.5; break;
    case 'foldchair': seatHeight = 53.5; break;
    case 'armchair': seatHeight = 47; break;
    case 'sofa': {
      seatHeight = Number(item.h) * .5; localYaw = Math.PI; lz = d * .08; // back at -Z
      const localFromX = from ? Math.cos(a)*(from.x-Number(item.x)) + Math.sin(a)*(from.y-Number(item.y)) : 0;
      lx = Math.max(-w/2 + 30, Math.min(w/2 - 30, localFromX));
      break;
    }
    case 'daybed': {
      seatHeight = 36;
      const localFromX = from ? Math.cos(a)*(from.x-Number(item.x)) + Math.sin(a)*(from.y-Number(item.y)) : 0;
      const localFromZ = from ? -Math.sin(a)*(from.x-Number(item.x)) + Math.cos(a)*(from.y-Number(item.y)) : 0;
      if (localFromZ > d/2) {
        lx = -w * .18; lz = d/2 - 20; localYaw = Math.PI; // enter from foot, face +Z
      } else {
        lx = (localFromX < 0 ? -1 : 1) * (w/2 - 20);
        lz = Math.max(-d/2 + 30, Math.min(d/2 - 30, localFromZ));
        localYaw = -Math.PI/2; // open long side, face -X
      }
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
  return { x:rootX, y:rootY, yaw, height, seatOffset:height - 40, worldX:rootX-originX, worldZ:rootY-originY };
}
