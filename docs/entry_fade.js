import {cloneWallMaterial,eachWallMaterial} from './wall_offsets.js';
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
    const material=mesh.material=cloneWallMaterial(source);
    mesh.userData.entryFacade=true;
    return {mesh,source,material,shadow:mesh.castShadow};
  });
  let last=false;
  return on=>{
    if (last===on) return false;
    last=on;
    for (const {mesh,source,material,shadow} of parts) {
      eachWallMaterial(material,(part,i)=>{
        const original=Array.isArray(source)?source[i]:source;
        part.opacity=on ? .18 : original.opacity;
        part.transparent=on||original.transparent;
        part.depthWrite=!on&&original.depthWrite;
        part.needsUpdate=true;
      });
      mesh.castShadow=!on&&shadow;
    }
    return true;
  };
}
