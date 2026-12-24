const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
function routeLength(route) { let n=0; for(let i=1;i<route.length;i++) n+=dist(route[i-1],route[i]); return n; }
function pointAt(route, offset) {
  if (!route.length) return null;
  for (let i=1;i<route.length;i++) { const a=route[i-1],b=route[i],d=dist(a,b); if(offset<=d)return{x:a.x+(b.x-a.x)*offset/(d||1),y:a.y+(b.y-a.y)*offset/(d||1)}; offset-=d; }
  return {...route.at(-1)};
}

// The same buttons and listeners every time: the panel is redrawn on each choice.
export function keepButtons(box,cache,entries,click,create=()=>document.createElement('button')){
  const list=entries.map(([key,text])=>{
    let b=cache.get(key);
    if(!b){b=create();b.type='button';b.addEventListener('click',()=>click(key));cache.set(key,b);}
    if(b.textContent!==text)b.textContent=text;
    return b;
  });
  if(list.length!==box.children.length||list.some((b,i)=>box.children[i]!==b))box.replaceChildren(...list);
}

export function createDogGuide({host,command,model,nav,planGuide,findMapPath,getPlayer,getFurniture,getDogBrain,onRoute,onArrive,onCancel}) {
  const root=document.createElement('div'); root.className='dog-guide'; root.setAttribute('aria-label','狗狗帶路');
  root.innerHTML=`<style>.dog-guide{position:absolute;z-index:44;right:14px;top:160px;max-width:min(330px,calc(100% - 28px));color:#fff;font:14px -apple-system,BlinkMacSystemFont,"PingFang TC",sans-serif;pointer-events:none}.dog-guide[hidden]{display:none}.dog-guide button{border:1px solid #ffffff55;border-radius:12px;padding:9px 12px;background:#102235ed;color:inherit;font:inherit;touch-action:manipulation;pointer-events:auto;box-shadow:0 5px 20px #0004}.dog-guide .toggle{border-radius:999px}.dog-guide .guide-body{position:absolute;right:0;top:48px;width:min(320px,calc(100vw - 28px));max-height:min(460px,calc(100dvh - 300px));overflow:auto;padding:12px;border-radius:14px;background:#102235ed;box-shadow:0 5px 20px #0004;pointer-events:auto}.dog-guide .guide-body[hidden]{display:none}.dog-guide .row{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}.dog-guide button[aria-pressed=true]{background:#38745f}.dog-guide [data-status]{margin-top:8px;color:#d5e5ef}.dog-guide .cancel{background:#713f43}@media(max-width:699px){.dog-guide{right:12px;top:12px;max-width:150px}.dog-guide .guide-body{top:48px;width:min(310px,calc(100vw - 28px))}.dog-guide button{padding:10px 11px;font-size:13px}}</style><button class="toggle" type="button" aria-expanded="false">🐕 帶路</button><div class="guide-body" hidden><strong>選狗狗和目的房間</strong><div class="row dogs"></div><div class="row rooms"></div><div class="row"><button class="cancel" type="button">取消帶路</button></div><div data-status role="status" aria-live="polite">選擇狗狗與房間</div></div>`;
  const toggle=root.querySelector('.toggle'),body=root.querySelector('.guide-body'),dogsEl=root.querySelector('.dogs'),roomsEl=root.querySelector('.rooms'),status=root.querySelector('[data-status]');
  const dogs=()=> (getFurniture?.()||[]).filter(d=>d.category==='dog'&&d.visible!==false), brain=()=>getDogBrain?.();
  let selectedDog=null,activeRoute=null,roomName='',phase='idle',stall=0,lastDog=null,elapsed=0,dogRoute=null,personProgress=0,total=0,replans=0;
  const dogButtons=new Map(), roomButtons=new Map();
  function draw(){
    const list=dogs(), names=new Map(list.map(d=>[d.id,d.name||'瑪吉']));
    keepButtons(dogsEl,dogButtons,[...names],id=>{if(activeRoute&&selectedDog!==id)cancel();selectedDog=id;draw();});
    for(const [id] of names)dogButtons.get(id).setAttribute('aria-pressed',String(selectedDog===id));
    keepButtons(roomsEl,roomButtons,(model.rooms||[]).map(r=>[r,r.name||'房間']),guideTo);
  }
  let task;
  function guideTo(room){
    if(!command)return start(room);
    const id=selectedDog;
    command(id+':'+room.name,(dogs().find(d=>d.id===id)?.name||'狗狗')+' → '+room.name,t=>{
      task=t;selectedDog=id;t.stop=cancel;
      start(room);
      if(!activeRoute)t.fail(status.textContent);
    },'guide');
  }
  function clearDog(){brain()?.setGuideRoute?.(selectedDog,null);brain()?.resumeDog?.(selectedDog);}
  function cancel(){task?.fail("帶路中斷，請確認通道");if(selectedDog)clearDog();selectedDog=null;activeRoute=null;dogRoute=null;phase='idle';stall=elapsed=personProgress=total=0;lastDog=null;onCancel?.();status.textContent='選狗狗和目的房間';draw();}
  function dogPath(from,to){
    const b=brain();
    // Prefer the dog brain's own obstacle grid when the dog's start is outside the FPV walkable set.
    const dogFree=nav?.free?.(from.x,from.y);
    const p=!dogFree&&b?.findDogPath?b.findDogPath(selectedDog,to):findMapPath?.(nav,from,to,model);
    if(!Array.isArray(p)||!p.length)return[];const out=p.map(q=>({x:q.x,y:q.y}));if(dist(from,out[0])>1)out.unshift({x:from.x,y:from.y});if(dist(out[0],from)>1||dist(out.at(-1),to)>2)return[];return out;
  }
  function start(room){
    if(!selectedDog){status.textContent='請先選擇狗狗';return;}
    const item=dogs().find(d=>d.id===selectedDog),pose=brain()?.poses?.find(d=>d.id===selectedDog),player=getPlayer?.();
    if(!item||!pose||!player||!planGuide){status.textContent='帶路介面尚未就緒';return;}
    const path=planGuide(nav,player,room,model);if(!Array.isArray(path)||!path.length){status.textContent='這間房目前沒有可達的帶路路線';return;}
    activeRoute=[{x:player.x,y:player.y},...path.map(p=>({x:p.x,y:p.y}))];total=routeLength(activeRoute);if(total<=0){status.textContent='這間房目前沒有可達的帶路路線';activeRoute=null;return;}
    roomName=room.name||'房間';phase='positioning';elapsed=stall=personProgress=0;replans=0;lastDog={x:pose.x,y:pose.y};
    const staging=pointAt(activeRoute,Math.min(120,total));dogRoute=dogPath(pose,staging);
    if(!dogRoute.length){activeRoute=null;phase='idle';status.textContent='狗狗目前無法安全接上路線';return;}
    brain()?.pauseDog?.(selectedDog);brain()?.setGuideRoute?.(selectedDog,dogRoute,routeLength(dogRoute));
    onRoute?.(activeRoute,roomName,true);status.textContent=`${item.name||'狗狗'}正在就位`;
  }
  function update(player=getPlayer?.(),dt=0){
    if(phase==='arrived')return phase;
    if(!activeRoute||!selectedDog||!player)return null;
    const dog=brain()?.poses?.find(p=>p.id===selectedDog);if(!dog||!dogs().some(d=>d.id===selectedDog)){cancel();return null;}
    task?.progress(status.textContent+" "+((total-personProgress)/100).toFixed(1)+" m");
    const step=Math.min(.25,Math.max(0,dt));elapsed+=step;
    if(lastDog&&dist(lastDog,dog)>.15)stall=0;else stall+=step;lastDog={x:dog.x,y:dog.y};
    if(phase==='positioning'){
      const staging=pointAt(activeRoute,Math.min(120,total));
      if(dist(dog,staging)<5){phase='leading';stall=0;lastDog={x:dog.x,y:dog.y};brain()?.setGuideRoute?.(selectedDog,activeRoute,Math.min(120,total));onRoute?.(activeRoute,roomName,false);status.textContent=`狗狗帶路前往${roomName}`;}
      else if(stall>5){if(replans>=3||elapsed>22){cancel();return null;}const p=dogPath(dog,staging);if(!p.length){cancel();return null;}brain()?.setGuideRoute?.(selectedDog,p,routeLength(p));replans++;stall=0;}
      return phase;
    }
    // Project player progress onto only the forward portion of the fixed route.
    let walked=0,best=Infinity,projected=personProgress;
    for(let i=1;i<activeRoute.length;i++){const a=activeRoute[i-1],b=activeRoute[i],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=Math.max(0,Math.min(1,((player.x-a.x)*dx+(player.y-a.y)*dy)/(l||1))),q={x:a.x+t*dx,y:a.y+t*dy},d=dist(q,player),at=walked+Math.sqrt(l)*t;if(at+5>=personProgress&&d<best){best=d;projected=at;}walked+=Math.sqrt(l);}
    personProgress=Math.max(personProgress,projected);
    const dogProgress=Math.max(0,Math.min(Math.max(0,total-38),personProgress+120)), dogTarget=pointAt(activeRoute,dogProgress);
    if(phase==='rejoining'){
      if(dist(dog,dogTarget)<5){brain()?.setGuideRoute?.(selectedDog,activeRoute,dogProgress);phase='leading';stall=0;lastDog={x:dog.x,y:dog.y};}
      else if(stall>5){if(replans>=3){cancel();return null;}const p=dogPath(dog,dogTarget);if(!p.length){cancel();return null;}brain()?.setGuideRoute?.(selectedDog,p,routeLength(p));replans++;stall=0;}
    } else {
      brain()?.setGuideProgress?.(selectedDog,dogProgress);
      if(dist(dog,dogTarget)>30&&stall>5){if(replans>=3){cancel();return null;}const p=dogPath(dog,dogTarget);if(!p.length){cancel();return null;}brain()?.setGuideRoute?.(selectedDog,p,routeLength(p));phase='rejoining';replans++;stall=0;}
    }
    if(personProgress>=total-.5&&dist(player,activeRoute.at(-1))<1){task?.done();phase='arrived';activeRoute=null;brain()?.setGuideRoute?.(selectedDog,null);brain()?.pauseDog?.(selectedDog);onArrive?.(roomName,dog);status.textContent=`已抵達${roomName}`;}
    return phase;
  }
  toggle.addEventListener('click',()=>{body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));});root.querySelector('.cancel').addEventListener('click',()=>task?.state==='running'?task.cancel():cancel());host.append(root);draw();root.hidden=true;
  return{setActive(value){root.hidden=!value;if(!value)cancel();else draw();},update,cancel,get guidedDogId(){return selectedDog;},get isGuiding(){return !!activeRoute;}};
}
