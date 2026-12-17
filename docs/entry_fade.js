// Plan cm. Select only the wall segments touching the actual entrance opening.
export function joinsEntry(w, door) {
  if (!door) return false;
  const dx=door.x1-door.x0, dy=door.y1-door.y0;
  if (Math.abs(dx*(w.y1-w.y0)-dy*(w.x1-w.x0))>.01) return false;
  return [0,1].some(i=>[0,1].some(j=>
    Math.hypot(w['x'+i]-door['x'+j],w['y'+i]-door['y'+j])<.1));
}

export function entryGlassOn(enabled, fpv, journey, xr) {
  return !!enabled && !fpv && !journey && !xr;
}

export function createEntryFade(meshes) {
  const parts=meshes.map(mesh=>{
    // The same paint also appears on bathroom jambs and on the lower floors.
    const source=mesh.material;
    const material=mesh.material=source.clone();
    mesh.userData.entryFacade=true;
    return {mesh,source,material,shadow:mesh.castShadow};
  });
  let last=false;
  return on=>{
    if (last===on) return false;
    last=on;
    for (const {mesh,source,material,shadow} of parts) {
      material.opacity=on ? .18 : source.opacity;
      material.transparent=on||source.transparent;
      material.depthWrite=!on&&source.depthWrite;
      material.needsUpdate=true;
      mesh.castShadow=!on&&shadow;
    }
    return true;
  };
}
