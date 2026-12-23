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
  ctx.camera.position.fromArray(view.eye);
  ctx.controls.target.fromArray(view.aim);
  ctx.controls.update?.();
  return true;
}

export function reelFrames(entries=[],photos=[]){
  const source=entries.filter(e=>e.highlighted);
  const cards=source.map(entry=>({time:entry.time,title:entry.text,photo:null,category:entry.kind,command:entry.command,view:entry.view,duration:6000,kind:'activity'}));
  const stills=photos.map(photo=>({time:photo.time,title:'今日留影',photo:photo.src,duration:3000,kind:'still'}));
  return [...cards,...stills].sort((a,b)=>String(a.time).localeCompare(String(b.time)));
}

export function createReelPlayer({frames,onFrame=()=>{},onEnd=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,now=()=>Date.now()}){
  let index=0,timer,deadline,remaining=null,playing=false,ready,shown=false;
  function schedule(){
    if(!shown){ready=onFrame(frames[index],index);shown=true;}
    if(typeof ready==='function'&&!ready()){timer=setTimer(schedule,200);return;}
    ready=null;
    const delay=remaining??frames[index].duration;
    deadline=now()+delay;
    timer=setTimer(()=>{
      if(!playing)return;
      shown=false;remaining=null;
      if(++index>=frames.length){playing=false;index=0;onEnd();return;}
      schedule();
    },delay);
  }
  function play(){
    if(!frames.length)return false;
    if(!playing){playing=true;schedule();}
    return true;
  }
  function pause(){
    if(!playing)return;
    clearTimer(timer);playing=false;
    if(!ready)remaining=Math.max(0,deadline-now());
  }
  function close(){pause();index=0;remaining=null;shown=false;ready=null;}
  return {play,pause,replay(){close();return play();},close,get index(){return index},get playing(){return playing}};
}

export function quietReason(kind,minute){
  if(['play','walk'].includes(kind)&&(minute>=1260||minute<360))return '狗狗在睡覺，早上六點後再一起玩';
  if(kind!=='nap'&&(minute>=1320||minute<330))return '主人在睡覺，早上五點半後再重看';
  return '';
}
