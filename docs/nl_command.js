import {parse,suggest} from './nl_grammar.js';
import {dispatch,sequence} from './nl_actions.js';

export function install(ctx){
  const dock=ctx.stage.querySelector('.home-dock');
  if(!dock||new URLSearchParams(location.search).get('commands')==='off')return;
  const trigger=document.createElement('button'),panel=document.createElement('form');
  trigger.innerHTML='指令<small>Command</small>';
  trigger.type='button';
  trigger.title='指令 Command (⌘K)';
  trigger.setAttribute('aria-controls','nlPanel');
  trigger.setAttribute('aria-expanded','false');
  panel.id='nlPanel';panel.hidden=true;
  panel.innerHTML=`<div><input aria-label="指令 Command" maxlength="200" placeholder="帶瑪吉去廚房 · lights off" autocomplete="off">
    <button type="submit">執行</button><button type="button" aria-label="關閉指令">×</button></div>
    <output aria-live="polite"></output><div class="choices"></div>
    <details hidden><summary>語音輸入 · Voice（瀏覽器可能使用雲端辨識）</summary><div></div></details>
    <details hidden><summary>最近指令 · 點選預覽重播</summary><div></div></details>`;
  const [input,submit,close]=panel.elements;
  const output=panel.querySelector('output'),choices=panel.querySelector('.choices');
  const [voice,recent]=panel.querySelectorAll('details');
  const history=[];
  let choice,recognizer,cancel;
  const button=(row,text,fn)=>{
    const el=document.createElement('button');
    el.type='button';el.textContent=text;el.onclick=fn;row.append(el);
    return el;
  };
  function fill(text,dog){
    input.value=text;choice=dog;preview();input.focus();
  }
  function preview(){
    const text=input.value.trim(),result=parse(text,choice);
    submit.disabled=!result.steps;
    output.textContent=!text?'⌘K · 中文或 English · 用「再」或 then 串接':result.error||result.steps.map(s=>s.label).join('　›　');
    choices.replaceChildren();
    if(result.ask){
      ['瑪吉 Maggie','莎拉 Sara','兩隻 Both'].forEach((name,i)=>button(choices,name,()=>fill(text,i)));
    }else if(!result.steps){
      const prefix=text.match(/^.*(?:再|然後|\bthen\s+)/i)?.[0]||'';
      for(const example of suggest(text))button(choices,example,()=>fill(prefix+example));
    }
  }
  function show(open){
    if(!open){
      const r=recognizer;
      recognizer=null;
      r?.abort();
      input.blur();
    }
    panel.hidden=!open;
    trigger.setAttribute('aria-expanded',String(open));
    if(open){
      dock.querySelector('[data-group][aria-expanded=true]')?.click();
      dock.querySelector('.dock-tip').hidden=true;
      preview();input.focus();input.select();
    }
  }
  trigger.onclick=()=>show(panel.hidden);
  close.onclick=()=>show(false);
  input.oninput=()=>{choice=undefined;preview();};
  panel.onsubmit=e=>{
    e.preventDefault();
    const text=input.value.trim(),{steps}=parse(text,choice);
    if(!steps||recognizer)return;
    const label=steps.map(s=>s.label).join(' › ');
    const old=history.findIndex(h=>h.label===label);
    if(old>=0)history.splice(old,1);
    history.unshift({text,choice,label});history.length=Math.min(5,history.length);
    recent.hidden=false;recent.open=false;
    const row=recent.querySelector('div');row.replaceChildren();
    for(const h of history)button(row,'↻ '+h.label,()=>fill(h.text,h.choice));
    show(false);cancel?.();cancel=sequence(steps,s=>dispatch(s,ctx));
  };
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(Speech){
    voice.hidden=false;
    for(const [lang,label] of [['zh-TW','說中文'],['en-US','Speak English']]){
      button(voice.querySelector('div'),label,()=>{
        if(recognizer){recognizer.stop();return;}
        try{
          const r=recognizer=new Speech();r.lang=lang;r.maxAlternatives=1;
          r.onresult=e=>{
            if(recognizer!==r)return;
            recognizer=null;
            fill(e.results[0][0].transcript);
          };
          r.onerror=()=>{if(recognizer===r)output.textContent='無法辨識，請檢查麥克風權限或改打字';};
          r.onend=()=>{if(recognizer===r){recognizer=null;if(output.textContent.startsWith('聆聽'))preview();}};
          r.start();output.textContent='聆聽中 · 再按一次停止';
        }catch{recognizer=null;output.textContent='無法使用語音，請改打字';}
      });
    }
  }
  window.addEventListener('keydown',e=>{
    if(!document.querySelector('#t3d.on')||document.querySelector('dialog[open]'))return;
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){
      e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)show(panel.hidden);
    }else if(!panel.hidden&&e.key==='Escape'&&!e.isComposing){
      e.stopImmediatePropagation();show(false);trigger.focus();
    }
  },true);
  dock.querySelector('nav').addEventListener('click',e=>{if(!trigger.contains(e.target))show(false);},true);
  ctx.stage.addEventListener('pointerdown',e=>{if(!panel.hidden&&!dock.contains(e.target))show(false);},true);
  dock.querySelector('nav').lastElementChild.before(trigger);
  dock.prepend(panel);
  dock.classList.add('with-command');
}
