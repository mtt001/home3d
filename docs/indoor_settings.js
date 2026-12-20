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
    <label><span data-en="Quality">畫質</span><select name="quality">
      <option value="auto" data-en="Adaptive">自動</option><option value="smooth" data-en="Smooth">流暢</option>
    </select></label>
    <label><span data-en="Dog & rain audio">狗叫與雨聲</span><input name="sound" type="checkbox"></label>
    <label><span data-en="Dock language">操作列語言</span><select name="language"><option value="zh">中文</option><option value="en">English</option><option value="both">中文 / EN</option></select></label>
    <label><span data-en="Reduce motion">減少動態效果</span><input name="motion" type="checkbox"></label>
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
    quality.disabled=!smooth||smooth.disabled;quality.value=smooth?.checked?'smooth':'auto';
  }
  motion.checked=read('reduce')==='1'||matchMedia('(prefers-reduced-motion: reduce)').matches;
  host.toggleAttribute('data-reduce',motion.checked);
  motion.onchange=()=>{host.toggleAttribute('data-reduce',motion.checked);write('reduce',motion.checked?'1':'0');};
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
