import {createDirectorState,DIRECTOR_KEY,validateDirectorList} from './director_state.js';
import {activities} from './activity_panel.js';
import {cameraChoice,CHOICES} from './camera_choice.js';

/** Start a shot's activity. `waitFor`: every name that activity goes by once it is on. */
export function cueShot(action,ctx){
  // Sitting or busy, the meal is refused as a command; as a scene he gets up and serves it.
  const serve=action.key==='meal'&&ctx.fpv?.startScene&&(ctx.fpv.ownerActivity||ctx.fpv.playBlocked||ctx.fpv.seatItemId);
  const ticket=serve?ctx.fpv.startScene('feed','準備狗狗的飯'):ctx.runActivity?.(action.text);
  return {ticket,waitFor:[action.key,...(action.scenes??[])]};
}
/** What is going on now, by the name a shot waits for. */
export function shotActivity(ctx){
  const phase=ctx?.play?.game?.phase;
  return ['supper','meal','full'].includes(phase)?{id:'meal'}:phase==='pet'?{id:'pet'}:ctx?.fpv?.ownerActivity;
}
export function installDirector(host,available,toast){
  let dialog,ctx,prior,player;
  // cueing: the order now passing through is the director's own.
  let cueing=false,closing;
  const q=key=>dialog.querySelector('[data-'+key+']');
  function build(){
    dialog=document.createElement('dialog');
    dialog.id='shotDirector';
    dialog.setAttribute('aria-label','導演模式');
    dialog.innerHTML=`<style>
      #shotDirector{box-sizing:border-box;width:min(610px,94vw);max-height:85dvh;padding:18px;border:1px solid #ffffff52;border-radius:22px;background:#163734f5;color:#fff;font:16px/1.5 system-ui}
      #shotDirector::backdrop{background:#14262440}
      #shotDirector.running{position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);margin:0;width:fit-content;max-width:94vw;padding:8px 12px}
      #shotDirector.running::backdrop{background:transparent}
      #shotDirector.running [data-editor]{display:none}
      #shotDirector :is(button,select){color:#163734;background:#fffaf0;font:600 16px system-ui;border:0;border-radius:14px;min-width:44px;min-height:44px;padding:0 12px}
      #shotDirector :is(div,li){display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      #shotDirector li{justify-content:space-between;margin:6px 0}
      #shotDirector ol{max-height:32dvh;overflow:auto;padding:0}
      #shotDirector h2{margin:0 0 10px;font-size:21px}
      #shotDirector [data-play],#shotDirector [data-add]{background:#b2efd6}
      #shotDirector output{display:block;text-align:center;margin-bottom:6px}
      #shotDirector [data-editor]{display:block}
      #shotDirector [hidden]{display:none!important}
    </style>
    <div data-editor><h2>導演模式</h2><p>播放時由導演控制鏡頭，關閉後可手動轉動。</p><div>
    <select data-action aria-label="活動"></select><select data-shot aria-label="鏡頭"></select>
    <select data-dwell aria-label="停留時間"></select><button data-add>加入鏡頭</button>
    </div><ol data-list></ol><button data-clear>清除已儲存</button></div>
    <output data-progress aria-live="polite"></output>
    <div><button data-play>播放</button><button data-pause>暫停</button>
    <button data-replay>從頭播放</button><button data-edit>編輯</button><button data-close>關閉</button></div>`;
    host.append(dialog);
    const actions=activities.filter(a=>['tv','read','cook','drink','music','coffee','phone','balcony','meal','pet'].includes(a.key));
    const shotIds=new Map(CHOICES.filter(([id])=>id!=='overview'));
    for(const a of actions)q('action').add(new Option(a.zh,a.key));
    for(const [id,label] of CHOICES)if(id!=='overview')q('shot').add(new Option(label,id));
    for(const s of [5,10,20,30,60])q('dwell').add(new Option(s+' 秒',s,s===10,s===10));
    function paint(message){
      const editing=player.state==='editing';
      dialog.classList.toggle('running',!editing);
      q('play').hidden=player.playing;
      q('play').textContent=editing?'播放':'繼續';
      q('pause').hidden=!player.playing;
      q('edit').hidden=editing;
      q('replay').hidden=!player.cues.length;
      q('progress').textContent=message;
      q('clear').hidden=!editing;
      if(!editing)return;
      q('list').replaceChildren();
      player.cues.forEach((item,i)=>{
        const li=document.createElement('li'),remove=document.createElement('button');
        li.textContent=(i+1)+'・'+item.label+'・'+item.dwell+' 秒';
        remove.textContent='移除';remove.setAttribute('aria-label','移除鏡頭 '+(i+1));
        remove.onclick=()=>{player.remove(i);saveList();paint('已移除鏡頭');};
        li.append(remove);q('list').append(li);
      });
    }
    let error='',caption='',stored=[],lastTicket=null,refused='',note='';
    const named=i=>note+(i+1)+' / '+player.cues.length+'　'+player.cues[i].label;
    try{const raw=localStorage.getItem(DIRECTOR_KEY);if(raw){const parsed=JSON.parse(raw);stored=validateDirectorList(parsed,actions,shotIds);
      if(!Array.isArray(parsed)||parsed.length!==stored.length)localStorage.removeItem(DIRECTOR_KEY);}}
    catch{try{localStorage.removeItem(DIRECTOR_KEY);}catch{}}
    function saveList(){try{localStorage.setItem(DIRECTOR_KEY,JSON.stringify(player.cues));}catch{error='無法儲存鏡頭清單';}}
    player=createDirectorState((item,i)=>{
      const skip=why=>{error=why;refused=why;return 'skip';};
      const why=cameraChoice.pick?.(item.shot);
      if(why)return skip(why);
      const action=actions.find(a=>a.text===item.text);
      cueing=true;
      let cue;
      try{cue=cueShot(action,ctx);}finally{cueing=false;}
      const {ticket,waitFor}=cue;
      lastTicket=ticket;
      if(!ticket||ticket.state==='fail')return skip(ticket?.detail||'目前無法開始活動');
      note=refused?refused+'，已跳過・':'';refused='';
      caption=named(i);
      return {waitFor,ticket};
    },{cues:stored});
    function release(){
      if(host.hasAttribute('data-director-paused')){
        host.removeAttribute('data-director-paused');host.removeAttribute('data-home-paused');
      }
    }
    function reset(){
      release();player.stop();
      if(prior!==undefined){cameraChoice.pick?.(prior);prior=undefined;}
    }
    // The message stays in the small strip for a moment, then the dialog goes.
    function ended(message){
      reset();paint(message);dialog.classList.add('running');
      q('edit').hidden=false;
      clearTimeout(closing);
      closing=setTimeout(()=>{if(player.state==='editing'&&dialog.classList.contains('running'))dialog.close();},4000);
    }
    // Anything asked for while it plays wins: say so, then let the command have the house.
    globalThis.addEventListener?.('home3d:order',()=>{if(!cueing&&player.state!=='editing'&&dialog.open)ended('收到你的指令，導演播放已結束');});
    function begin(replay){
      clearTimeout(closing);
      release();error='';
      prior??=cameraChoice.id;
      refused=note='';
      if(replay?player.replay():player.play())paint(caption);
      else{reset();paint(error||'請先加入鏡頭');}
    }
    q('add').onclick=()=>{
      const action=actions[q('action').selectedIndex],shot=q('shot');
      const added=player.add({text:action.text,shot:shot.value,dwell:Number(q('dwell').value),
        label:action.zh+'・'+shot.selectedOptions[0].text});
      if(!added){paint('最多儲存 8 個鏡頭');return;}
      saveList();
      paint('已加入 '+player.cues.length+' 個鏡頭');
    };
    q('play').onclick=()=>begin(false);
    q('replay').onclick=()=>begin(true);
    q('pause').onclick=()=>{
      player.pause();
      host.setAttribute('data-director-paused','');host.setAttribute('data-home-paused','');
      paint('已暫停・'+caption);
    };
    q('edit').onclick=()=>{clearTimeout(closing);reset();paint('編輯鏡頭');};
    q('clear').onclick=()=>{player.stop();for(let i=player.cues.length-1;i>=0;i--)player.remove(i);try{localStorage.removeItem(DIRECTOR_KEY);}catch{}paint('已清除已儲存鏡頭');};
    q('close').onclick=()=>dialog.close();
    dialog.onclose=()=>{reset();ctx=null;};
    return {
      open(){clearTimeout(closing);paint(player.cues.length?'共 '+player.cues.length+' 個鏡頭':'選擇活動、鏡頭和停留時間');dialog.showModal();},
      tick(dt){
        if(lastTicket?.state==='fail')error=lastTicket.detail||'活動未能開始';
        const result=player.tick(dt,shotActivity(ctx));
        if(result==='waiting'&&!q('progress').textContent.startsWith('正在前往'))paint('正在前往活動位置，最多等候 45 秒・'+caption);
        if(result==='timeout-next'){
          note='';caption=named(player.index);
          paint((error||'活動等候逾時')+'，已跳過並繼續：'+caption);
        }
        if(result==='started'){caption=named(player.index);paint(caption);}
        if(result==='next')paint(caption);
        if(result==='cancelled')ended('已停止播放');
        if(result==='finished'||result==='failed'||result==='timeout'){reset();paint(result==='finished'?'播放完成':result==='timeout'?(error||'活動等候逾時，序列已結束'):error);}
      }
    };
  }
  let ui;
  host.openDirector=context=>{
    if(!available()||host.classList.contains('cinema')||context.fpv.workoutState)return toast('請先結束目前活動');
    ctx=context;ui??=build();ui.open();
  };
  return {get playing(){return !!player?.playing;},tick(dt){if(!document.hidden)ui?.tick(dt);}};
}
