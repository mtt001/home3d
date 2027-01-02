import {activities} from './activity_panel.js';
import {installGather} from './family_gather.js';
import {CHOICES,cameraChoice,storedPlaces} from './camera_choice.js';
import {isTap} from './indoor_gestures.js';
import {FITNESS} from './avatar_exercise.js';
import {OUTFITS,outfitChoice} from './outfit_choice.js';
import {cardActions,placeCard,covers} from './tap_card.js';
import {readFolded,saveFolded,forgetPrefs} from './menu_prefs.js';
import {homeSeasons,CHOICES as SEASONS} from './seasons_home.js';

const PLACE_ROWS=CHOICES.filter(c=>['living','kitchen','window'].includes(c[0]));
/** The bottom button says which camera is on: 鏡頭：全家. */
export const cameraLabel=id=>id==='auto'?'鏡頭':'鏡頭：'+CHOICES.find(c=>c[0]===id)?.[1];
export const tabs=[
  ['life','生活','M2 11 12 2l10 9M5 9v12h5v-8h4v8h5V9'],
  ['dogs','狗狗','M8 12Q12 7 16 12L20 17Q22 23 16 21Q12 19 8 21Q2 23 4 17ZM3 7a2 2.5 0 1 0 .1 0M9 2a2 2.5 0 1 0 .1 0M15 2a2 2.5 0 1 0 .1 0M21 7a2 2.5 0 1 0 .1 0'],
  ['exercise','運動','M1 12h5l3-9 5 18 3-9h6'],
  ['walk','散步','M14 2a2 2 0 1 0 .1 0M5 12l3-4 5-1 4 5h4M13 7l-3 7 6 3 1 5M10 14l-3 5-4 2'],
  ['camera','鏡頭','M2 7h5l2-3h6l2 3h5v13H2ZM12 9a4 4 0 1 0 .1 0'],
  ['more','更多','M4 11a1 1 0 1 0 .1 0M12 11a1 1 0 1 0 .1 0M20 11a1 1 0 1 0 .1 0']
];
const dogs=['瑪吉','莎拉','一起'];
export const dogWords={call:'叫過來',pet:'摸摸頭',fetch:'丟球',search:'找玩具',meal:'開飯',sit:'坐下',romp:'去玩玩',spin:'轉一圈',groom:'梳毛',wipe:'擦腳',
  shake:'握手',wait:'等一下',hide:'藏零食',photo:'合照',toys:'收玩具'};
const activity=key=>activities.find(a=>a.key===key);
export function dogText(key,i){
  const verb=key==='pet'?'摸摸頭':activity(key)?.text||dogWords[key];
  return (i===2?'兩隻狗':dogs[i])+verb;
}
export function furnitureActions(name){
  if(/沙發/.test(name))return ['seat','tv','pad','read'];
  if(/客廳桌/.test(name))return ['coffee','read','wipe'];
  if(/茶几/.test(name))return ['coffee','read'];
  if(/電視/.test(name))return ['tv'];
  if(/冰箱/.test(name))return ['fridge'];
  if(/咖啡/.test(name))return ['coffee'];
  if(/書桌|電腦/.test(name))return ['desk','read'];
  if(/床/.test(name))return ['sleep'];
  if(/爐|流理台/.test(name))return ['cook'];
  if(/狗.*碗|飼料|琺瑯碗/.test(name))return ['meal'];
  if(/椅/.test(name))return ['seat'];
  if(/植栽|盆栽/.test(name))return ['balcony'];
  return [];
}
// [row name (else the button's own), which button, it only switches something]
export const TOYS=[['藏玩具','[data-play=place]'],['休息','[data-play=stop]'],
  ['','[aria-label$="狗叫聲"]',true],['測試聲音','.bark-test',true],['','.needs-toggle',true],['','.routine-toggle',true]];
