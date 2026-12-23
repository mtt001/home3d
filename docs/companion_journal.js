import {captureView,restoreView,reelFrames,createReelPlayer} from './life_timeline.js';

const key='home3d.companion.today.v1';
const pad=n=>String(n).padStart(2,'0');
const dateKey=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const time=d=>pad(d.getHours())+':'+pad(d.getMinutes());
const photoOK=s=>typeof s==='string'&&s.length<180000&&/^data:image\/jpeg;base64,[\w+/=]+$/.test(s);
const homeScenes={tv:'看電視',desk:'用電腦',cook:'煮飯',read:'看書',coffee:'喝咖啡',drink:'喝水',balcony:'澆花',music:'聽音樂',phone:'接電話',pad:'看 iPad'};
const kinds={life:'生活',fitness:'運動',walk:'散步',play:'玩耍',nap:'小睡'};
export function dailyBook(storage=()=>localStorage,now=()=>new Date()){
  let day=dateKey(now()),entries=[],photos=[],active=new Set(),enabled=false,persistent=true;
  try{
    const old=JSON.parse(storage().getItem(key)||'null');
    enabled=old?old.enabled!==false:false;
    if(old?.day===day){
      entries=old.entries.filter(e=>Object.hasOwn(kinds,e?.kind)&&typeof e.text==='string'&&typeof e.time==='string').slice(-80)
        .map(e=>({time:e.time,kind:e.kind,text:e.text,...(validView(e.view)?{view:{eye:[...e.view.eye],aim:[...e.view.aim]}}:{}),highlighted:e.highlighted===true}));
      photos=old.photos.filter(p=>photoOK(p?.src)&&typeof p.time==='string').slice(-4);
    }else if(old)save();
  }catch{persistent=false;}
  function save(){
    try{storage().setItem(key,JSON.stringify({day,entries,photos,enabled}));persistent=true;}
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
      for(const [id,kind,text] of rows){
        if(!Object.hasOwn(kinds,kind))continue;
        if(!active.has(id)&&!next.has(id)){entries.push({time:time(now()),kind,text,view:validView(view)?view:undefined});changed=true;}
        next.add(id);
      }
      active=next;
      if(changed){entries=entries.slice(-80);save();}
    },
    photo(src){
      roll();
      if(!enabled||!photoOK(src))return;
      photos=[...photos,{src,time:time(now())}].slice(-4);save();
    }
  };
}
function validView(v){return v&&['eye','aim'].every(k=>Array.isArray(v[k])&&v[k].length===3&&v[k].every(Number.isFinite));}
const who=id=>id==='狗-1'?'瑪吉':id==='狗-2'?'莎拉':'狗狗';
export function activities({walking,move,owner,phase,lead,poses=[],toy}){
  if(walking)return [['walk','walk','主人帶瑪吉、莎拉出門散步']];
  const rows=[];
  if(Object.hasOwn(homeScenes,owner))rows.push([owner,'life','主人'+homeScenes[owner]]);
  if(move)rows.push(['exercise','fitness',move==='jog'?'主人開始原地超慢跑':'主人開始運動']);
  if(owner==='sleep')rows.push(['sleep','nap','主人躺下休息']);
  if(toy)rows.push(['toy','play','狗狗在玩玩具']);
  if(['throw','pick','carry','give','invite','search','find','pet'].includes(phase))
    rows.push(['play','play',who(lead)+(['search','find'].includes(phase)?'在找玩具':phase==='pet'?'享受摸摸':'在玩球')]);
  for(const p of poses){
    if(p.sofa==='sleep'||p.activity==='nest'||p.state==='down'&&!p.activity)
      rows.push([p.id,'nap',who(p.id)+(p.sofa==='sleep'?'在沙發上小睡':'趴下休息')]);
  }
  return rows;
}
export function installJournal(ctx,openButton){
  const book=dailyBook();
  const page=document.createElement('dialog');
  page.id='companionBook';page.setAttribute('aria-label','今日生活回顧');
  page.innerHTML=`<header><div><small></small><h2>今天的生活時間線</h2></div><button aria-label="關閉回顧">×</button></header>
    <section class="daily-film" aria-label="每日短片"><h3>每日短片</h3><div class="film-frame" role="status" aria-live="polite">精選活動和今日留影會在這裡播放。</div>
    <div class="film-controls"><button type="button" data-film-play>播放</button><button type="button" data-film-pause>暫停</button><button type="button" data-film-replay>重播</button></div></section>
    <p class="totals"></p><article><ol aria-label="今日活動時間線"></ol><section class="still-gallery" aria-label="今日留影"></section></article>
    <footer><span></span><button></button><button>清除今天</button></footer>`;
  ctx.stage.append(page);
  const q=s=>page.querySelector(s),close=q('header button'),toggle=q('footer button:nth-of-type(1)'),clear=q('footer button:nth-of-type(2)');
  let player;
  const stopFilm=()=>{player?.close();player=undefined;};
  const playFilm=(restart=false)=>{
    const data=book.read(),frames=reelFrames(data.entries,data.photos),screen=q('.film-frame');
    if(!frames.length){screen.textContent='今天還沒有活動或留影。開始記錄後，精選活動會成為短片片段。';return;}
    if(restart||!player){player?.close();player=createReelPlayer({frames,onFrame(frame,index){
      screen.replaceChildren();
      const caption=document.createElement('p');caption.textContent=`${frame.time}　${frame.title}（${index+1}/${frames.length}）`;screen.append(caption);
      if(frame.photo){const image=document.createElement('img');image.src=frame.photo;image.alt='今日生活短片中的家中留影';screen.prepend(image);}
    }});}
    player.play();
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
      if(e.view){const jump=document.createElement('button');jump.type='button';jump.textContent='看這一刻';jump.setAttribute('aria-label','回到 '+e.time+' 的活動畫面');jump.onclick=()=>{
        if(restoreView(ctx,e.view))page.close();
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
  q('[data-film-pause]').onclick=()=>player?.pause();
  q('[data-film-replay]').onclick=()=>playFilm(true);
  toggle.onclick=()=>{book.toggle();render();};
  clear.onclick=()=>{if(confirm('清除今日手帳和縮圖？')){stopFilm();book.clear();q('.film-frame').textContent='已清除今天的記錄';render();}};
  openButton.onclick=()=>{render();page.showModal();};
  window.addEventListener('home3d:open-timeline',()=>{render();page.showModal();});
  ctx.stage.addEventListener('home3d:cinema-shot',e=>{
    if(!book.read().enabled)return;
    try{
      const canvas=e.detail,small=document.createElement('canvas');
      small.width=360;small.height=Math.max(1,Math.round(360*canvas.height/canvas.width));
      small.getContext('2d').drawImage(canvas,0,0,small.width,small.height);
      book.photo(small.toDataURL('image/jpeg',.76));
    }catch{/* A failed thumbnail must not interrupt the original photograph. */}
  });
  setInterval(()=>{
    if(document.hidden||!book.read().enabled||ctx.stage.classList.contains('cinema'))return;
    const before=book.read().entries.at(-1);
    book.record(activities({walking:document.body.classList.contains('journey-active'),
      move:ctx.fpv.workoutState?.move,owner:ctx.fpv.ownerActivity?.id,phase:ctx.play.game.phase,
      lead:ctx.play.game.lead,poses:ctx.dogs?.().filter(p=>ctx.visible(p.id)),toy:ctx.tug?.()}),
      captureView(ctx.camera,ctx.controls));
    if(page.open&&before!==book.read().entries.at(-1))render();
  },1000);
}
