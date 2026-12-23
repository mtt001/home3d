import {installSettings} from './indoor_settings.js';
import {installRest} from './indoor_ui.js';
import {command} from './command_feedback.js';
import {CHOICES,cameraChoice} from './camera_choice.js';

export const groups={
  camera:['avatar','dog','exit'],
  scene:['toon','footstep'],
  people:['posture','tv','life','workout','workoutGo']
};
export const shortcuts={f:'follow',o:'overview',' ':'workout','?':'help',v:'avatar',c:'posture',
  w:'move',a:'move',s:'move',d:'move',arrowup:'move',arrowdown:'move',arrowleft:'move',arrowright:'move'};

/** What the small line under the camera choices says. */
export function cameraLine(id,reason=''){
  if(reason)return reason;
  const name=CHOICES.find(c=>c[0]===id)?.[1];
  if(id==='auto')return '自動：跟著活動取景，閒置一分鐘後看主人或狗狗';
  if(id==='overview')return '鳥瞰整個家';
  return (['living','kitchen','window'].includes(id)?'固定鏡頭：':'鏡頭跟著：')+name+'　拖曳可換角度';
}

export function installControls(host,ownerCamera,fpv){
  if(new URLSearchParams(location.search).get('controls')==='classic')return;
  const dock=document.createElement('div');
  dock.className='home-dock';
  dock.innerHTML=`
    <div class="dock-tip">點選分類展開操作，再點一次收合。按 ? 查快捷鍵。<button>知道了</button></div>
    <div class="dock-sheet" id="homeSheet" hidden>
      <div data-section="camera">${CHOICES.map(([id,name,en])=>`<button data-camera="${id}" aria-pressed="false">${name}<small>${en}</small></button>`).join('')}<span class="camera-line" role="status"></span></div>
      <div data-section="scene"><span class="scene-note">光線與家具設定在模型下方</span></div>
      <div data-section="people"><button data-do="workout">健身　Space</button></div>
      <div class="dock-quick"></div>
    </div>
    <nav aria-label="室內操作">
      <button data-group="camera">鏡頭<small>Camera</small></button>
      <button data-group="scene">場景<small>Scene</small></button>
      <button data-group="people">人物／活動<small>Avatar &amp; Activities</small></button>
      <button data-do="help" aria-label="操作說明">?</button>
    </nav>
    <dialog class="guide-sheet"><strong>室內操作　/　Controls</strong>
      <p>總覽時，單指拖曳空白處旋轉，雙指拖曳平移，張合縮放。滑鼠：左鍵拖曳旋轉，右鍵或 Shift＋左鍵拖曳平移，滾輪縮放。長按狗狗、主人或家具開啟操作。閒置後移動滑鼠或輕觸即可喚醒。</p>
      <p>第一人稱拖曳轉頭，雙指張合調整視野。第三人稱拖曳環繞，張合調整距離，雙指或滑鼠右鍵拖曳平移（健身時也可以），⟲ 回到自動視角。點「定位跟隨」找主人，再按一次切換遠近。走動中會切換成第三人稱。</p>
      <p>「鏡頭」可選看誰或看哪裡，也可以說「看主人」「看瑪吉」「看客廳」「自動鏡頭」。拖曳只換角度，仍跟著同一個對象。</p>
      <p>W A S D ／ 方向鍵　移動（室內走動時）<br>F　定位跟隨　　O　返回鳥瞰<br>Space　開始／停止健身<br>V　切換人稱　　C　蹲下／站起<br>+ ／ −　跟隨縮放　　Esc　退出走動<br>?　開啟／關閉本說明</p>
      <p>離電視太遠時，點「走過去」即可自動入座。切回第一人稱可選狗狗視角。</p>
      <footer><button>關閉</button><button data-tour>新手引導</button><button data-immersive aria-pressed="false">沉浸模式</button></footer>
    </dialog>`;
  const q=s=>dock.querySelector(s), sheet=q('.dock-sheet'), help=q('dialog'),tip=q('.dock-tip');
  try{tip.hidden=localStorage.getItem('home3d.dock.seen')==='1';}catch{}
  tip.querySelector('button').onclick=()=>{tip.hidden=true;try{localStorage.setItem('home3d.dock.seen','1');}catch{}};
  help.querySelector('button').onclick=()=>help.close();
  q('[data-immersive]').addEventListener('click',()=>help.close());
  q('[data-tour]').onclick=()=>{help.close();document.querySelector('#replayQuickStart').click();};
  const tabs=[...dock.querySelectorAll('[data-group]')];
  function show(group){
    host.dataset.panel=group;
    if(group==='camera')paint();
    sheet.hidden=!group;
    for(const tab of tabs)tab.setAttribute('aria-expanded',String(tab.dataset.group===group));
    for(const section of sheet.querySelectorAll('[data-section]'))section.hidden=section.dataset.section!==group;
    for(const button of sheet.querySelectorAll('[data-action]'))button.toggleAttribute('data-ux-visible',!!groups[group]?.includes(button.dataset.action));
    sheet.scrollTop=0;
  }
  for(const tab of tabs){
    tab.setAttribute('aria-controls','homeSheet');
    tab.onclick=()=>{tip.hidden=true;show(host.dataset.panel===tab.dataset.group?'':tab.dataset.group);};
  }
  const find=s=>host.querySelector(s);
  const cameras=[...dock.querySelectorAll('[data-camera]')], line=q('.camera-line');
  // 鳥瞰 and 自動 always work, except that a walk outdoors has its own camera.
  const refusal=id=>{
    const why=globalThis.document?.body?.classList?.contains('journey-active')?'散步中，鏡頭跟著散步':fpv?.cameraBlock?.()||'';
    return id==='auto'?'':id==='overview'&&!why.startsWith('散步')?'':why;
  };
  function paint(reason=''){
    for(const button of cameras){
      const id=button.dataset.camera, why=refusal(id);
      button.setAttribute('aria-pressed',String(id===cameraChoice.id));
      button.setAttribute('aria-disabled',String(!!why));
      button.title=why;
    }
    line.textContent=cameraLine(cameraChoice.id,reason||refusal(cameraChoice.id==='auto'?'owner':cameraChoice.id));
  }
  const inHome=()=>!!find('.fpv-hud:not([hidden])');
  // Between the overview and indoors the lens would have to pass through the front wall: a short fade.
  const fade=()=>{
    if(globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches)return;
    find('canvas')?.animate?.([{opacity:0},{opacity:1}],{duration:450,easing:'ease-in'});
  };
  // Walk in and stand him in front of the lens, as 定位跟隨 does from the overview.
  function indoors(){
    if(!inHome()){find('#bfpv').click();fade();}
    if(!inHome())return false;
    if(find('.fpv-events .avatar')?.getAttribute('aria-pressed')!=='true')find('.fpv-events .avatar').click();
    return true;
  }
  /** The one way a camera is chosen, by tap, key or voice. Returns why not, or ''. */
  function pick(id){
    const why=refusal(id);
    if(why)return why;
    if(id==='overview'){run('overview');return '';}
    if(id!=='auto'&&!indoors())return '請先返回室內並結束拖曳';
    cameraChoice.set(id);
    return '';
  }
  cameraChoice.pick=pick;
  cameraChoice.on(()=>paint());
  for(const button of cameras)button.onclick=()=>{
    const why=pick(button.dataset.camera);
    if(why){paint(why);return;}
    show('');
  };
  function run(action){
    if(action==='help'){if(help.open)help.close();else help.showModal();return;}
    if(action==='follow')cameraChoice.set('owner');
    if(action==='overview')cameraChoice.set('overview');
    if((action==='follow'||action==='overview') && ownerCamera?.run(action,command)){
      show('');return;
    }
    const active=()=>!!find('.fpv-hud:not([hidden])');
    if(action==='overview'){
      if(active()){find('[data-action="exit"]')?.click();fade();}
      find('#breset').click();show('');return;
    }
    if(!active())find('#bfpv').click();
    if(!active()){command(action,'主人 → 走動',t=>t.fail('請先返回室內並結束拖曳'));return;}
    if(action==='follow'){
      if(find('.fpv-events .avatar')?.getAttribute('aria-pressed')!=='true')find('.fpv-events .avatar').click();
      else find('.fpv-orbit button:last-child')?.click();
    }else find('[data-action="'+action+'"]')?.click();
    show('');
  }
  for(const button of dock.querySelectorAll('[data-do]'))button.onclick=()=>run(button.dataset.do);
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||!document.querySelector('#t3d.on'))return;
    if(help.open){e.stopImmediatePropagation();if(e.key==='?'&&!e.repeat)help.close();return;}
    if(e.target.closest?.('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]')){
      if(shortcuts[e.key.toLowerCase()]||e.key.toLowerCase()==='e')e.stopImmediatePropagation();
      return;
    }
    if(e.key==='Escape'&&!sheet.hidden){e.stopImmediatePropagation();show('');return;}
    const action=shortcuts[e.key.toLowerCase()];
    if(!action||['move','posture','avatar'].includes(action)||e.key===' '&&e.target.matches?.('button,a,summary'))return;
    e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)run(action);
  },true);
  show('');
  host.append(dock);
  new MutationObserver(()=>show(host.dataset.panel)).observe(q('.dock-quick'),{childList:true});
  for(const [section,selector] of Object.entries({camera:'.tools,.pad,#bfpv',scene:'.window-lean',people:'#showAvatarControl,.dog-play,.dog-guide'})){
    for(const node of host.querySelectorAll(selector))q('[data-section="'+section+'"]').append(node);
  }
  // Preserve .tools ancestry for FPV locking and the existing labelled icons.
  for(const [section,ids] of [['people',['bdogs']],['scene',['btvpower','btv','bcurtain']]]){
    const row=document.createElement('div');
    row.className='tools';
    for(const id of ids){const button=find('#'+id);if(button)row.append(button);}
    q('[data-section="'+section+'"]').append(row);
  }
  host.classList.add('grouped');
  installRest(host,dock);
  installSettings(host,dock);
  dock.addEventListener('click',e=>{
    if(e.target.closest('[data-play],.window-lean button,#bfpv,.rooms button'))show('');
  });
  host.addEventListener('pointerdown',e=>{if(e.target.matches('canvas'))show('');},true);
  return {dock,show,run,indoors};
}
