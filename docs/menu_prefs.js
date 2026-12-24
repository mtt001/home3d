// What this device remembers about the controls (P1-03): camera distance, picture quality,
// sound volume, whether the bottom menu is folded and whether walks set out the short way. 恢復預設 clears exactly these;
// furniture, saved camera places and the clothes choice live under other keys and stay.
export const FOLD_KEY='home3d.menu.folded';
export const PREF_KEYS=['home3d.ui.zoom','home3d.ui.ceiling','home3d-smooth-render-v1','home3d.jog.volume',FOLD_KEY,
  'home3d.journey.leaveSkipped','home3d.season'];   // 略過 a departure once and every later one is short (journey_player.js)

export function readFolded(storage){
  try{return (storage??globalThis.localStorage).getItem(FOLD_KEY)==='1';}catch{return false;}
}
export function saveFolded(folded,storage){
  try{(storage??globalThis.localStorage).setItem(FOLD_KEY,folded?'1':'0');}catch{}
}
export function forgetPrefs(storage){
  try{for(const key of PREF_KEYS)(storage??globalThis.localStorage).removeItem(key);}catch{}
}
