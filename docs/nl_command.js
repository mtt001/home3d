import {speechGuard,guardedSpeech} from './voice_safety.js';
import {unlockJuiceAudio} from './juice_audio.js';
import {homeHints} from './companion_home.js';
import {parse,suggest} from './nl_grammar.js';
import {understand,idea,speak,createCompanion} from './companion.js';
import {wanderPlay,afterPet} from './nl_actions.js';
import {installActivities} from './activity_panel.js';
import {read,createPlans,planCard,covers} from './activity_plan.js';
import {sense,elsewhere} from './voice_sense.js';
import {examples,sayList} from './voice_examples.js';
import {walkWord,onWalk,followWord,follow} from './say_more.js';
import {question,answer as answerHome,facts} from './home_answers.js';
import {installDayView,asksForDay} from './day_view.js';

export function install(ctx){
  ctx.fpv.setWanderPlay?.(wanderPlay(ctx));
  ctx.fpv.setAfterPet?.(afterPet(ctx));
  const dock=ctx.stage.querySelector('.home-dock');
  globalThis.__dogPoses=ctx.dogs;   // debug / screenshot hook
  if(!dock||new URLSearchParams(location.search).get('commands')==='off')return;
  const enabled=new URLSearchParams(location.search).get('companion')!=='off';
  // Several things in one sentence (activity_plan.js).
  const plans=createPlans(ctx,{card:planCard(ctx.stage,t=>interpret(t))});
  globalThis.__plans=plans;   // debug / screenshot hook
  const chain=text=>enabled?read(text,{interpret:(t,dog)=>interpret(t,dog),resolve}):null;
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
  const moment=()=>({room:ctx.fpv.currentRoom,walking:!!globalThis.document?.body?.classList?.contains('journey-active')});
  function interpret(text,dog=choice){
    if(plans.active&&/^(?:跳過(?:這一?步)?|下一步)$/.test(text))return {steps:[{kind:'skip-step',label:'跳過'}]};
    if(speechGuard(text)==='meal')return {options:guardedSpeech([text]).choices,error:'誰要吃飯？'};
    return replay?{steps:replay}:ctx.games?.bare?.(text)??(enabled?understand(text,dog,last):parse(text,dog));
  }
  const whole=text=>!replay&&chain(text)||interpret(text);
  function answer(text,steps,ticket){
    const en=!/[一-鿿]/.test(text);
    const turn=document.createElement('p'),user=document.createElement('b'),reply=document.createElement('span');
    user.textContent=text;turn.append(user,reply);chat.append(turn);
    if(chat.children.length>4)chat.firstChild.remove();
    const paint=()=>{
      const busy=ticket?.state==='running';
      const message=busy?(ticket.waiting?ticket.detail:en?'On it…':'好，正在進行。'):ticket?.state==='cancel'?(en?'Cancelled.':'已取消。'):
        ticket?.state!=='done'?(ticket?.detail||'動作尚未就緒'):
        steps.some(s=>s.kind==='idea')?idea(new Date().getDate(),en):
        en?'Done.':ticket.reply||steps.map(s=>s.label.replace(' → ','')).join('，')+'，完成了。';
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
    const text=input.value.trim(),result=whole(text),asked=enabled&&question(text);
    submit.disabled=!result.steps&&!(enabled&&(meant(text)||asksForDay(text)));
    output.textContent=!text?'⌘K・中文或 English・用「再」或 then 串接':result.error||result.steps.map(s=>/[一-鿿]/.test(text)?s.label:s.english||s.label).join('　›　');
    choices.replaceChildren();
    if(asked){output.textContent=answerHome(asked,facts(ctx,plans));return;}
    if(result.options){
      for(const option of result.options)button(choices,option,()=>fill(option,choice));
    }else if(result.ask){
      ['瑪吉 Maggie','莎拉 Sara','兩隻 Both'].forEach((name,i)=>button(choices,name,()=>fill(text,i)));
    }else if(enabled&&!text){
      if(last)for(const example of ['再一次',...(last.at(-1).dog!=null?[last.at(-1).dog===1?'換瑪吉':'換莎拉']:[])])
        button(choices,example,()=>fill(example));
      const title=document.createElement('small');title.textContent='可以這樣說';choices.append(title);
      for(const example of examples(moment()))button(choices,example,()=>{fill(example);panel.requestSubmit?.();});
    }else if(!result.steps){
      const prefix=text.match(/^.*(?:再|然後|\bthen\s+)/i)?.[0]||'';
      const hints=enabled?homeHints(text.slice(prefix.length)):[];
      for(const example of hints.length?hints:sense(text)?.choices??suggest(text))button(choices,example,()=>fill(prefix+example));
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
  // The activity buttons: the typed words, the typed path, without the input box.
  installActivities(ctx,dock,text=>{
    const {steps}=enabled?understand(text,undefined,last):parse(text);
    if(!steps)return;
    if(steps.some(s=>s.kind==='juice'))unlockJuiceAudio();
    cancel=plans.go(steps,cancel);
    if(enabled)last=steps;
    return cancel.ticket;
  });
  trigger.onclick=()=>show(panel.hidden);
  close.onclick=()=>show(false);
  input.oninput=()=>{choice=replay=undefined;preview();};
  panel.onsubmit=e=>{
    e.preventDefault();
    const text=input.value.trim();
    if(/果汁|香蕉牛奶/.test(text))unlockJuiceAudio();
    if(enabled&&!recognizer&&(meant(text)||asksForDay(text))){input.value='';show(false);heard(text);return;}
    const {steps}=whole(text);
    if(!steps||recognizer)return;
    const label=steps.map(s=>s.label).join(' › ');
    const old=history.findIndex(h=>h.label===label);
    if(old>=0)history.splice(old,1);
    history.unshift({text,choice,label,steps});history.length=Math.min(5,history.length);
    recent.hidden=false;recent.open=false;
    const row=recent.querySelector('div');row.replaceChildren();
    for(const h of history)button(row,'↻ '+h.label,()=>fill(h.text,h.choice,h.steps));
    if(!enabled)show(false);
    cancel=plans.go(steps,cancel);
    if(enabled){
      last=steps.filter(s=>!s.unclear);
      answer(text,steps,cancel.ticket);
      input.value='';choice=replay=undefined;preview();input.blur();
      // The panel covers the owner and dogs; the banner at the top reports the result.
      // An exercise idea is only text in this panel, so it stays open.
      if(!steps.some(s=>s.kind==='idea'))show(false);
    }
  };
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
  // A browser without the Chinese speech pack refuses on-device recognition. It used to fail in
  // silence and look as if it were listening (owner's MacBook 12/22); now it goes online and says so.
  let onDevice=true,checked;
  const ONLINE='改用線上語音辨識（這個瀏覽器沒有中文語音包）';
  const checkPack=()=>checked||=Promise.resolve().then(()=>Speech.available?.({langs:['zh-TW'],processLocally:true}))
    .then(state=>{if(state&&state!=='available')onDevice=false;}).catch(()=>{});
  // Comparing by sound needs a 20 KB table, so it loads only once someone speaks.
  let matcher,respell;
  const loadMatcher=()=>import('./voice_match.js').then(m=>{respell=m.respell;matcher=m.match;}).catch(()=>{});
  const texts=result=>Array.from(result,r=>r.transcript.trim()).filter(Boolean);
  // Talk about something else gets no buttons from any reader; an order still runs.
  function resolve(said){
    const found=readSaid(said);
    return !found.result&&elsewhere(said[0])?{}:found;
  }
  function readSaid(said){
    const guarded=guardedSpeech(said,matcher,interpret);
    if(guarded)return guarded;
    for(const text of said){const result=interpret(text);if(result.steps)return {text,result};}
    for(const text of said){
      const result=interpret(text);
      if(result.options)return {choices:result.options,why:result.error};
      if(result.ask){
        const guess=matcher?.(said,interpret);
        return guess?.result?guess:{choices:['瑪吉','莎拉','兩隻狗'].map(n=>n+text),why:'哪一隻狗？'};
      }
    }
    const heardAs=matcher?.(said,interpret);
    // How things are, not an order: offer what one would do about it.
    return heardAs?.result?heardAs:sense(said[0])||heardAs||{};
  }
  if(Speech&&(!enabled||'processLocally' in Speech.prototype)){
    if(enabled)voice.querySelector('summary').textContent='本機語音輸入・Voice';
    voice.hidden=false;
    for(const [lang,label] of [['zh-TW','說中文'],['en-US','Speak English']]){
      button(voice.querySelector('div'),label,()=>{
        if(recognizer){recognizer.stop();return;}
        try{
          const r=recognizer=new Speech();if(enabled)r.processLocally=onDevice;r.lang=lang;r.maxAlternatives=3;loadMatcher();
          r.onresult=e=>{
            if(recognizer!==r)return;
            recognizer=null;
            const said=texts(e.results[0]);fill(resolve(said).text||said[0]);
          };
          r.onerror=e=>{
            if(recognizer!==r)return;
            if(e?.error==='language-not-supported'&&onDevice){onDevice=false;output.textContent='這個瀏覽器沒有本機語音包，改用線上辨識，請再按一次';}
            else output.textContent='無法辨識，請檢查麥克風權限或改打字';
          };
          r.onend=()=>{if(recognizer===r){recognizer=null;if(output.textContent.startsWith('聆聽'))preview();}};
          r.start();output.textContent='聆聽中・再按一次停止';
        }catch{recognizer=null;output.textContent='無法使用語音，請改打字';}
      });
    }
  }
  // Always-on 🎤: keeps listening for short Chinese commands to the dogs
  // (「瑪吉過來坐下」「瑪吉蹦蹦轉一圈」) without opening the panel. Owner asked for it 12/21.
  const mic=Speech&&new URLSearchParams(location.search).get('mic')!=='off'?document.createElement('button'):null;
  let listening=false,listener=null,hudTimer,watch,shortRuns=0;
  // Voice status lives on the stage, not the dock: on iPad the dock fades out at rest,
  // so the owner never saw what was heard (12/21). Stays visible while listening.
  const hud=document.createElement('div');
  hud.className='voice-hud';hud.hidden=true;hud.setAttribute('role','status');hud.setAttribute('aria-live','polite');
  hud.innerHTML='<span class="vh-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>'+
    '<span class="vh-text"><b></b><span class="vh-plan"></span><span class="vh-state"></span></span>'+
    '<button type="button" class="vh-stop" aria-label="關閉語音">✕</button>';
  const [hudTitle,hudPlan,hudState]=hud.querySelectorAll('b,.vh-plan,.vh-state');
  const IDLE_HINT='說：「瑪吉過來」「坐下」「去玩玩」「找球球」';
  const hudShow=(mode,title,plan='',state='')=>{
    hud.hidden=false;hud.dataset.mode=mode;
    hudTitle.textContent=title;hudPlan.textContent=plan;hudState.textContent=state;
    hudPlan.hidden=!plan;hudState.hidden=!state;
  };
  let tips;   // 「可以這樣說」
  const idle=()=>{
    clearTimeout(hudTimer);clearInterval(watch);
    if(!listening){hud.hidden=true;return;}
    hudShow('listen','🎙️ 聆聽中…',IDLE_HINT);
    if(tips)button(hudPlan,'可以這樣說',()=>tips.toggle());
  };
  const later=(ms)=>{clearTimeout(hudTimer);hudTimer=setTimeout(idle,ms);};
  const say=(text,ms=3200,mode='note')=>{hudShow(mode,text);later(ms);};
  const paintMic=()=>{
    if(!mic)return;
    mic.innerHTML=listening?'🎙️ 聆聽中<small>Listening</small>':'🎤 語音<small>Voice</small>';
    mic.setAttribute('aria-pressed',String(listening));
    mic.classList.toggle('on',listening);
    ctx.stage.classList.toggle('voice-listening',listening);
  };
  const STATE={received:'收到，準備中…',running:'執行中…',done:'✓ 完成',fail:'✕ 沒有完成',cancel:'已取消'};
  // The microphone also hears the dogs. Their bark must not come back as the command 「汪汪」.
  let barkedAt=-Infinity;
  globalThis.addEventListener?.('home3d:dog-cue',e=>{if(e.detail?.action==='bark')barkedAt=performance.now();});
  const echo=t=>performance.now()-barkedAt<4000&&/^[汪旺王嗚喔哦歐\s。！!]+$/.test(t);
  // On a walk, or about the last request: say_more.js. true when the words were meant that way.
  const meant=text=>moment().walking&&walkWord(text)||last&&followWord(text);
  function inContext(text){
    const walk=moment().walking&&walkWord(text),word=last&&followWord(text);
    if(!walk&&!word)return false;
    const found=walk?{line:onWalk(walk)}:follow(word,{last,plans,cancel,ctx,interpret});
    if(found.cancel)cancel=found.cancel;
    clearInterval(watch);
    hudShow(found.choices?'miss':'done',found.line,found.choices?' ':'','聽到「'+text+'」');
    if(found.choices){
      hudPlan.replaceChildren();
      for(const option of found.choices)button(hudPlan,option,()=>{found.before();heard(option);});
    }
    later(found.choices?8000:5000);
    if(found.run)heard(found.run);
    return true;
  }
  function heard(said){
    said=[said].flat().map(t=>t.trim()).filter(Boolean);
    const text=said[0];if(!text||echo(text))return;
    tips?.hide();
    if(inContext(text))return;
    if(enabled&&asksForDay(text)){clearInterval(watch);hud.hidden=true;globalThis.dispatchEvent?.(new Event('home3d:open-day'));return;}
    // A question about the home is answered, and nothing is started.
    const asked=question(respell?.(text)??text);
    if(asked){
      clearInterval(watch);
      hudShow('done',answerHome(asked,facts(ctx,plans)),'','聽到「'+text+'」');later(8000);return;
    }
    const many=chain(text);
    const {result,choices:near,why}=many?.steps?{result:many}:many?{choices:[],why:many.error}:resolve(said);
    clearInterval(watch);
    if(!result){
      if(near?.length){
        hudShow('miss',why||'你是說…？',' ','聽到「'+text+'」・點一下或再說一次');
        hudPlan.replaceChildren();for(const option of near.slice(0,3))button(hudPlan,option,()=>heard(option));
      }else{
        const hints=elsewhere(text)?[]:suggest(text);
        hudShow('miss','沒聽懂「'+text+'」',hints.length?' ':'',hints.length?'你可以說':'');
        hudPlan.replaceChildren();for(const option of hints)button(hudPlan,option,()=>heard(option));
      }
      later(8000);return;
    }
    const plan='→ '+result.steps.map(s=>s.label).join(' › ');
    hudShow('got','聽到「'+text+'」',plan,STATE.running);
    cancel=plans.go(result.steps,cancel);
    if(enabled)last=result.steps.filter(s=>!s.unclear);
    const ticket=cancel?.ticket;
    if(ticket?.waiting)hudState.textContent=ticket.detail;
    let started=performance.now();
    // Follow the action until it finishes, so the owner sees it was carried out.
    watch=setInterval(()=>{
      const st=ticket?.state;
      const detail=ticket?.detail&&st!=='done'?'　'+ticket.detail:'';
      // While the scene loads, say so instead of 「執行中」; the 30 s watch starts after it.
      if(ticket?.waiting)started=performance.now();
      hudState.textContent=ticket?.waiting?ticket.detail:(st==='done'&&ticket.reply?ticket.reply:(STATE[st]||STATE.running)+detail);hudState.hidden=false;
      hud.dataset.mode=st==='fail'?'miss':st==='done'?'done':'got';
      if(!ticket||['done','fail','cancel'].includes(st)||performance.now()-started>30000){clearInterval(watch);later(st==='fail'?7000:4000);}
    },250);
  }
  globalThis.__heard=t=>matcher?heard(t):loadMatcher().then(()=>heard(t));   // as after the microphone started
  function listen(){
    if(!listening||listener)return;
    try{
      const r=listener=new Speech();let began=performance.now();
      r.lang='zh-TW';r.continuous=true;r.interimResults=true;r.maxAlternatives=3;
      if('processLocally' in r)r.processLocally=onDevice;
      let sound=false,problem='',deaf;
      const silent=setTimeout(()=>{if(listener===r&&!sound&&hud.dataset.mode==='listen')hudShow('listen','🎙️ 還沒收到聲音','請檢查麥克風是否靜音，或瀏覽器選到別的麥克風');},8000);
      r.onsoundstart=r.onspeechstart=()=>{
        if(!sound){sound=true;if(hud.dataset.mode==='listen')idle();}
        // Hears speech but writes nothing down: the local recogniser is not working.
        if(r.processLocally&&!deaf)deaf=setTimeout(()=>{if(listener===r&&onDevice){onDevice=false;shortRuns=0;began=-Infinity;say('本機語音沒有反應，改用線上辨識，請再說一次',3500);r.abort();}},7000);
      };
      try{if(navigator.audioSession)navigator.audioSession.type='play-and-record';}catch{}
      r.onresult=e=>{
        clearTimeout(deaf);sound=deaf=true;
        for(let i=e.resultIndex;i<e.results.length;i++){
          const t=e.results[i][0].transcript;
          if(e.results[i].isFinal){shortRuns=0;heard(texts(e.results[i]));}
          else if(hud.dataset.mode==='listen'||hud.dataset.mode==='hear')hudShow('hear','🎤 '+t+'…',IDLE_HINT);
        }
      };
      r.onerror=e=>{
        if(['not-allowed','service-not-allowed','audio-capture'].includes(e.error)){
          stopListening();say(e.error==='audio-capture'?'找不到麥克風，請檢查系統的聲音輸入':'請允許麥克風權限後再按 🎤',6000,'miss');
        }else if(e.error==='language-not-supported'){
          if(onDevice&&'processLocally' in r){onDevice=false;shortRuns=0;began=-Infinity;say(ONLINE,3500);}
          else{stopListening();say('這個瀏覽器不支援中文語音，請改用指令打字',6000,'miss');}
        }else if(e.error==='network')problem='線上語音辨識連不上，請檢查網路或 VPN，或改用 Safari';
      };
      // Safari ends a session after a pause; restart while the user wants to listen,
      // backing off when sessions end at once so a failing mic cannot spin the page.
      r.onend=()=>{
        clearTimeout(silent);clearTimeout(deaf);
        if(listener!==r)return;listener=null;if(!listening)return;
        if(problem){stopListening();say(problem,8000,'miss');return;}
        shortRuns=performance.now()-began<1500?shortRuns+1:0;
        if(shortRuns>8){stopListening();say('語音一直中斷，已暫停；再按 🎤 重試',6000,'miss');return;}
        setTimeout(listen,Math.min(4000,250*2**shortRuns));
      };
      r.start();
    }catch{stopListening();say('這個瀏覽器無法使用語音，請改用指令打字',5000,'miss');}
  }
  function stopListening(){
    listening=false;const r=listener;listener=null;r?.abort();paintMic();tips?.hide();
    try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}
    idle();
  }
  hud.querySelector('.vh-stop').onclick=()=>{stopListening();say('語音已關閉',1500);};
  if(mic){
    mic.type='button';mic.className='mic-toggle';
    mic.title='語音指令（由瀏覽器辨識）：瑪吉過來・瑪吉叫・坐下・蹦蹦轉一圈';
    mic.onclick=()=>{
      if(listening){stopListening();say('語音已關閉',1500);return;}
      listening=true;shortRuns=0;loadMatcher();paintMic();idle();checkPack().then(listen);
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&listening)stopListening();});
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
  // Once a walk has really started, the panel would cover the owner and the dogs. A walk that fails keeps its reply.
  if(globalThis.MutationObserver&&document.body?.classList){
    let walking=document.body.classList.contains('journey-active');
    new MutationObserver(()=>{
      const next=document.body.classList.contains('journey-active');
      if(next&&!walking&&!panel.hidden)show(false);
      walking=next;
    }).observe(document.body,{attributes:true,attributeFilter:['class']});
  }
  dock.querySelector('nav').lastElementChild.before(trigger);
  if(mic){trigger.after(mic);dock.classList.add('with-mic');}
  ctx.stage.append(hud);
  installDayView(ctx);
  // After a set he does not wipe or drink by himself what the running list does anyway.
  ctx.fpv.setAfterPlanned?.(kind=>plans.active&&covers(plans.items,kind));
  tips=sayList(ctx.stage,moment,text=>globalThis.__heard(text));
  window.addEventListener('home3d:say-list',()=>tips.toggle());
  dock.prepend(panel);
  dock.classList.add('with-command');
}
