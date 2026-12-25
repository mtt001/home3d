import {makeDogBrain} from './dog_brain.js';

// Keep the live dog objects and brain when the furniture layout changes.
export function updateDogRuntime(model,brain,runtimeDogs,dogs,obstacles){
  const previous=new Map(runtimeDogs.map(d=>[d.id,d]));
  const next=dogs.map(d=>previous.get(d.id)??{...d});
  const items=obstacles.concat(next);
  if(brain)brain.rebuild(items);
  else brain=makeDogBrain(model,items);
  return {brain,dogs:next};
}
