// Browser-side household audit. Use the live FPV, dog and command-plan state
// machines at 60 Hz. A real yield on every step lets lazy modules finish loading.
export async function runHomeJumps(D, {commands=[],frames=1800,onFrame=()=>{},stop=()=>false}={}) {
  const {THREE:T,fpv,renderer}=D, wait=ms=>new Promise(r=>setTimeout(r,ms));
  renderer.setAnimationLoop(null);
  const render=renderer.render.bind(renderer);renderer.render=()=>{};
  const dateNow=Date.now, epoch=dateNow();let f=0,commandIndex=0,gesture=null;
  Date.now=()=>epoch+f*1000/60;
  const setActor=fpv.setPlayActor;
  fpv.setPlayActor=a=>{gesture=a?.gesture;return setActor.call(fpv,a);};
  try {
    fpv.setActive(false);fpv.setActive(true,{avatar:true,cinema:true});
    const tick=()=>{
      D.brain?.()?.update?.(1/60);
      fpv.update(1/60);
      D.care?.()?.tick?.(1/60);D.care?.()?.render?.();
      if(f%12===0)globalThis.__plans?.tick?.();
    };
    for(let i=0;i<240&&!fpv.avatarRoot.visible;i++){tick();f++;await wait(30);}
    if(!fpv.avatarRoot.visible)throw Error('Avatar did not load');
    const bones={};fpv.avatarRoot.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o;});
    const V=()=>new T.Vector3(),at=n=>{
      if(!bones[n])throw Error('Missing bone '+n);
      return new T.Vector3().setFromMatrixPosition(bones[n].matrixWorld);
    };
    const sample=()=>{
      fpv.avatarRoot.updateMatrixWorld(true);
      const side=at('upperlegr').sub(at('upperlegl')).setY(0).normalize();
      return {body:at('hips'),side,hands:[at('palml'),at('palmr')],feet:[at('footl'),at('footr')],
        activity:fpv.ownerActivity?.id||'-',t:fpv.ownerActivity?.t??0,
        phase:D.care?.()?.carry?.phase||gesture?.phase||'-',bend:gesture?.bend||0,
        scene:fpv.ownerScene||'-',bones,at};
    };
    for(let i=0;i<60;i++){f++;tick();await wait(3);}
    const send=text=>{if(!globalThis.__heard)throw Error('Command handler unavailable');globalThis.__heard(text);};
    if(commands.length)send(commands[commandIndex++]);
    let prev=sample(),jumps=[],peaks=[0,0,0],events=[],seen=new Set();
    for(let i=0;i<frames;i++){
      f++;tick();const cur=sample(),d=cur.body.distanceTo(prev.body),
        a=cur.side.angleTo(prev.side)*180/Math.PI,
        h=Math.max(...cur.hands.map((p,j)=>p.distanceTo(prev.hands[j])));
      peaks=[Math.max(peaks[0],d),Math.max(peaks[1],a),Math.max(peaks[2],h)];
      seen.add(cur.activity);
      if(cur.activity!==prev.activity||cur.phase!==prev.phase)
        events.push({frame:i,activity:cur.activity,t:+cur.t.toFixed(2),phase:cur.phase});
      if(d>8||a>6||h>15)jumps.push({frame:i,activity:cur.activity,t:+cur.t.toFixed(2),
        phase:cur.phase,body:+d.toFixed(2),turn:+a.toFixed(2),wrist:+h.toFixed(2)});
      const ctx={i,f,cur,prev,d,a,h,send,commandIndex,
        next:()=>{if(commandIndex<commands.length)send(commands[commandIndex++]);}};
      onFrame(ctx);
      if(stop(ctx))break;
      prev=cur;await wait(3);
    }
    return {commands,peaks:peaks.map(x=>+x.toFixed(2)),seen:[...seen],events,jumps};
  } finally {
    Date.now=dateNow;fpv.setPlayActor=setActor;renderer.render=render;
  }
}
