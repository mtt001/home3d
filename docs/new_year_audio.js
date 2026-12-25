// A silent Web Audio context is created only on a user gesture near the gathering.
let context=null,owner=null;
export function unlockFireworks(win=globalThis.window){
  const AC=win?.AudioContext||win?.webkitAudioContext;
  if(!AC)return null;
  try{
    if(owner!==win){closeFireworks();owner=win;}
    if(!context||context.state==='closed')context=new AC();
    if(context.state!=='running')context.resume?.()?.catch?.(()=>{});
    return context;
  }catch{return null;}
}
export function hasFireworksContext(win){return owner===win&&!!context&&context.state!=='closed';}
export function closeFireworks(){
  const old=context;context=null;owner=null;old?.close?.()?.catch?.(()=>{});
}
