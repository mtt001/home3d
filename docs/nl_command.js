import {homeHints} from './companion_home.js';
import {parse,suggest} from './nl_grammar.js';
import {understand,idea,speak,createCompanion} from './companion.js';
import {runPlan} from './nl_actions.js';

export function install(ctx){
  const dock=ctx.stage.querySelector('.home-dock');
  globalThis.__dogPoses=ctx.dogs;   // debug / screenshot hook
  if(!dock||new URLSearchParams(location.search).get('commands')==='off')return;
  const enabled=new URLSearchParams(location.search).get('companion')!=='off';
  if(enabled){ctx.companion=createCompanion();ctx.connect?.(ctx.companion);}
  const trigger=document.createElement('button'),panel=document.createElement('form');
  trigger.innerHTML='指令<small>Command</small>';
  trigger.type='button';
  trigger.title='指令 Command (⌘K)';
  trigger.setAttribute('aria-controls','nlPanel');
  trigger.setAttribute('aria-expanded','false');
  panel.id='nlPanel';panel.hidden=true;
  panel.innerHTML=`<div><input aria-label="指令 Command" maxlength="200" placeholder="帶瑪吉去廚房・lights off" autocomplete="off">
    <button type="submit">執行</button><button type="button" aria-label="關閉指令">×</button></div>
    <output aria-live="polite"></output><div class="choices"></div>
    <details hidden><summary>語音輸入・Voice（瀏覽器可能使用雲端辨識）</summary><div></div></details>
    <details hidden><summary>最近指令・點選預覽重播</summary><div></div></details>`;
  const [input,submit,close]=panel.elements;
  const output=panel.querySelector('output'),choices=panel.querySelector('.choices');
  const [voice,recent]=panel.querySelectorAll('details');
  const history=[];
  let choice,recognizer,cancel,last,replay,reading=false;
  const chat=document.createElement('section');
  chat.className='home-chat';chat.setAttribute('aria-live','polite');
  const tools=document.createElement('div');
  if(enabled){
    panel.prepend(chat);
    output.after(tools);
    input.placeholder='瑪吉過來・今天做什麼運動？';
  }
  function interpret(text){
    return replay?{steps:replay}:enabled?understand(text,choice,last):parse(text,choice);
  }
  function answer(text,steps,ticket){
    const en=!/[一-鿿]/.test(text);
    const turn=document.createElement('p'),user=document.createElement('b'),reply=document.createElement('span');
    user.textContent=text;turn.append(user,reply);chat.append(turn);
    if(chat.children.length>4)chat.firstChild.remove();
    const paint=()=>{
      const busy=ticket?.state==='running';
      const message=busy?(en?'On it…':'好，正在進行。'):ticket?.state==='cancel'?(en?'Cancelled.':'已取消。'):
        ticket?.state!=='done'?(ticket?.detail||'動作尚未就緒'):
        steps.some(s=>s.kind==='idea')?idea(new Date().getDate(),en):
        en?'Done.':steps.map(s=>s.label.replace(' → ','')).join('，')+'，完成了。';
      reply.textContent=message;
      chat.scrollTop=chat.scrollHeight;
      if(busy)setTimeout(paint,350);
      else if(reading&&!speak(window.speechSynthesis,window.SpeechSynthesisUtterance,message,en))
        reply.textContent+='（無本機語音）';
    };
    paint();
  }
  const button=(row,text,fn)=>{
    const el=document.createElement('button');
    el.type='button';el.textContent=text;el.onclick=fn;row.append(el);
    return el;
  };
  if(enabled){
    if(window.speechSynthesis&&window.SpeechSynthesisUtterance){
      const read=button(tools,'朗讀回覆',()=>{reading=!reading;read.setAttribute('aria-pressed',String(reading));});
      read.setAttribute('aria-pressed','false');
    }
    if(new URLSearchParams(location.search).get('replies')!=='off')
      import('./companion_dogs.js').then(m=>m.installDogs(ctx,panel,tools,button)).catch(()=>{});
    button(tools,'今日運動',()=>fill('今天做什麼運動'));
    button(tools,'一起散步',()=>fill('大家去散步'));
    if(new URLSearchParams(location.search).get('journal')!=='off')import('./companion_journal.js').then(({installJournal})=>{
      const open=button(tools,'今日手帳',()=>{});open.dataset.journal='';installJournal(ctx,open);
    }).catch(()=>{});
  }
  function fill(text,dog,plan){
    replay=plan;
    input.value=text;choice=dog;preview();input.focus();
  }
  function preview(){
    const text=input.value.trim(),result=interpret(text);
    submit.disabled=!result.steps;
    output.textContent=!text?'⌘K・中文或 English・用「再」或 then 串接':result.error||result.steps.map(s=>/[一-鿿]/.test(text)?s.label:s.english||s.label).join('　›　');
    choices.replaceChildren();
    if(result.options){
      for(const option of result.options)button(choices,option,()=>fill(option,choice));
    }else if(result.ask){
      ['瑪吉 Maggie','莎拉 Sara','兩隻 Both'].forEach((name,i)=>button(choices,name,()=>fill(text,i)));
    }else if(enabled&&!text){
      for(const example of last?['再一次',...(last.at(-1).dog!=null?[last.at(-1).dog===1?'換瑪吉':'換莎拉']:[])]:['瑪吉過來','打開電視','拉窗簾','開燈'])
        button(choices,example,()=>fill(example));
    }else if(!result.steps){
      const prefix=text.match(/^.*(?:再|然後|\bthen\s+)/i)?.[0]||'';
      const hints=enabled?homeHints(text.slice(prefix.length)):[];
      for(const example of hints.length?hints:suggest(text))button(choices,example,()=>fill(prefix+example));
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
  input.oninput=()=>{choice=replay=undefined;preview();};
  panel.onsubmit=e=>{
    e.preventDefault();
    const text=input.value.trim(),{steps}=interpret(text);
    if(!steps||recognizer)return;
    const label=steps.map(s=>s.label).join(' › ');
    const old=history.findIndex(h=>h.label===label);
    if(old>=0)history.splice(old,1);
    history.unshift({text,choice,label,steps});history.length=Math.min(5,history.length);
    recent.hidden=false;recent.open=false;
    const row=recent.querySelector('div');row.replaceChildren();
    for(const h of history)button(row,'↻ '+h.label,()=>fill(h.text,h.choice,h.steps));
    if(!enabled)show(false);
    cancel?.();cancel=runPlan(steps,ctx);
    if(enabled){
      last=steps;
      answer(text,steps,cancel.ticket);
      input.value='';choice=replay=undefined;preview();input.blur();
    }
  };
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(Speech&&(!enabled||'processLocally' in Speech.prototype)){
    if(enabled)voice.querySelector('summary').textContent='本機語音輸入・Voice';
    voice.hidden=false;
    for(const [lang,label] of [['zh-TW','說中文'],['en-US','Speak English']]){
      button(voice.querySelector('div'),label,()=>{
        if(recognizer){recognizer.stop();return;}
        try{
          const r=recognizer=new Speech();if(enabled)r.processLocally=true;r.lang=lang;r.maxAlternatives=1;
          r.onresult=e=>{
            if(recognizer!==r)return;
            recognizer=null;
            fill(e.results[0][0].transcript);
          };
          r.onerror=()=>{if(recognizer===r)output.textContent='無法辨識，請檢查麥克風權限或改打字';};
          r.onend=()=>{if(recognizer===r){recognizer=null;if(output.textContent.startsWith('聆聽'))preview();}};
          r.start();output.textContent='聆聽中・再按一次停止';
        }catch{recognizer=null;output.textContent='無法使用語音，請改打字';}
      });
    }
  }
  // Always-on 🎤: keeps listening for short Chinese commands to the dogs
  // (「瑪吉過來坐下」「瑪吉蹦蹦轉一圈」) without opening the panel. Owner asked for it 12/21.
  const mic=Speech&&new URLSearchParams(location.search).get('mic')!=='off'?document.createElement('button'):null;
  let listening=false,listener=null,bubbleTimer;
  const bubble=document.createElement('div');
  bubble.className='mic-heard';bubble.hidden=true;bubble.setAttribute('aria-live','polite');
  const say=(text,ms=3200)=>{bubble.textContent=text;bubble.hidden=false;clearTimeout(bubbleTimer);bubbleTimer=setTimeout(()=>bubble.hidden=true,ms);};
  const paintMic=()=>{
    if(!mic)return;
    mic.innerHTML=listening?'🎙️ 聆聽中<small>Listening</small>':'🎤 語音<small>Voice</small>';
    mic.setAttribute('aria-pressed',String(listening));
    mic.classList.toggle('on',listening);
  };
  function heard(text){
    const result=interpret(text.trim());
    if(!result.steps){say('沒聽懂：「'+text+'」');return;}
    say('聽到：'+result.steps.map(s=>s.label).join(' › '));
    cancel?.();cancel=runPlan(result.steps,ctx);
    if(enabled)last=result.steps;
  }
  function listen(){
    if(!listening)return;
    try{
      const r=listener=new Speech();
      r.lang='zh-TW';r.continuous=true;r.interimResults=false;r.maxAlternatives=1;
      if('processLocally' in r)r.processLocally=true;
      r.onresult=e=>{
        for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)heard(e.results[i][0].transcript);
      };
      r.onerror=e=>{
        if(['not-allowed','service-not-allowed','audio-capture'].includes(e.error)){
          listening=false;paintMic();say('請允許麥克風權限後再按 🎤',5000);
        }
      };
      // Safari ends a session after a pause; restart while the user wants to listen.
      r.onend=()=>{if(listener===r){listener=null;if(listening)setTimeout(listen,250);}};
      r.start();
    }catch{listening=false;paintMic();say('這個瀏覽器無法使用語音，請改用指令打字');}
  }
  if(mic){
    mic.type='button';mic.className='mic-toggle';
    mic.title='語音指令（由瀏覽器辨識）：瑪吉過來・坐下・蹦蹦轉一圈';
    mic.onclick=()=>{
      listening=!listening;paintMic();
      if(listening){say('說：「瑪吉過來」「坐下」「蹦蹦轉一圈」',4000);listen();}
      else{const r=listener;listener=null;r?.abort();say('語音已關閉',1500);}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&listening){listening=false;const r=listener;listener=null;r?.abort();paintMic();}});
    paintMic();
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
  if(mic){trigger.after(mic);dock.append(bubble);dock.classList.add('with-mic');}
  dock.prepend(panel);
  dock.classList.add('with-command');
}
