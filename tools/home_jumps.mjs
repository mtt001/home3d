// Browser-side fixed-step audit. Pass the page debug hook (fpv, loop, THREE, renderer).
// Commands go through the same handler as the command panel. Yield to load lazy modules.
export async function measureJumps(D, commands, {seconds=55, gap=0, onFrame=()=>{}}={}) {
  const {THREE:T,fpv,renderer,loop}=D, V=()=>new T.Vector3();
  renderer.setAnimationLoop(null);
  const render=renderer.render.bind(renderer);
  renderer.render=()=>{};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  fpv.setActive(true,{avatar:true});
  let now=performance.now();
  const tick=()=>{now+=1000/60;loop(now);};
  for(let i=0;i<180&&!fpv.avatarRoot;i++){tick();await wait(5);}
  for(let i=0;i<90;i++){tick();if(i%30===29)await wait(5);}
  const bones={};
  fpv.avatarRoot.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase()]=o;});
  const at=n=>{if(!bones[n])throw Error('Missing bone '+n);return bones[n].getWorldPosition(V());};
  const sample=()=>{
    fpv.avatarRoot.updateMatrixWorld(true);
    const r=new T.Vector3(1,0,0).applyQuaternion(fpv.avatarRoot.getWorldQuaternion(new T.Quaternion())).setY(0).normalize();
    return {body:at('hips'),right:r, hands:[at('palml'),at('palmr')],feet:[at('footl'),at('footr')]};
  };
  const results=[];
  for(const command of commands){
    if(typeof window.__heard!=='function')throw Error('Command handler unavailable');
    window.__heard(command);
    await wait(15);
    let prev=sample(),jumps=[],peaks=[0,0,0],seen=new Set();
    for(let f=1;f<=seconds*60;f++){
      tick();
      const cur=sample(), d=cur.body.distanceTo(prev.body),
        angle=cur.right.angleTo(prev.right)*180/Math.PI,
        hand=Math.max(...cur.hands.map((p,i)=>p.distanceTo(prev.hands[i])));
      peaks=[Math.max(peaks[0],d),Math.max(peaks[1],angle),Math.max(peaks[2],hand)];
      const activity=fpv.ownerActivity?.id||'-';seen.add(activity);
      if(d>8||angle>6||hand>15)jumps.push({frame:f,activity,t:+(fpv.ownerActivity?.t??0).toFixed(2),body:+d.toFixed(2),turn:+angle.toFixed(2),wrist:+hand.toFixed(2)});
      onFrame({f,cur,prev,activity});
      prev=cur;
      await wait(3);
      if(gap&&f===Math.round(gap*60))break;
    }
    for(const jump of jumps)console.log(command,JSON.stringify(jump));
    results.push({command,peaks:peaks.map(n=>+n.toFixed(2)),seen:[...seen],jumps});
  }
  renderer.render=render;
  return results;
}
