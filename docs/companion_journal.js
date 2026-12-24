import {captureView,quietReason,reelFrames,createReelPlayer} from './life_timeline.js';
import {cameraChoice} from './camera_choice.js';

const key='home3d.companion.today.v1';
const pad=n=>String(n).padStart(2,'0');
// The home is in Taipei whatever the device is set to.
const taipei=d=>new Date(d.getTime()+8*3600000);
const dateKey=d=>{const t=taipei(d);return [t.getUTCFullYear(),pad(t.getUTCMonth()+1),pad(t.getUTCDate())].join('-');};
const time=d=>{const t=taipei(d);return pad(t.getUTCHours())+':'+pad(t.getUTCMinutes());};
// Books written before this carry the device's date.
const deviceKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const photoOK=s=>typeof s==='string'&&s.length<180000&&/^data:image\/jpeg;base64,[\w+/=]+$/.test(s);
const homeScenes={tv:'看電視',desk:'用電腦',cook:'煮飯',read:'看書',coffee:'喝咖啡',drink:'喝水',balcony:'澆花',music:'聽音樂',phone:'接電話',pad:'看 iPad'};
const kinds={life:'生活',fitness:'運動',walk:'散步',play:'玩耍',nap:'小睡'};
const oldCommand=(text,kind)=>{
  const scene=Object.entries(homeScenes).find(([,label])=>text==='主人'+label);
  if(scene)return ({tv:'看電視',desk:'用電腦',cook:'煮飯',read:'看書',coffee:'泡咖啡',drink:'喝水',balcony:'澆花',music:'聽音樂',phone:'接電話',pad:'看 iPad'})[scene[0]];
  if(text==='主人帶瑪吉、莎拉出門散步')return '散步';
  if(text==='主人開始運動'||text==='主人開始原地超慢跑')return '開始健身';
  if(text==='主人躺下休息')return '睡覺';
  if(kind==='nap')return text.startsWith('莎拉')?'莎拉趴下':'瑪吉趴下';
  if(kind==='play')return (text.startsWith('莎拉')?'莎拉':'瑪吉')+'去玩玩';
  return undefined;
};
export function dailyBook(storage=()=>localStorage,now=()=>new Date()){
  let day=dateKey(now()),entries=[],photos=[],active=new Set(),enabled=true,persistent=true;
  try{
    const old=JSON.parse(storage().getItem(key)||'null');
    enabled=old?old.enabled!==false:true;
    if(old&&(old.day===day||!old.zone&&old.day===deviceKey(now()))){
      entries=old.entries.filter(e=>Object.hasOwn(kinds,e?.kind)&&typeof e.text==='string'&&typeof e.time==='string').slice(-80)
        .map(e=>({time:e.time,kind:e.kind,text:e.text,...(typeof e.command==='string'?{command:e.command}:oldCommand(e.text,e.kind)?{command:oldCommand(e.text,e.kind)}:{}),...(validView(e.view)?{view:{eye:[...e.view.eye],aim:[...e.view.aim],choice:e.view.choice}}:{}),highlighted:e.highlighted===true}));
      photos=old.photos.filter(p=>photoOK(p?.src)&&typeof p.time==='string').slice(-4);
    }else if(old)save();
  }catch{persistent=false;}
  function save(){
    try{storage().setItem(key,JSON.stringify({day,entries,photos,enabled,zone:'+08'}));persistent=true;}
    catch{persistent=false;}
  }
  function roll(){
    const next=dateKey(now());
    if(day!==next){day=next;active.clear();entries=[];photos=[];save();}
  }
  return {
    read(){roll();return {day,entries,photos,enabled,persistent};},
    toggle(){enabled=!enabled;active.clear();save();},
    highlight(entry){if(!entries.includes(entry))return;entry.highlighted=!entry.highlighted;save();},
    clear(){entries=[];photos=[];save();},
    record(rows,view){
      roll();
      if(!enabled)return;
      const next=new Set();
      let changed=false;
      for(const [id,kind,text,command] of rows){
        if(!Object.hasOwn(kinds,kind))continue;
        const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
        const stamp=time(now());
        const repeated=entries.some(e=>e.kind===kind&&e.text===text&&Math.abs(minute(stamp)-minute(e.time))<=2);
        if(!active.has(id)&&!next.has(id)&&!repeated){
          entries.push({time:stamp,kind,text,command,view:validView(view)?view:undefined});changed=true;
        }
        next.add(id);
      }
      active=next;
      if(changed){entries=entries.slice(-80);save();}
    },
    photo(src){
      roll();
      if(!photoOK(src))return;
      photos=[...photos,{src,time:time(now())}].slice(-4);save();
    }
  };
}
function validView(v){return v&&['eye','aim'].every(k=>Array.isArray(v[k])&&v[k].length===3&&v[k].every(Number.isFinite));}
const who=id=>id==='狗-1'?'瑪吉':id==='狗-2'?'莎拉':'狗狗';
export function activities({walking,move,owner,phase,lead,poses=[],toy}){
  if(walking)return [['walk','walk','主人帶瑪吉、莎拉出門散步','散步']];
  const rows=[];
  if(Object.hasOwn(homeScenes,owner))rows.push([owner,'life','主人'+homeScenes[owner],({tv:'看電視',desk:'用電腦',cook:'煮飯',read:'看書',coffee:'泡咖啡',drink:'喝水',balcony:'澆花',music:'聽音樂',phone:'接電話',pad:'看 iPad'})[owner]]);
  if(move)rows.push(['exercise','fitness',move==='jog'?'主人開始原地超慢跑':'主人開始運動','開始健身']);
  if(owner==='sleep')rows.push(['sleep','nap','主人躺下休息','睡覺']);
  if(toy)rows.push(['toy','play','狗狗在玩玩具','瑪吉去玩玩']);
  if(['throw','pick','carry','give','invite','search','find','pet'].includes(phase))
    rows.push(['play','play',who(lead)+(['search','find'].includes(phase)?'在找玩具':phase==='pet'?'享受摸摸':'在玩球'),(lead==='狗-2'?'莎拉':'瑪吉')+'去玩玩']);
  for(const p of poses){
    if(p.sofa==='sleep'||p.activity==='nest'||p.state==='down'&&!p.activity)
      rows.push([p.id,'nap',who(p.id)+(p.sofa==='sleep'?'在沙發上小睡':'趴下休息'),(p.id==='狗-2'?'莎拉':'瑪吉')+'趴下']);
  }
  return rows;
}
const SCENES={看電視:['tv'],用電腦:['desk'],煮飯:['cook'],看書:['read'],泡咖啡:['brew','coffee'],喝水:['drink'],
  澆花:['balcony'],聽音樂:['music'],接電話:['phone'],'看 iPad':['pad'],睡覺:['sleep']};
