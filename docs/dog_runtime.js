import {makeDogBrain} from './dog_brain.js';
const layouts=new WeakMap();
const layout=d=>[d.x,d.y,d.angle];
export function adoptDogRuntime(brain,dogs){
  const live=brain.getDogItems(),byId=new Map(dogs.map(d=>[d.id,d]));
  for(const d of live)if(byId.has(d.id))layouts.set(d,layout(byId.get(d.id)));
  return live;
}

// Keep the live dog objects and brain when the furniture layout changes.
export function updateDogRuntime(model,brain,runtimeDogs,dogs,obstacles){
  const previous=new Map(runtimeDogs.map(d=>[d.id,d]));
  const moved=[];
  const next=dogs.map(d=>{
    const live=previous.get(d.id)??{...d},prior=layouts.get(live)??layout(d);
    if(prior.some((v,i)=>v!==layout(d)[i])){
      [live.x,live.y,live.angle]=layout(d);moved.push(d.id);
    }
    live.visible=d.visible;
    layouts.set(live,layout(d));
    return live;
  });
  const items=obstacles.concat(next);
  if(brain)brain.rebuild(items,new Set(moved));
  else brain=makeDogBrain(model,items);
  return {brain,dogs:next};
}
