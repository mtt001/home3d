// Browser-side household audit. Use the live FPV, dog and command-plan state
// machines at 60 Hz. A real yield on every step lets lazy modules finish loading.
export async function runHomeJumps(D, {commands=[],frames=1800,drawDogs=false,onFrame=()=>{},stop=()=>false}={}) {
  const {THREE:T,fpv,renderer}=D;
  // Yield through a message task after the real delay. This keeps nested
  // browser timers from accumulating their four-millisecond minimum.
  const channel=new MessageChannel();let resume;
  channel.port1.onmessage=()=>resume?.();
  const wait=ms=>new Promise(r=>{resume=r;setTimeout(()=>channel.port2.postMessage(0),ms);});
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
      if(drawDogs)for(const p of D.brain?.()?.poses||[]){
        const rig=D.groups.get(p.id),update=D.dogRigs.get(p.id);
        if(!rig||!update)continue;
        rig.position.y=p.elevation||0;rig.userData.airborne=!!p.airborne;
        const target=D.fpv.displayPoint??p;
        update(1/60,{...p,x:p.x-D.cx,y:p.y-D.cy,rigOrigin:{x:D.cx,y:D.cy},
          viewTarget:{x:target.x-D.cx,z:target.y-D.cy,y:145}});
      }
      D.care?.()?.tick?.(1/60);
      fpv.update(1/60);
      D.care?.()?.render?.();
      if(f%12===0)globalThis.__plans?.tick?.();
    };
    for(let i=0;i<240&&!fpv.avatarRoot.visible;i++){tick();f++;await wait(30);}
    if(!fpv.avatarRoot.visible)throw Error('Avatar did not load');
    const bones={};fpv.avatarRoot.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o;});
    const tracked=new Set(),chain=[];
    const include=o=>{if(!o||tracked.has(o))return;include(o.parent);tracked.add(o);chain.push(o);};
    for(const n of ['hips','upperlegr','upperlegl','palml','palmr','footl','footr'])include(bones[n]);
    const V=()=>new T.Vector3(),at=n=>{
      if(!bones[n])throw Error('Missing bone '+n);
      bones[n].updateWorldMatrix(true,false);
      return new T.Vector3().setFromMatrixPosition(bones[n].matrixWorld);
    };
    const sample=()=>{
      for(const o of chain)o.updateWorldMatrix(false,false);
      const read=n=>new T.Vector3().setFromMatrixPosition(bones[n].matrixWorld);
      const side=read('upperlegr').sub(read('upperlegl')).setY(0).normalize();
      const activity=fpv.ownerActivity;
      return {body:read('hips'),side,hands:[read('palml'),read('palmr')],feet:[read('footl'),read('footr')],
        activity:activity?.id||'-',t:activity?.t??0,
        phase:D.care?.()?.carry?.phase||gesture?.phase||'-',bend:gesture?.bend||0,
        scene:fpv.ownerScene||'-',bones,at};
    };
    for(let i=0;i<60;i++){f++;tick();await wait(3);}
    const send=text=>{
      if(!globalThis.__heard)throw Error('Command handler unavailable');
      globalThis.__jumpTicket=null;globalThis.__heard(text);
    };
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
      prev=cur;await wait(2);
    }
    return {commands,peaks:peaks.map(x=>+x.toFixed(2)),seen:[...seen],events,jumps};
  } finally {
    channel.port1.close();channel.port2.close();
    Date.now=dateNow;fpv.setPlayActor=setActor;renderer.render=render;
  }
}

// The walk player owns a separate avatar and timeline. Supply its real
// seek/pose step and sample each continuous span without measuring seek cuts.
export async function runJourneyJumps({THREE:T,avatar,step},{ranges,onFrame=()=>{}}){
  const bones={};avatar.root.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o;});
  const at=n=>new T.Vector3().setFromMatrixPosition(bones[n].matrixWorld);
  const read=()=>{
    avatar.root.updateMatrixWorld(true);
    return {body:at('hips'),side:at('upperlegr').sub(at('upperlegl')).setY(0).normalize(),
      hands:[at('palml'),at('palmr')]};
  };
  const channel=new MessageChannel();let resume;
  channel.port1.onmessage=()=>resume?.();
  const wait=()=>new Promise(r=>{resume=r;setTimeout(()=>channel.port2.postMessage(0),2);});
  const jumps=[],peaks=[0,0,0];
  try{
    for(const [from,to] of ranges){
      let prev=null;
      for(let f=Math.floor(Math.max(0,from-.4)*60);f<=Math.ceil(to*60);f++){
        const time=f/60,state=step(time),cur=read();
        if(prev&&time>=from){
          const d=cur.body.distanceTo(prev.body),a=cur.side.angleTo(prev.side)*180/Math.PI,
            h=Math.max(...cur.hands.map((p,i)=>p.distanceTo(prev.hands[i])));
          peaks[0]=Math.max(peaks[0],d);peaks[1]=Math.max(peaks[1],a);peaks[2]=Math.max(peaks[2],h);
          if(d>8||a>6||h>15)jumps.push({time:+time.toFixed(2),act:state.act,
            body:+d.toFixed(2),turn:+a.toFixed(2),wrist:+h.toFixed(2)});
          onFrame({time,state,cur});
        }
        prev=cur;await wait();
      }
    }
    return {peaks:peaks.map(x=>+x.toFixed(2)),jumps};
  }finally{channel.port1.close();channel.port2.close();}
}
