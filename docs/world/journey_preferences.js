const KEY='home3d.journey.preferences.v1';
export const journeyDefaults={route:'0',access:'lift',speed:'1',camera:'follow',time:'morning',sound:false};
export function validateJourneyPreferences(value={}){
  const choice=(key,allowed)=>allowed.includes(String(value?.[key]))?String(value[key]):journeyDefaults[key];
  return {
    route:choice('route',['0','1','2']),access:choice('access',['lift','stairs']),
    speed:choice('speed',['1','5','20']),camera:value?.camera==='wide'||value?.camera==='far'?'follow':choice('camera',['follow','first']),
    time:choice('time',['morning','dusk','night']),sound:value?.sound===true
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
// Route numbers in shared links match the numbered route choices in walk3d.
export function routeFromQuery(params){
  if(params.get('journey')!=='1')return null;
  const route=params.get('route');
  return ['1','2','3'].includes(route)?String(Number(route)-1):null;
}
// The 操作說明 sheet opens by itself only on the first walk on this device.
const HELP_KEY='home3d.journey.help.v1';
export function journeyHelpSeen(storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){
  try{return storage?.getItem(HELP_KEY)==='1';}catch{return true;}
}
export function markJourneyHelpSeen(storage=(()=>{try{return globalThis.localStorage;}catch{return null;}})()){
  try{storage?.setItem(HELP_KEY,'1');}catch{}
}
