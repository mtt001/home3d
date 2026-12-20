export function localLabel(zh,en,lang){
  return lang==='en'?en:lang==='zh'?zh:zh+' / '+en;
}
export function installSettings(host,dock){
  const button=document.createElement('button');
  button.type='button';button.className='settings-key';button.textContent='⚙';
  button.setAttribute('aria-label','設定 / Settings');
  dock.querySelector('nav').append(button);
  const panel=document.createElement('dialog');
  panel.className='settings-sheet';
  panel.innerHTML=`<strong id="prefsTitle" data-en="Settings">設定</strong>
    <fieldset><legend data-en="Display">畫面</legend>
    <label><span data-en="Quality">畫質</span><select name="quality">
      <option value="auto" data-en="Adaptive">自動</option><option value="smooth" data-en="Smooth">流暢</option>
    </select></label>
    <label><span data-en="Indoor limit">室內畫質上限</span><select name="ceiling">
      <option value="auto" data-en="Adaptive">自動</option><option value="0" data-en="Low">低</option>
      <option value="1">iPad</option><option value="2" data-en="High">高</option><option value="3" data-en="Ultra">極高</option>
    </select></label></fieldset>
    <fieldset><legend data-en="Sound and controls">聲音與操作</legend>
    <label><span data-en="Dog & rain audio">狗叫與雨聲</span><input name="sound" type="checkbox"></label>
    <label><span data-en="Dock language">操作列語言</span><select name="language"><option value="zh">中文</option><option value="en">English</option><option value="both">中文 / EN</option></select></label>
    <label><span data-en="Reduce motion">減少動態效果</span><input name="motion" type="checkbox"></label>
    <label><span data-en="Larger text">放大文字</span><input name="large" type="checkbox"></label>
    </fieldset>
    <details class="install-guide"><summary data-en="Add to Home Screen">加入主畫面</summary>
      <ol><li data-en="Open this page in Safari and tap Share.">在 Safari 開啟本頁，點「分享」。</li>
      <li data-en="Choose Add to Home Screen, then Add.">選「加入主畫面」，再點「新增」。</li></ol>
      <p data-en="The 3D scene needs a connection.">開啟 3D 場景需要網路。</p></details>
    <footer><button data-en="Done">完成</button><button data-en="Immersive">沉浸模式</button></footer>`;
  panel.setAttribute('aria-labelledby','prefsTitle');
  dock.append(panel);
  const field=k=>panel.querySelector('[name='+k+']');
  const motion=field('motion'),sound=field('sound'),quality=field('quality'),language=field('language');
  const smooth=document.querySelector('[data-smooth]');
  const voice=host.querySelector('#dogActions [aria-label$="狗叫聲"]');
  const labels={camera:'Camera',scene:'Scene',people:'Activities'};
  const read=key=>{try{return localStorage.getItem('home3d.ui.'+key);}catch{return null;}};
  const write=(key,v)=>{try{localStorage.setItem('home3d.ui.'+key,v);}catch{}};
  function translate(){
    const lang=language.value;
    for(const item of panel.querySelectorAll('[data-en]')){
      item.dataset.zh ||= item.textContent;
      item.textContent=localLabel(item.dataset.zh,item.dataset.en,lang);
    }
    for(const tab of dock.querySelectorAll('[data-group]')){
      tab.dataset.zh ||= tab.firstChild.nodeValue;
      tab.firstChild.nodeValue=lang==='en'?labels[tab.dataset.group]:tab.dataset.zh;
      tab.querySelector('small').hidden=lang!=='both';
    }
    for(const [selector,en] of [['[data-do=follow]','Follow F'],['[data-do=overview]','Overview O'],['[data-do=workout]','Workout'],['#bfpv','First person'],['.scene-note','Lighting and furniture below the model'],['.dog-play [aria-controls]','Play'],['.dog-guide .toggle','Guide']]){
      const el=dock.querySelector(selector);if(!el)continue;
      el.dataset.zh ||= el.textContent;
      el.textContent=localLabel(el.dataset.zh,en,lang);
    }
    host.dataset.language=lang;
  }
  function sync(){
    sound.disabled=!voice;sound.checked=voice?.getAttribute('aria-pressed')==='true';
    ceiling.disabled=!smooth||smooth.disabled;
    quality.disabled=!smooth||smooth.disabled;quality.value=smooth?.checked?'smooth':'auto';
  }
  const ceiling=field('ceiling');
  const saved=read('ceiling');
  ceiling.value=/^[0-3]$/.test(saved)?saved:'auto';
  const applyCeiling=()=>{if(smooth)smooth.indoorLimit=Number(ceiling.value);};
  applyCeiling();
  ceiling.onchange=()=>{applyCeiling();write('ceiling',ceiling.value);};
  const large=field('large'),systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
  large.checked=read('large')==='1';
  const setSize=()=>document.documentElement.toggleAttribute('data-large',large.checked);
  setSize();
  large.onchange=()=>{setSize();write('large',large.checked?'1':'0');};
  let reduce=read('reduce')==='1';
  function setMotion(){
    motion.checked=reduce||systemMotion.matches;
    motion.disabled=systemMotion.matches;
    host.toggleAttribute('data-reduce',motion.checked);
  }
  setMotion();
  systemMotion.addEventListener?.('change',setMotion);
  motion.onchange=()=>{reduce=motion.checked;write('reduce',reduce?'1':'0');setMotion();};
  if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)
    panel.querySelector('.install-guide').hidden=true;
  language.value=['en','zh'].includes(read('language'))?read('language'):'both';
  language.onchange=()=>{translate();write('language',language.value);};translate();
  quality.onchange=()=>{if(smooth&&!smooth.disabled&&smooth.checked!==(quality.value==='smooth'))smooth.click();sync();};
  sound.onchange=()=>{voice?.click();sync();};
  if(voice)new MutationObserver(sync).observe(voice,{attributes:true,attributeFilter:['aria-pressed']});
  button.onclick=()=>{sync();panel.showModal();};
  const [done,focus]=panel.querySelectorAll('button');
  done.onclick=()=>panel.close();
  focus.onclick=()=>{panel.close();dock.querySelector('[data-immersive]').click();};
}
