// The gate and crossing are in the building plan's centimetres.
export function createStreetLink(core) {
  const gateX=core.outdoor.streetX, gateZ=core.outdoor.gateZ;
  const exitX=gateX-130, grade=core.lobby.grade;
  let armed=true;
  const inCorridor=p=>Math.abs(p.z-gateZ)<=130 && Math.abs(p.y-grade)<=12;
  return {
    nearGate(p) { return inCorridor(p) && p.x<=gateX+70 && p.x>=exitX; },
    crossed(previous,current,requestedX) {
      if(!armed) {
        if(inCorridor(current) && current.x>=exitX+25) armed=true;
        return false;
      }
      if(requestedX>=0 || current.x>=previous.x ||
         !inCorridor(previous) || !inCorridor(current) ||
         previous.x<=exitX || current.x>exitX) return false;
      armed=false;
      return true;
    },
    suspend() { armed=false; }
  };
}

// Only pass the supported display preferences to the destination.
export function walkLinkHref(base,search) {
  const url=new URL('./walk3d/walk3d.html?from=core',base);
  const params=new URLSearchParams(search);
  for(const key of ['device','stats']) if(params.has(key)) url.searchParams.set(key,params.get(key));
  return url.href;
}
