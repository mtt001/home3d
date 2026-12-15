import {gridHeight} from './terrain_minimap.js';
import {project,summit} from './outdoor.js';

// Runtime visualization only. The source DEM remains available for validation.
// A compact smoothstep falloff leaves nodes outside the summit area unchanged.
export const SUMMIT_RADIUS=96;

export function createSummitGrid(world){
  const g=world.grid, [cx,cz]=project(summit.lat,summit.lon,world.origin);
  const weight=(x,z)=>{
    const t=Math.min(1,Math.hypot(x-cx,z-cz)/SUMMIT_RADIUS);
    return 1-t*t*(3-2*t);
  };
  // Normalize using the same triangle interpolation used by the rendered mesh.
  const rise=Array.from(g.h,(height,i)=>(summit.elevation-height)*
    weight(g.x0+(i%g.nx)*g.step,g.z0+Math.floor(i/g.nx)*g.step));
  const scale=(summit.elevation-gridHeight(g,cx,cz))/gridHeight({...g,h:rise},cx,cz);
  return {...g,h:Array.from(g.h,(height,i)=>height+scale*rise[i])};
}
