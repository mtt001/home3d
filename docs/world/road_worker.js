// Module worker: identical terrain sampling and clipping to the fallback path.
// Only plain plans cross threads. Three objects stay on the main thread.
import {prepareHomeRoads} from './layers/roads.js';
import {gridHeight} from '../walk3d/terrain_minimap.js';
import {TOWER_CENTER} from './world.js';
import {laneNetwork,warmLanes,routeSegments,laneScooters,laneMirrors} from './layers/lanes.js';
import {landmarksLayer} from './layers/landmarks.js';
import {parkLayer} from './layers/park.js';
self.onmessage=({data:{data,grid,anchor}})=>{
  const {roads}=data;
  const transform={planToWorld:(x,z)=>[anchor[0]+x/100-TOWER_CENTER[0],anchor[1]+z/100-TOWER_CENTER[1]]};
  const start=performance.now();
  const plan=prepareHomeRoads(roads,(x,z)=>gridHeight(grid,x,z),anchor,transform);
  const ms=performance.now()-start;
  let details;
  if(data.routes?.length){
    try{
      const context={data},net=laneNetwork(data),segments=routeSegments(context);
      warmLanes(net,context);
      const lanes=net.lanes.map(l=>({id:l.id,types:l.types,scooters:laneScooters(net,l,segments)}));
      details={segments,lanes,mirrors:laneMirrors(net,segments),park:parkLayer().region(context),landmarks:landmarksLayer().region(context)};
    }catch{/* Optional detail plans can be produced in the normal layer path. */}
  }
  self.postMessage({plan,ms,details});
};
