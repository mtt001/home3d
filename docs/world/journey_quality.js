// Count rendered frames in one-second windows using real elapsed time.
export function createQualityGuard(onReduce){
  let start=null,frames=0,slow=0,reduced=false;
  function sample(now){
    if(reduced)return;
    if(start===null){start=now;frames=0;return;}
    frames++;
    const elapsed=(now-start)/1000;
    if(elapsed<1)return;
    const fps=frames/elapsed;
    slow=fps<30?slow+elapsed:0;
    start=now;frames=0;
    if(slow>=5){reduced=true;onReduce();}
  }
  return {sample,get reduced(){return reduced;},reset(){start=null;frames=0;slow=0;reduced=false;}};
}
