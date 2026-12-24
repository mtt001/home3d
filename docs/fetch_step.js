// 丟球 from a tight spot (beside the desk): he steps to the nearest open one first, then throws.
const RINGS=[40,70,100,135,175,220,280],WAIT=25000;   // he may first have to put something down

/** True if it took over: he is walking and `then()` runs on arrival. False: throw from where he is. */
export function stepThenThrow({brain,fpv,canFetch,task,then}){
  const at=fpv.active&&fpv.playOwner;
  if(!brain||!at||!fpv.walkOwner||canFetch(brain,at))return false;
  for(const r of RINGS)for(let i=0;i<16;i++){
    const a=i*Math.PI/8,want={x:at.x+Math.cos(a)*r,y:at.y+Math.sin(a)*r},p=brain.playPoint(want);
    if(!p||Math.hypot(p.x-want.x,p.y-want.y)>12||!canFetch(brain,{...at,x:p.x,y:p.y}))continue;
    const halt=fpv.walkOwner(p);
    if(!halt)continue;
    task.stepping=true;task.progress('先走到空一點的地方');
    const stop=task.stop,from=Date.now();
    const timer=setInterval(()=>{
      if(task.state!=='running')return clearInterval(timer);
      const owner=fpv.playOwner,near=owner&&Math.hypot(owner.x-p.x,owner.y-p.y)<14;
      if(!near&&fpv.walkPath&&Date.now()-from<WAIT)return;
      clearInterval(timer);task.stepping=false;
      if(near)then();else task.fail('沒有走到空地，請再試一次');
    },200);
    task.stop=()=>{clearInterval(timer);halt();stop?.call(task);};
    return true;
  }
  return false;
}