/** Re-enacts journal entries through the same commands. `stop` puts back what it changed. */
export function createEnactor(ctx,{camera=cameraChoice,doc=globalThis.document,now=()=>Date.now()}={}){
  let before,mine,walk=null,cueing=false;
  const walking=()=>!!doc.body.classList.contains('journey-active');
  // The walk's own 結束.
  const endWalk=()=>doc.querySelector?.('.journey-transport button:last-child')?.click();
  const ready=(e,ticket)=>{
    const scenes=SCENES[e.command];
    return scenes?scenes.includes(ctx.fpv?.ownerActivity?.id):e.kind==='walk'?walking():e.kind==='fitness'?!!ctx.fpv?.workoutState?.move
      // A run about the room is no game of the ball: its ticket says it is on.
      :e.kind==='play'?!!ctx.play?.game?.phase||['running','done'].includes(ticket.state)
      :e.kind==='nap'?!!ctx.dogs?.().some(p=>p.sofa==='sleep'||p.activity==='nest'||p.state==='down'):true;
  };
  function restore(){
    // A view he has since chosen himself stays.
    if(before!==undefined&&camera.id===mine)camera.pick?.(before);
    before=undefined;
  }
  function endOwnWalk(){
    if(!walk)return;
    if(walk.state==='running')walk.cancel?.();
    if(walking())endWalk();
    walk=null;
  }
  function begin(e,notice){
    if(!ctx.fpv.active&&!ctx.fpv.openLife?.()){notice('請先回家');return null;}
    if(ctx.fpv.cameraBlock?.()?.includes('第一人稱'))ctx.fpv.followOwner?.();
    const out=walking();
    let ticket;
    cueing=true;
    try{ticket=ctx.runActivity?.(e.command);}finally{cueing=false;}
    if(!ticket||ticket.state==='fail'){notice(ticket?.detail||'現在無法開始這個活動');return null;}
    if(e.kind==='walk'&&!out)walk=ticket;
    const until=now()+45000;
    return ()=>{
      if(ready(e,ticket)){
        const choice=e.view?.choice;
        if(e.kind!=='walk'&&e.kind!=='fitness'){
          before??=camera.id;
          camera.pick?.(choice&&choice!=='overview'?choice:'family');
          mine=camera.id;
        }
        return true;
      }
      if(now()<until&&!['fail','cancel'].includes(ticket.state))return false;
      notice(ticket.detail||'活動尚未就緒，保留目前生活畫面');return true;
    };
  }
  return {
    get cueing(){return cueing;},
    restore,
    stop(){endOwnWalk();restore();},
    /** Returns null, or a function that says when the picture is the one asked for. */
    enact(e,notice){
      const local=new Date(now()+8*3600000);
      const reason=quietReason(e.kind,local.getUTCHours()*60+local.getUTCMinutes());
      if(reason){notice(reason);return null;}
      if(!e.command){notice('這筆舊記錄沒有可重演的活動');return null;}
      if(e.kind==='walk'||!walking()){if(e.kind!=='walk')endOwnWalk();return begin(e,notice);}
      // Out on a walk nothing indoors can start: come home first.
      if(walk?.state==='running')walk.cancel?.();
      walk=null;
      endWalk();
      let after;
      const until=now()+15000;
      const step=()=>{
        if(after===undefined){
          if(walking()){
            if(now()<until)return false;
            notice('還在散步，保留目前畫面');return true;
          }
          after=begin(e,notice);
        }
        return after?after():true;
      };
      return step;
    }
  };
}
/** A walk takes the stage out of the page and back, which leaves an open dialog non-modal and off the screen. */
export function showBook(page){
  if(page.open&&!page.matches(':modal'))page.close();
  if(!page.open)page.showModal();
}
export function installJournal(ctx,openButton){
  const book=dailyBook();
  const page=document.createElement('dialog');
  page.id='companionBook';page.setAttribute('aria-label','今日生活回顧');
  page.innerHTML=`<header><div><small></small><h2>今天的生活時間線</h2></div><button aria-label="關閉回顧">×</button></header>
    <section class="daily-film" aria-label="每日短片"><h3>每日短片</h3><div class="film-frame" role="status" aria-live="polite">按播放，依序重演精選活動和顯示今日留影。</div>
    <div class="film-controls"><button type="button" data-film-play>播放</button><button type="button" data-film-pause>暫停</button><button type="button" data-film-replay>重播</button><button type="button" data-film-stop>停止</button></div></section>
    <p class="totals"></p><article><ol aria-label="今日活動時間線"></ol><section class="still-gallery" aria-label="今日留影"></section></article>
    <footer><span></span><button></button><button>清除今天</button></footer>`;
  ctx.stage.append(page);
  const q=s=>page.querySelector(s),close=q('header button'),toggle=q('footer button:nth-of-type(1)'),clear=q('footer button:nth-of-type(2)');
  let player,oneShot;
  // The film and 看這一刻 each put back their own: closing the page for a jump must not undo the jump.
  const film=createEnactor(ctx),jumpTo=createEnactor(ctx);
  const dropJump=()=>{clearInterval(oneShot);jumpTo.restore();};
  const stopFilm=()=>{
    film.stop();
    player?.close();player=undefined;page.classList.remove('showing-reel');
    q('[data-film-play]').textContent='播放';
  };
  const playFilm=(restart=false)=>{
    const data=book.read(),frames=reelFrames(data.entries,data.photos),screen=q('.film-frame');
    if(!frames.length){screen.textContent='先精選一個活動或拍照，再播放每日短片。';return;}
    if(restart)stopFilm();
    page.classList.add('showing-reel');
    player??=createReelPlayer({frames,onEnd:()=>{stopFilm();screen.textContent='播放完成';if(page.open)showBook(page);},onFrame(frame,index){
      screen.replaceChildren();
      const caption=document.createElement('p');
      caption.textContent=frame.time+'　'+frame.title+'（'+(index+1)+'/'+frames.length+'）';screen.append(caption);
      if(frame.photo){const image=document.createElement('img');image.src=frame.photo;image.alt='今日留影';screen.prepend(image);return;}
      return film.enact({...frame,kind:frame.category},message=>{caption.textContent=message;});
    }});
    player.play();q('[data-film-play]').textContent='播放中';
  };
  const render=()=>{
    const {day,entries,photos,enabled,persistent}=book.read();
    q('small').textContent=day.replaceAll('-',' . ')+'　／　只存本機';
    q('.totals').textContent=Object.entries(kinds).map(([k,v])=>v+' '+entries.filter(e=>e.kind===k).length).join('　');
    q('ol').replaceChildren();q('.still-gallery').replaceChildren();
    if(!entries.length)q('ol').textContent='按「開始記錄」後，今天的活動會出現在這裡。';
    for(const e of [...entries].reverse()){
      const li=document.createElement('li'),stamp=document.createElement('time'),label=document.createElement('span');
      stamp.textContent=e.time;label.textContent=e.text;li.append(stamp,label);
      li.dataset.highlight=e.highlighted?'true':'false';
      const mark=document.createElement('button');mark.type='button';mark.textContent=e.highlighted?'取消精選':'精選';mark.setAttribute('aria-pressed',String(!!e.highlighted));mark.onclick=()=>{stopFilm();book.highlight(e);render();};li.append(mark);
      if(e.command){const jump=document.createElement('button');jump.type='button';jump.textContent='看這一刻';jump.setAttribute('aria-label','回到 '+e.time+' 的活動畫面');jump.onclick=()=>{
        stopFilm();
        page.close();
        clearInterval(oneShot);
        const ready=jumpTo.enact(e,message=>ctx.stage.homeNotice?.(message));
        if(ready&&!ready())oneShot=setInterval(()=>{if(ready())clearInterval(oneShot);},200);
      };li.append(jump);}
      q('ol').append(li);
    }
    if(!photos.length)q('.still-gallery').textContent='到「鏡頭」拍照，把這一刻留在本機相簿。';
    for(const p of [...photos].reverse()){
      const frame=document.createElement('figure'),img=document.createElement('img');
      img.src=p.src;img.alt='家中留影';frame.append(img,'家中留影　'+p.time);q('.still-gallery').append(frame);
    }
    q('footer span').textContent=persistent?'只存本機・最近四張縮圖':'儲存空間不足或不可用・變更僅留本頁';
    toggle.textContent=enabled?'暫停記錄':'開始記錄';
    clear.disabled=!entries.length&&!photos.length;
  };
  close.onclick=()=>page.close();
  page.addEventListener('close',stopFilm);
  q('[data-film-play]').onclick=()=>playFilm();
  q('[data-film-pause]').onclick=()=>{if(player){player.pause();q('[data-film-play]').textContent='繼續';}};
  q('[data-film-replay]').onclick=()=>playFilm(true);
  q('[data-film-stop]').onclick=()=>{stopFilm();q('.film-frame').textContent='短片已停止。';showBook(page);};
  toggle.onclick=()=>{book.toggle();render();};
  clear.onclick=()=>{if(confirm('清除今日手帳和縮圖？')){stopFilm();book.clear();q('.film-frame').textContent='已清除今天的記錄';render();}};
  openButton.onclick=()=>{dropJump();render();showBook(page);};
  window.addEventListener('home3d:open-timeline',()=>{dropJump();render();showBook(page);});
  // Something else asked for: the view he had before 看這一刻 comes back.
  window.addEventListener('home3d:order',()=>{if(!jumpTo.cueing&&!film.cueing)dropJump();});
  ctx.stage.addEventListener('home3d:cinema-shot',e=>{
    try{
      const canvas=e.detail,small=document.createElement('canvas');
      small.width=360;small.height=Math.max(1,Math.round(360*canvas.height/canvas.width));
      small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);
      book.photo(small.toDataURL('image/jpeg',.76));
    }catch{/* A failed thumbnail must not interrupt the original photograph. */}
  });
  setInterval(()=>{
    if(document.hidden||player||!book.read().enabled||ctx.stage.classList.contains('cinema'))return;
    const before=book.read().entries.at(-1);
    book.record(activities({walking:document.body.classList.contains('journey-active'),
      move:ctx.fpv.workoutState?.move,owner:ctx.fpv.ownerActivity?.id,phase:ctx.play.game.phase,
      lead:ctx.play.game.lead,poses:ctx.dogs?.().filter(p=>ctx.visible(p.id)),toy:ctx.tug?.()}),
      {...(captureView(ctx.camera,ctx.controls)||{}),choice:cameraChoice.id});
    if(page.open&&before!==book.read().entries.at(-1))render();
  },1000);
}
