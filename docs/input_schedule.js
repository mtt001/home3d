// Resize events often arrive in bursts during iPad split-view drags.
// The CSS canvas follows the container. Allocate the drawing buffer once
// at the trailing edge, with a bounded wait during a continuous drag.
export function resizeBurst(resize,timers=globalThis){
  let tail,limit;
  function flush(){
    timers.clearTimeout(tail);timers.clearTimeout(limit);
    tail=limit=undefined;
    resize();
  }
  return ()=>{
    if(limit===undefined)limit=timers.setTimeout(flush,180);
    timers.clearTimeout(tail);
    tail=timers.setTimeout(flush,72);
  };
}
