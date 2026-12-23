const vector=value=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);

export function captureView(camera,controls){
  const eye=camera?.position?.toArray?.();
  if(!vector(eye))return;
  const direction=camera?.position?.clone?.();
  if(!direction||!camera?.getWorldDirection)return;
  camera.getWorldDirection(direction);
  if(!vector([direction?.x,direction?.y,direction?.z]))return;
  // OrbitControls would pull a one-unit target back to its minimum radius.
  const radius=Math.max(1,controls?.minDistance||0);
  const aim=eye.map((n,i)=>n+radius*[direction.x,direction.y,direction.z][i]);
  return vector(aim)?{eye,aim}:undefined;
}

export function restoreView(ctx,view){
  if(!vector(view?.eye)||!vector(view?.aim)||!ctx.camera?.position?.fromArray||!ctx.controls?.target?.fromArray)return false;
  if(ctx.fpv?.active)ctx.fpv.setActive(false);
  ctx.camera.position.fromArray(view.eye);
  ctx.controls.target.fromArray(view.aim);
  ctx.controls.update?.();
  return true;
}

export function reelFrames(entries=[],photos=[]){
  const selected=entries.filter(e=>e.highlighted);
  const source=selected.length?selected:entries;
  const cards=source.map(entry=>({time:entry.time,title:entry.text,photo:null,duration:3000,kind:'activity'}));
  const stills=photos.map(photo=>({time:photo.time,title:'今日留影',photo:photo.src,duration:3000,kind:'still'}));
  return [...cards,...stills].sort((a,b)=>String(a.time).localeCompare(String(b.time)));
}

export function createReelPlayer({frames,onFrame=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,now=()=>Date.now()}){
  let index=0,timer=null,started=0,remaining=0,playing=false;
  const show=()=>onFrame(frames[index],index);
  function play(){
    if(!frames.length)return false;
    if(playing)return true;
    playing=true;show();started=now();timer=setTimer(next,remaining||frames[index].duration);return true;
  }
  function next(){
    timer=null;if(!playing)return;
    if(index+1>=frames.length){playing=false;remaining=0;return;}
    index++;remaining=0;show();started=now();timer=setTimer(next,frames[index].duration);
  }
  function pause(){if(!playing)return;clearTimer(timer);timer=null;remaining=Math.max(0,(remaining||frames[index].duration)-(now()-started));playing=false;}
  function replay(){pause();index=0;remaining=0;return play();}
  function close(){pause();}
  return {play,pause,replay,close,get index(){return index},get playing(){return playing}};
}
