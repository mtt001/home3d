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
      D.play?.tick?.(1/60);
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
      globalThis.__games?.tick?.(1/60);
      fpv.update(1/60);
      D.play?.render?.(1/60);
      D.care?.()?.render?.();
      globalThis.__games?.render?.();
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
        phase:fpv.playGesture?.phase||D.care?.()?.carry?.phase||gesture?.phase||'-',bend:fpv.playGesture?.bend||gesture?.bend||0,
        scene:fpv.ownerScene||'-',bones,at};
    };
    for(let i=0;i<60;i++){f++;tick();await wait(3);}
    let pending;
    const send=async text=>{
      if(!globalThis.__heard)throw Error('Command handler unavailable');
      globalThis.__jumpTicket=null;
      // The command panel and speech resolver can choose different plans.
      // Submit the visible panel just as the owner does, after lazy loading.
      await globalThis.__heard('');
      document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',metaKey:true,bubbles:true}));
      await wait(80);
      const input=[...document.querySelectorAll('input')].find(i=>/瑪吉過來/.test(i.placeholder||''));
      if(!input?.form)throw Error('Command panel unavailable');
      input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));
      input.form.requestSubmit();await wait(120);
    };
    if(commands.length)await send(commands[commandIndex++]);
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
        next:()=>{if(commandIndex<commands.length)pending=send(commands[commandIndex++]);}};
      onFrame(ctx);
      if(pending){await pending;pending=null;}
      if(stop(ctx))break;
      prev=cur;await wait(2);
    }
    return {commands,peaks:peaks.map(x=>+x.toFixed(2)),seen:[...seen],events,jumps};
  } finally {
    channel.port1.close();channel.port2.close();
    Date.now=dateNow;fpv.setPlayActor=setActor;renderer.render=render;
  }
}
