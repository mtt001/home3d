const KEY='home3d.journey.preferences.v1';
export const journeyDefaults={route:'0',access:'lift',speed:'1',camera:'follow',time:'morning',sound:false};
export function validateJourneyPreferences(value={}){
  const choice=(key,allowed)=>allowed.includes(String(value?.[key]))?String(value[key]):journeyDefaults[key];
  return {
    route:choice('route',['0','1','2']),access:choice('access',['lift','stairs']),
    speed:choice('speed',['1','5','20']),camera:choice('camera',['follow','first','wide']),
    time:choice('time',['morning','dusk']),sound:value?.sound===true
  };
}
export function readJourneyPreferences(){
  try{return validateJourneyPreferences(JSON.parse(globalThis.localStorage.getItem(KEY)??'{}'));}
  catch{return {...journeyDefaults};}
}
export function writeJourneyPreferences(value){
  const valid=validateJourneyPreferences(value);
  try{globalThis.localStorage.setItem(KEY,JSON.stringify(valid));}catch{}
  return valid;
}
