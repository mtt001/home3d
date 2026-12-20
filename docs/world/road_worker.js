// Module worker: identical terrain sampling and clipping to the fallback path.
// Only the road plan crosses threads. Three objects stay on the main thread.
import {prepareHomeRoads} from './layers/roads.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {TOWER_CENTER} from './world.js';
self.onmessage=({data:{roads,grid,anchor}})=>{
  const transform={planToWorld:(x,z)=>[anchor[0]+x/100-TOWER_CENTER[0],anchor[1]+z/100-TOWER_CENTER[1]]};
  const start=performance.now();
  const plan=prepareHomeRoads(roads,(x,z)=>gridHeight(grid,x,z),anchor,transform);
  self.postMessage({plan,ms:performance.now()-start});
};
