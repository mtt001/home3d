// Count rendered frames in one-second windows using real elapsed time.
// The quality drop is for genuinely slow devices, so it ignores:
//  - the first warmupSec seconds after a start or reset (tile streaming and shader compiles make the
//    opening seconds slow on any device);
//  - windows longer than gapSec (the tab was in the background or the page was suspended, not slow).
// After that the frame rate must stay below minFps for sustainSec continuous seconds.
export function createQualityGuard(onReduce,{minFps=30,sustainSec=5,warmupSec=8,gapSec=5}={}){
  let start=null,frames=0,slow=0,reduced=false,begin=null;
  function sample(now){
    if(reduced)return;
    if(begin===null)begin=now;
    if(start===null){start=now;frames=0;return;}
    frames++;
    const elapsed=(now-start)/1000;
    if(elapsed<1)return;
    const fps=frames/elapsed;
    start=now;frames=0;
    if((now-begin)/1000<warmupSec||elapsed>gapSec){slow=0;return;}
    slow=fps<minFps?slow+elapsed:0;
    if(slow>=sustainSec){reduced=true;onReduce();}
  }
  return {sample,get reduced(){return reduced;},reset(){start=null;begin=null;frames=0;slow=0;reduced=false;}};
}