const plain=text=>text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu,'').trim();
export const links={
  more:[['指令','[aria-controls=nlPanel]'],
    ['全螢幕','#bfs'],['設定與聲音','.settings-key'],['配置鎖定','#layoutLock'],['復原配置','#layoutUndo'],
    ['還原預設配置','#layoutReset'],['AR 檢視','#bar'],['重新載入','#siteReload'],['操作說明','[data-do=help]']],
  camera:[['⟲ 自動視角','.fpv-orbit button:last-child'],['拉近','.fpv-orbit button[aria-label="拉近"]'],['拉遠','.fpv-orbit button[aria-label="拉遠"]'],
    ['切換人稱','.fpv-events .avatar'],['狗狗視角','.fpv-events .dog-view'],['退出走動','[data-action=exit]']],
  life:[['生活模式','[data-action=life]'],['窗外景觀','.window-lean button'],['腳步聲','[data-action=footstep]']],
  dogs:[['雙牽繩','.fpv-events .leashes'],['狗狗活動','#bdogs']]
};
// Native clicks still carry keyboard and assistive-technology activation (detail 0).
// A pointer that left the target and came back must not turn a scroll into an action.
// What he is busy with, for 暫停 and 結束: also while he is still walking there, or between two spots.
export const ownerDoing=fpv=>fpv.ownerActivity?.id||fpv.ownerScene||null;
export function guardClicks(root,events=window){
  const down=new Map();
  let accepted=false;
  events.addEventListener('pointerdown',e=>{
    if(e.isPrimary)down.clear();
    for(const p of down.values())p.drag=true;
    down.set(e.pointerId,{start:e.timeStamp,x:e.clientX,y:e.clientY,drag:down.size>0||!root.contains(e.target)});
    accepted=false;
  },true);
  events.addEventListener('pointermove',e=>{
    const p=down.get(e.pointerId);
    if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>=8)p.drag=true;
  },true);
  function release(e){
    const p=down.get(e.pointerId);
    accepted=!!p&&isTap(p,e,true);
    down.delete(e.pointerId);
  }
  events.addEventListener('pointerup',release,true);
  events.addEventListener('pointercancel',release,true);
  root.addEventListener('click',e=>{
    if(e.detail&&!accepted){e.preventDefault();e.stopImmediatePropagation();}
    accepted=false;
  },true);
}
// Speech support is detected by the command module, which may load after the menu.
// Keep its live button, keyboard behaviour and recognizer as the single source of truth.
export function placeMic(stage,dock){
  const mic=dock.querySelector('.mic-toggle');
  if(!mic)return false;
  mic.dataset.ui='';
  mic.setAttribute('aria-label','語音');
  stage.append(mic);
  return true;
}
const title=Object.fromEntries(tabs);
const dogKey='home3d.menu.dog';
export function installMenu(ctx,controls,project){
  if(!controls||new URLSearchParams(location.search).get('menu')==='classic')return;
  const {stage,fpv,play}=ctx,{dock,show,indoors}=controls;
  const q=s=>document.querySelector(s);
  stage.dataset.six='';
  const root=document.createElement('div');
  root.className='six';root.dataset.ui='';
  root.innerHTML=`<div class="now"><strong></strong><span></span></div>
    <div class="transport"><button>‹ 返回</button><button hidden>暫停</button><button hidden>結束</button></div>
    <nav aria-label="家中操作">${tabs.map(([id,label,path])=>`<button data-tab="${id}" aria-expanded="false" aria-controls="sixPanel"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>${label}</button>`).join('')}<button class="fold" aria-label="收合選單">⌄</button></nav>
    <button class="unfold" hidden aria-label="打開選單">⌃ 選單</button>
    <div class="card" hidden role="group" aria-labelledby="cardTitle"><div><strong id="cardTitle"></strong><button aria-label="關閉選單">×</button></div><div class="acts"></div></div>
    <section hidden id="sixPanel" aria-labelledby="sixTitle"><div><strong id="sixTitle"></strong><button aria-label="關閉選單">×</button></div><div class="choices"></div></section>`;
  stage.append(root);guardClicks(root);
  function attachMic(){
    if(!placeMic(stage,dock))return false;
    const mic=stage.querySelector('.mic-toggle');
    guardClicks(mic);
    mic.addEventListener('click',close);
    return true;
  }
  if(!attachMic()){
    const observer=new MutationObserver(()=>{
      if(attachMic()||dock.classList.contains('with-command'))observer.disconnect();
    });
    observer.observe(dock.querySelector('nav'),{childList:true});
  }
  const panel=root.querySelector('section'),list=panel.lastElementChild;
  const nav=root.querySelector('nav'),heading=panel.querySelector('strong');
  const tabButtons=[...nav.querySelectorAll('[data-tab]')];
  const card=root.querySelector('.card'),acts=card.lastElementChild;
  const unfold=root.querySelector('.unfold');
  let tapped;
  function fold(folded){
    close();nav.hidden=folded;unfold.hidden=!folded;stage.toggleAttribute('data-folded',folded);
  }
  const [back,pause,end]=root.querySelectorAll('.transport button');
  pause.setAttribute('aria-pressed','false');
  let dog=2,opener,ticket,selected,openedDuring,previous='';
  try{const saved=localStorage.getItem(dogKey);if(dogs.includes(saved))dog=dogs.indexOf(saved);}catch{}
  function remember(i){
    dog=i;try{localStorage.setItem(dogKey,dogs[i]);}catch{}
    const who=q('#dogActions select');if(who)who.value=i===2?'':'狗-'+(i+1);
  }
  function closeCard(){card.hidden=true;tapped=null;}
  // The 「狗叫」 page (bark_menu.js) and the 「測試聲音」 page (sound_menu.js) come on their first
  // opening; leaving one stops what it was playing.
  let barks,sounds,barkPage=0;
  function leaveBarks(){barkPage++;delete panel.dataset.barks;barks?.leave();sounds?.leave();}
  function showBarks(){
    const at=++barkPage;
    import('./bark_menu.js').then(m=>{
      if(at!==barkPage||panel.hidden)return;
      barks??=m.createBarkPage({ctx,list,heading,row,close,execute,send:key=>send(dogText(key,dog)),
        dog:()=>dog,remember,back:()=>open('dogs')});
      barks.show();panel.dataset.barks='';
    }).catch(()=>stage.homeNotice?.('狗叫頁面載入失敗，請再試一次'));
  }
  function showSounds(){
    leaveBarks();
    const at=barkPage;
    import('./sound_menu.js').then(m=>{
      if(at!==barkPage||panel.hidden)return;
      sounds??=m.createSoundPage({list,heading,row,back:()=>{leaveBarks();toys();},
        barks:()=>{leaveBarks();showBarks();}});
      sounds.show();panel.dataset.barks='';
    }).catch(()=>stage.homeNotice?.('測試聲音頁面載入失敗，請再試一次'));
  }
  function close(){
    closeCard();leaveBarks();
    panel.hidden=true;delete stage.dataset.menuPanel;
    for(const b of nav.querySelectorAll('[data-tab]'))b.setAttribute('aria-expanded','false');
    if(panel.contains(document.activeElement))opener?.focus({preventScroll:true});
  }
  function resume(){stage.removeAttribute('data-home-paused');pause.textContent='暫停';pause.setAttribute('aria-pressed','false');}
  function resetPreferences(){
    fpv.menuZoom=1;
    fpv.resetBeatVolume();
    const smooth=q('[data-smooth]');
    if(smooth?.checked)smooth.click();
    const ceiling=q('.settings-sheet [name=ceiling]');
    if(ceiling){ceiling.value='auto';ceiling.onchange();}
    forgetPrefs();homeSeasons()?.set('auto');
    fold(false);stage.homeNotice('已恢復預設');
  }
  function confirmReset(){
    heading.textContent='恢復預設？';
    list.replaceChildren();
    const note=document.createElement('p');note.textContent='鏡距、畫質、音量、選單收合和散步出門的完整版會回到預設。家具、鏡頭位置和衣服不變。';list.append(note);
    row('確定恢復',resetPreferences);
    row('取消',close);
  }
  function stop(){
    resume();close();barks?.cancel();
    if(fpv.ownerActivity?.id==='tv'&&!fpv.ownerScene)q('[data-action=tv]')?.click();
    ctx.runActivity?.('停止');
    if(play.game.phase)q('[data-play=stop]')?.click();
    ticket=null;
  }
  function execute(fn){
    resume();
    const t=fn();
    if(t?.state==='fail'){stage.homeNotice?.(t.detail);return t;}
    if(t?.state)ticket=t;
    close();
    return t;
  }
  function send(text){
    if(!ctx.runActivity){stage.homeNotice?.('指令尚未就緒');return;}
    return execute(()=>ctx.runActivity(text));
  }
  function row(label,fn,parent=list){
    const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;parent.append(b);return b;
  }
  function shortcut(label,selector){
    const target=q(selector);
    if(!target)return;
    const leave=fpv.active&&['#bar','#layoutLock','#layoutUndo','#layoutReset','#bdogs'].includes(selector);
    const b=row(label,()=>{
      if(leave)fpv.setActive(false);
      close();
      if(selector==='.fpv-events .dog-view'&&q('.fpv-events .avatar[aria-pressed=true]'))q('.fpv-events .avatar').click();
      target.click();
    });
    b.disabled=target.disabled&&!(leave&&target.closest('.tools'));
    if(target.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',target.getAttribute('aria-pressed'));
  }
  function original(group,extra){
    if(group==='scene'&&fpv.active)fpv.setActive(false);
    close();show(group);
    const target=extra&&q(extra);
    if(target&&target.getAttribute('aria-expanded')!=='true')target.click();
    (target||dock.querySelector('.dock-sheet button:not([hidden])'))?.focus({preventScroll:true});
  }
  function life(key){
    if(key==='seat')return row('坐下',()=>execute(()=>{if(!indoors()||!fpv.sitAt(selected))stage.homeNotice?.('這裡無法入座');}));
    if(key==='desk')return row('用電腦',()=>send('用電腦'));
    if(key==='crouch')return shortcut('蹲下／站起','[data-act=crouch]');
    if(key==='eat'){
      row('吃飯',()=>execute(()=>fpv.startScene('eat','主人吃飯')));
      for(const [id,text] of [['breakfast','吃早餐'],['noodles','吃麵'],['fruit','吃水果']])row(text,()=>execute(()=>fpv.startScene(id,'主人'+text)));
      return;
    }
    if(key==='tea')return row('泡茶',()=>execute(()=>fpv.startScene('tea','泡茶')));
    if(key==='facewash')return row('洗臉',()=>execute(()=>fpv.startScene('facewash','洗臉')));
    if(key==='trash')return row('倒垃圾',()=>execute(()=>fpv.startScene('trash','倒垃圾')));
    if(key==='wipe')return row('擦桌子',()=>execute(()=>fpv.startScene('wipe','擦桌子')));
    if(key==='tidy')return row('整理客廳',()=>execute(()=>fpv.startScene('tidy','整理客廳')));
    if(key==='vacuum')return row('吸地板',()=>execute(()=>fpv.startScene('vacuum','吸地板')));
    if(key==='laundry')return row('晾衣服',()=>execute(()=>fpv.startScene('laundry','晾衣服')));
    if(key==='takein')return row('收衣服',()=>execute(()=>fpv.startScene('takein','收衣服')));
    if(key==='bed')return row('整理床鋪',()=>execute(()=>fpv.startScene('bed','整理床鋪')));
    const a=activity(key);
    row(a.zh,()=>send(a.text));
  }
  function currentAction(){
    return stage.dataset.fpvWorkout==='1'?'workout':play.game.phase?'dog':fpv.ownerActivity?.id;
  }
  function open(tab,item){
    closeCard();leaveBarks();
    openedDuring=currentAction();
    show('');selected=item;
    if(q('#nlPanel:not([hidden])'))q('[aria-controls=nlPanel]').click();
    stage.dataset.menuPanel=tab;
    for(const b of tabButtons)b.setAttribute('aria-expanded',String(b.dataset.tab===tab));
    opener=nav.querySelector('[data-tab='+tab+']')||nav.firstElementChild;
    heading.textContent=item?.name||title[tab];
    list.replaceChildren();panel.hidden=false;panel.classList.toggle('left',project()>0);
    // By keyboard or VoiceOver the focus was on the tab: take it into the panel. Closing gives it back.
    if(nav.contains(document.activeElement))panel.querySelector('button').focus({preventScroll:true});
    if(tab==='life'){
      if(!item||item.owner)outfits();
      if(!item||item.owner)row('今天的安排',()=>{close();window.dispatchEvent(new Event('home3d:open-day'));});
      if(!item||item.owner)row('今日生活回顧',()=>{close();window.dispatchEvent(new Event('home3d:open-timeline'));});
      for(const key of item&&!item.owner?furnitureActions(item.name):['tv','pad','read','coffee','juice','drink','desk','cook','fridge','balcony','phone','music','tidy','wipe','trash','facewash','tea','vacuum','laundry','takein','bed','crouch','sleep'])life(key);
      if(item?.owner)row('運動',()=>open('exercise'));
      if(item&&!item.owner)row('查看家具',()=>{close();ctx.inspect(item);});
    }
    if(tab==='dogs'){
      const group=document.createElement('div');group.className='who';group.role='group';group.setAttribute('aria-label','選擇狗狗');list.append(group);
      dogs.forEach((name,i)=>row(name,()=>{remember(i);for(const b of group.children)b.setAttribute('aria-pressed',String(b.textContent===name));},group).setAttribute('aria-pressed',String(i===dog)));
      for(const [key,label] of Object.entries(dogWords)){
        row(label,()=>{send(dogText(key,dog));});
        if(key==='call')row('狗叫',showBarks);
        if(key==='meal')row('換水',()=>send('換水'));
        if(key==='sit')row('上沙發',()=>send((dog===2?'兩隻狗':dogs[dog])+'上沙發'));
      }
      for(const [kind,label] of [['bath','洗澡'],['dry','吹毛']])row(label,()=>execute(()=>ctx.care?.command(kind,dog)));
      for(const [kind,label] of ctx.care?.holding?[['putdown','放下'],['lap','抱著坐沙發']]:[['hold','抱起']])
        row(label,()=>execute(()=>ctx.care?.command(kind,dog)));
      row('一起看窗外',()=>execute(()=>ctx.care?.command('together')));
      row('狗狗記憶',()=>showDogMemory());
      row('帶路',()=>{if(indoors())original('people','.dog-guide .toggle');});
      row('玩具與聲音',()=>toys());
    }
    if(tab==='exercise'){
      row('運動紀錄・Workout history',()=>{
        close();
        import('./workout_history.js').then(({openWorkoutHistory})=>{
          openWorkoutHistory({onReplay:id=>execute(()=>fpv.chooseExercise(id,{replay:true}))});
        }).catch(()=>stage.homeNotice?.('運動紀錄載入失敗，請再試一次'));
      });
      row('健身',()=>send('開始健身'));
      const sets=list=>{for(const [id,label] of list)row(label,()=>execute(()=>fpv.chooseExercise(id+'-set')));};
      sets([['baduanjin','八段錦'],['taichi','太極'],['yoga','瑜伽'],['dynamic','動態伸展']]);
      sets([['legs','練腿部'],['core','練核心'],['upper','練上半身'],['neck','練肩頸']]);
      for(const m of FITNESS)row(m.name,()=>execute(()=>fpv.chooseExercise(m.id)));
      sets([['warmup','暖身'],['stretch','全身拉筋'],['mobility','肩髖拉筋'],['jog','超慢跑']]);
    }
    if(tab==='walk'){
      if(ctx.walk)row('開始散步',()=>send('開始散步'));
      shortcut('散步路線與紀錄','#hikeToggle');
      if(q('.journey-back:not([hidden])'))shortcut('回家','.journey-back');
    }
    if(tab==='camera'){
      row('導演模式',()=>{
        if(!stage.openDirector||!ctx.runActivity)return stage.homeNotice?.('功能尚未就緒');
        resume();close();stage.openDirector?.(ctx);
      });
      if(!fpv.active)shortcut('進入第一人稱','#bfpv');
      for(const [id,label] of CHOICES)row(label,()=>{
        const why=cameraChoice.pick(id);
        if(why)stage.homeNotice?.(why);else close();
      }).setAttribute('aria-pressed',String(cameraChoice.id===id));
      for(const [id,label] of PLACE_ROWS)row('目前畫面存成「'+label+'」',()=>{
        if(!fpv.storeView(id)){stage.homeNotice?.('請在室內第三人稱畫面再存');return;}
        cameraChoice.pick(id);stage.homeNotice?.('已存成「'+label+'」鏡頭');close();
      });
      if(Object.keys(storedPlaces()).length)row('固定鏡頭還原預設',()=>{fpv.restoreViews();stage.homeNotice?.('固定鏡頭已還原');close();});
    }
    if(tab==='more'){row('停止所有活動',stop);
      const now=homeSeasons();if(now)row('季節佈置：'+SEASONS.find(c=>c[0]===now.choice)[1],seasonList);}
    if(tab==='more')row('可以這樣說',()=>{close();window.dispatchEvent(new Event('home3d:say-list'));});
    if(!item||item.owner)for(const [label,s] of links[tab]||[])shortcut(label,s);
    if(tab==='more'){
      if(q('.fpv-cardboard-toggle:not([hidden])'))shortcut('Cardboard 分屏','.fpv-cardboard-toggle');
      row('室內平面圖',()=>{close();stage.toggleAttribute('data-map');}).setAttribute('aria-pressed',stage.hasAttribute('data-map'));
      row('網站資訊與技術文件',()=>{close();q('#homeInfo').open=true;});
      row('恢復預設',confirmReset);
    }
    if(tab==='dogs'){
      const places=ctx.dogs().map(d=>dogs[d.id==='狗-1'?0:1]+'・'+fpv.roomOf(d));
      const note=document.createElement('p');note.textContent=places.join('　');list.append(note);
    }
    if(tab==='more')for(const [group,label] of [['scene','場景與家具'],['people','人物與活動'],['camera','完整鏡頭控制']])row(label,()=>original(group));
    list.scrollTop=0;
    panel.querySelector('button').focus({preventScroll:true});
  }
  // The play panel's own buttons, as a page of the dock like the others (the games and commands
  // it also had are on the 狗狗 tab). Each row presses the original.
  // One listener for the dock lifetime. Only update rows belonging to the current page.
  function syncVoiceRows(){
    for(const b of list.children){
      if(!b.dataset.voiceTarget)continue;
      const target=q('#dogActions '+b.dataset.voiceTarget);
      if(!target)continue;
      b.textContent=target.textContent;
      if(target.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',target.getAttribute('aria-pressed'));
    }
  }
  window.addEventListener('home3d:voice-status',syncVoiceRows);
  function toys(focus=0){
    heading.textContent='玩具與聲音';list.replaceChildren();
    for(const [label,key,stays] of TOYS){
      const target=q('#dogActions '+key);
      if(!target)continue;
      const at=list.children.length;
      const b=row(label||plain(target.textContent),()=>{
        if(key==='.bark-test'){showSounds();return;}
        if(stays){target.click();
          if(key.includes('狗叫聲')){syncVoiceRows();return;}
          toys(at);return;}
        if(!indoors())return;
        play.sync?.();   // the change of view is seen now, not after the game has started
        remember(dog);close();target.click();
      });
      if(key.includes('狗叫聲')){b.dataset.voiceTarget=key;b.textContent=target.textContent;}
      if(stays&&target.hasAttribute('aria-pressed'))b.setAttribute('aria-pressed',target.getAttribute('aria-pressed'));
    }
    list.scrollTop=0;
    (list.children[focus]||panel.querySelector('button')).focus({preventScroll:true});
  }
  function showDogMemory(){
    const brain=ctx.memoryBrain?.()||ctx.brain?.();
    heading.textContent='狗狗記憶';list.replaceChildren();
    for(let i=0;i<2;i++){
      const m=brain?.memory?.('狗-'+(i+1)),recent=(m?.latestInteractions||[]).slice(0,3).map(x=>dogWords[x.action]||x.action).filter(Boolean);
      const p=document.createElement('p');
      const at=m?.favoriteRestingPlace,place=at==='陽台-15'?'狗墊':at==='客廳-2'?'沙發床':at?'老位置':'';
      const toy={球球:'最喜歡球球',藏起的玩具:'最喜歡找藏起來的玩具'}[m?.favoriteToy];
      const known=[toy,place&&'常在'+place+'休息',recent.length&&'最近：'+recent.join('、')].filter(Boolean);
      p.textContent=dogs[i]+'：'+(known.join('；')||'一起玩過、休息過之後，就會記在這裡');
      list.append(p);
    }
    row('清除狗狗記憶',()=>{const cleared=brain?.clearMemory?.();showDogMemory();stage.homeNotice?.(cleared?'狗狗記憶已清除':'無法清除狗狗記憶，請檢查裝置儲存空間');});
    row('返回狗狗',()=>open('dogs'));
  }
  function seasonList(){
    heading.textContent='季節佈置';list.replaceChildren();
    for(const [id,name] of SEASONS)row(name,()=>{homeSeasons().set(id);stage.homeNotice?.('季節佈置：'+name);close();})
      .setAttribute('aria-pressed',String(homeSeasons().choice===id));
    row('放煙火',()=>{close();send('放煙火');});
  }
  function outfits(){
    const group=document.createElement('div');group.className='who wear';group.role='group';group.setAttribute('aria-label','換衣服');
    const label=document.createElement('p');label.textContent='換衣服';group.append(label);list.append(group);
    import('./outfit_tiles.js').then(({outfitTiles})=>{
      if(!group.isConnected)return;
      outfitTiles(group,OUTFITS,row,(id,name)=>{
        outfitChoice.pick(id);stage.homeNotice?.('換衣服：'+name);close();
      },outfitChoice.id);
    }).catch(()=>stage.homeNotice?.('衣服選單無法載入'));
  }
  // Activities of one tapped thing, run through the same paths as the bottom menu.
  function act([,kind,arg],item){
    if(kind==='panel')return open(arg,arg==='life'?item:undefined);
    close();
    if(kind==='dog')return send(dogText(arg,dog));
    if(kind==='care')return execute(()=>ctx.care?.command(arg,dog));
    if(kind==='tvPower')return q('#btvpower')?.click();
    if(kind==='window')return q('.window-lean button')?.click();
    if(kind==='inspect')return ctx.inspect(item);
    selected=item;
    if(arg==='seat')return execute(()=>{if(!indoors()||!fpv.sitAt(item))stage.homeNotice?.('這裡無法入座');});
    send(arg==='desk'?'用電腦':activity(arg).text);
  }
  function place(at){
    const box=root.getBoundingClientRect(),size={width:card.offsetWidth,height:card.offsetHeight};
    const spot=placeCard(at,size,{left:box.left,top:box.top+70,right:box.right,bottom:box.bottom-(nav.hidden?60:nav.offsetHeight+12)},stage.faceRect?.());
    card.style.left=spot.left-box.left+'px';card.style.top=spot.top-box.top+'px';
  }
  function openCard(item,at){
    close();show('');openedDuring=currentAction();
    if(q('#nlPanel:not([hidden])'))q('[aria-controls=nlPanel]').click();
    card.querySelector('strong').textContent=item.category==='dog'?dogs[dog]:item.name;
    acts.replaceChildren();
    const labels={seat:'坐下',desk:'用電腦'};
    for(const a of activities)labels[a.key]=a.zh;
    const choices=cardActions(item,{furniture:furnitureActions(item.name),labels,
      holding:ctx.care?.holding,tvOn:q('#btvpower')?.getAttribute('aria-pressed')==='true',windowOpen:q('.window-lean button')?.getAttribute('aria-pressed')==='true'});
    for(const choice of choices)row(choice[0],()=>act(choice,item),acts);
    const box=stage.getBoundingClientRect();
    tapped=at||{x:box.left+box.width/2,y:box.top+box.height/2};
    card.hidden=false;place(tapped);
  }
  card.querySelector('[aria-label=關閉選單]').onclick=close;
  nav.querySelector('.fold').onclick=()=>{fold(true);saveFolded(true);};
  unfold.onclick=()=>{fold(false);saveFolded(false);};
  if(readFolded())fold(true);
  for(const b of tabButtons)b.onclick=()=>stage.dataset.menuPanel===b.dataset.tab?close():open(b.dataset.tab);
  panel.querySelector('button').onclick=close;
  back.onclick=()=>{
    if(!panel.hidden||!card.hidden)return close();
    if(stage.dataset.panel)return show('');
    if(q('#nlPanel:not([hidden])'))return q('[aria-controls=nlPanel]').click();
    if(document.fullscreenElement||stage.classList.contains('fs'))return q('#bfs').click();
    if(stage.hasAttribute('data-map')){stage.removeAttribute('data-map');return;}
    // Its own exit button is hidden under this menu, so 返回 is the way out.
    const dogView=q('.fpv-events .dog-view[aria-pressed=true]');
    if(dogView)return dogView.click();
    if(!end.hidden){stage.homeNotice('活動繼續中');return;}
    controls.run('overview');
  };
  end.onclick=stop;
  const workoutPause=()=>stage.dataset.fpvWorkout==='1'&&q('.workout-panel:not([hidden]) [data-move="pause"]:not([hidden])');
  pause.onclick=()=>{
    const coach=workoutPause();
    if(coach){coach.click();sync();return;}
    const held=stage.toggleAttribute('data-home-paused');
    pause.textContent=held?'繼續':'暫停';pause.setAttribute('aria-pressed',String(held));
  };
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&(!panel.hidden||!card.hidden)&&!q('dialog[open]')){e.preventDefault();e.stopImmediatePropagation();close();}
  },true);
  stage.homeTap=(item,at)=>{
    if(!panel.hidden||!card.hidden){close();return true;}
    if(stage.hasAttribute('data-home-paused'))return true;
    if(!item||stage.hasAttribute('data-immersive')||stage.dataset.dogToys)return false;
    if(item.category==='dog')remember(item.id==='狗-1'?0:1);
    openCard(item,at);
    return true;
  };
  const eye=nav.querySelector?.('[data-tab="camera"]')?.lastChild;
  const named=()=>{if(eye)eye.textContent=cameraLabel(cameraChoice.id);};
  cameraChoice.on(named);named();
  installGather(ctx);
  function sync(){
    if(document.hidden)return;
    const scene=ownerDoing(fpv);
    const dogAction=play.game.phase;
    const heading=fpv.ownerHeading;   // 「正在過去：看 iPad」 the moment he sets out
    const doing=stage.dataset.fpvWorkout==='1'?'運動':dogAction?(play.game.petting?'正在摸':'陪')+(play.game.lead==='狗-2'?'莎拉':'瑪吉')+(play.game.petting?'':'玩'):
      (heading?'正在過去：'+heading.replace(/\s+[A-Z].*$/,''):'')||
      (scene==='brew'?'手沖咖啡':activities.find(a=>a.scenes?.includes(scene))?.zh)||(scene==='desk'?'用電腦':scene?'生活中':ticket?.state==='running'?ticket.label:'');
    const room=fpv.currentRoom;
    if(previous!==room+doing){
      root.querySelector('.now strong').textContent=room;
      root.querySelector('.now span').textContent=doing||'自由活動';
      pause.hidden=end.hidden=!doing;
      stage.toggleAttribute('data-busy',!!doing);
      if(!doing)resume();
      previous=room+doing;
    }
    const coach=workoutPause();
    const held=coach?coach.getAttribute('aria-pressed')==='true':stage.hasAttribute('data-home-paused');
    if(pause.getAttribute('aria-pressed')!==String(held)){
      pause.textContent=held?'繼續':'暫停';pause.setAttribute('aria-pressed',String(held));
    }
    // He is listening on the 「狗叫」 page: a life activity that starts by itself does not take it away.
    if('barks' in panel.dataset)openedDuring=currentAction();
    else if((!panel.hidden||!card.hidden)&&currentAction()!==openedDuring&&currentAction())close();
    if(!card.hidden){
      // The picture can turn under an open card; it moves off his face.
      const box=card.getBoundingClientRect();
      if(covers(box,stage.faceRect?.()))place(tapped);
    }
    // An open menu stays on the side it opened on: changing over, it slid away from under his finger.
  }
  const saveZoom=()=>{
    try{localStorage.setItem('home3d.ui.zoom',String(fpv.menuZoom));}catch{}
  };
  window.addEventListener('pointerup',e=>{if(e.target.id==='view3d'&&fpv.active)saveZoom();},true);
  stage.addEventListener('wheel',e=>{if(e.target.id==='view3d'&&fpv.active)saveZoom();},{passive:true});
  stage.addEventListener('click',e=>{if(e.target.closest('.fpv-orbit'))saveZoom();});
  // Keyboard shortcuts or the original command form may start a new activity too.
  new MutationObserver(()=>{
    if((!panel.hidden||!card.hidden)&&q('#nlPanel:not([hidden])'))close();
  }).observe(dock,{attributes:true,subtree:true,attributeFilter:['hidden']});
  sync();setInterval(sync,250);
}
