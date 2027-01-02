import {homeIntent,runDevice} from './companion_home.js';
import {parse,variants,isQuestion,dropWipeDone,dropTrashDone} from './nl_grammar.js';
import {joinTime,mixed} from './nl_timed.js';
import {command} from './command_feedback.js';
import {heard} from './sound_log.js';

const special=[
  [/^(?:(?:主人|我們)?(?:帶|跟|和)著?(?:狗狗?|兩隻狗?|瑪吉(?:[、和跟]?莎拉)?|莎拉|牠們)(?:一起)?(?:出去|出門)(?:走一?走|走走|散步|遛遛)?|(?:我們|大家)?(?:一起)?(?:出去|出門)(?:走一?走|走走|遛個?狗|散步)|(?:我們|大家|主人|全家)?(?:一起)?(?:開始|出去|出門|去)?(?:散步|出去走走|走走|遛狗|蹓狗)(?:吧|囉|了)?|(?:帶|跟|和)(?:著)?(?:狗狗?|兩隻狗|瑪吉[、和跟]?莎拉|牠們|他們)(?:一起)?(?:出去|出門|去)?散步(?:吧)?|(?:go for a )?walk|walk the dogs|let['’]?s (go for a walk|walk)|everyone go for a walk)$/,'walk','全家出門散步'],
  [/^((?:看)?今天(?:要)?做什麼運動|(?:看)?今天(?:要)?練什麼|今天做什麼運動好呢?|今天要做什麼運動|what(?:'s| is) today['’]s workout|what exercise today|what workout today)$/,'idea','今日運動建議'],
  [/^((?:把)?燈(?:光)?(?:調)?暗(?:一點)?|暗一點|dim (?:the )?lights(?: a little)?)$/,'dim','調暗室內光線'],
  [/^((?:把)?燈(?:光)?(?:調)?亮(?:一點)?|亮一點|brighten (?:the )?lights(?: a little)?)$/,'bright','調亮室內光線']
];
const names=['瑪吉','莎拉','兩隻狗'];
export function understand(text,choice,last){
  const input=text.normalize('NFKC').trim().toLowerCase().replace(/[?!。.,]+$/,'');
  if(input.length>200)return parse(input,choice);
  if(isQuestion(input)&&!/什麼/.test(input))return {error:'這是問句，想做什麼直接說就好'};
  const steps=[];
  let subject=choice;
  const parts=dropWipeDone(dropTrashDone(joinTime(input))).replace(/^(主人|爸爸|瑪吉|莎拉)[，,、\s]+(?=.)/,'$1').replace(/^(先|再(?!來|一次|見|做一次|看一次|示範)|first )/,'').split(/然後|接著|(?<!別|不要|不用|(?:停止|停下)(?=再抱))再(?!說|(?:來)?一次|做一次|看一次|示範)|\b(?:and )?then\b/);
  for(const [index,raw] of parts.entries()){
    const s=raw.trim().replace(/^[,、 ]+|[,、 ]+$/g,'').replace(/^(請|please )/,'');
    const change=s.match(/^(?:換成?|改成|switch to |try )(瑪吉|莎拉|maggie|sarah?)$/);
    if(change||/^(再一次|再來一次|重來|again|repeat|one more time)$/.test(s)){
      const prior=steps.at(-1)??last?.at(-1);
      if(!prior||change&&prior.dog==null)return {error:'先告訴我想做什麼・Try a dog command first'};
      if(change){
        subject=/瑪吉|maggie/.test(change[1])?0:1;
        steps.push({...prior,dog:subject,label:prior.label.replace(/^.*? → /,names[subject]+' → ')});
      }else{
        const repeat=steps.length?[prior]:last;
        steps.push(...repeat);subject=prior.dog??subject;
      }
    }else{
      // There is no button that only ends a walk: say what does.
      if(/^(?:我們)?回家(?:吧|了)?$/.test(s))return {error:'要結束散步或正在做的事，說「停止」',options:['停止']};
      const forms=variants(s),prior=(steps.at(-1)??last?.at(-1))?.kind;
      let device;
      for(const v of forms)if(device=homeIntent(v,prior))break;
      if(device?.options){
        const join=/[一-鿿]/.test(input)?'然後':' then ';
        return {...device,options:device.options.map(v=>parts.map((part,i)=>i===index?v:part.trim()).join(join))};
      }
      const match=special.find(([re])=>forms.some(v=>re.test(v)));
      if(device)steps.push(device);
      else if(match)steps.push({kind:match[1],label:match[2]});
      else{
        const name=/^(瑪吉|莎拉|maggie|sarah?)$/.test(s);
        const result=parse(name?s+' 過來':s,subject);
        if(!result.steps)return result;
        steps.push(...result.steps);
        subject=steps.at(-1).dog??subject;
      }
    }
    if(steps.length>6)return {error:'一次最多六步'};
  }
  if(steps.slice(0,-1).some(s=>s.kind==='walk'))return {error:'請把散步排在最後一步・Walk last'};
  return mixed(steps)??{steps};
}

export function idea(day,en){
  return (en?['Try a stretch circuit today. Start with an overhead reach.','Try the fitness circuit with high knees and heel raises.','Try slow jogging in place today.']:
    ['今天來伸展吧！從向上伸展開始，再做體側伸展。','今天試試健身循環，跟著做原地抬膝和站姿提踵。','今天試試原地超慢跑，讓兩隻狗陪你動一動。'])[day%3];
}
export function speak(api,Utterance,text,en){
  const spoken=say(api,Utterance,text,en);
  if(spoken)heard('reply');
  return spoken;
}
/** The same voice without the log, for the 「測試聲音」 page. */
export function say(api,Utterance,text,en){
  try{
    const voice=api?.getVoices().find(v=>v.localService===true&&(en?/^en[-_]/i:/^zh[-_](TW|Hant)/i).test(v.lang));
    if(!voice)return false;
    const u=new Utterance(text);
    u.voice=voice;u.lang=voice.lang;api.speak(u);return true;
  }catch{return false;}
}
export function createCompanion(){
  let shade=0,target=0,until=0,called=-1;
  return {
    attention(id){return performance.now()<until&&(called===2||id==='狗-'+(called+1));},
    light(dt){shade+=(target-shade)*(1-Math.exp(-4*dt));if(Math.abs(target-shade)<.0005)shade=target;return shade;},
    handle(step,ctx){
      const syncExposure=()=>{
        const canvas=ctx?.stage?.querySelector('#view3d');
        if(canvas)canvas.style.filter=target?'brightness('+(1-target*.75)+')':'';
      };
      const {kind,label,dog}=step;
      if(dog!=null){called=dog;until=performance.now()+2400;}
      if(['on','off','time'].includes(kind)){target=0;syncExposure();}
      if(kind==='power'||kind==='curtain')return runDevice(step,ctx);
      if(kind==='walk')return command(kind,label,t=>{
        if(!ctx.walk)return t.fail('散步功能還沒載入，請稍後再試');
        t.progress('準備路線');
        // The page opens indoors (生活模式): leave that view first, and go back to it when the walk ends
        // or cannot start. openLife does nothing if the owner has meanwhile gone indoors another way.
        const inside=ctx.fpv.active;
        if(inside)ctx.fpv.setActive(false);
        const back=()=>{if(inside)ctx.fpv.openLife?.();};
        const stay=text=>{back();t.fail(text);};
        Promise.resolve(ctx.walk(t,{onEnd:back})).then(ok=>ok?t.done():stay('無法出發，請檢查散步路線')).catch(()=>stay('路線載入失敗'));
      });
      if(kind==='idea')return command(kind,label,t=>t.done());
      if(kind==='dim'||kind==='bright')return command(kind,label,t=>{
        target=Math.max(0,Math.min(.8,target+(kind==='dim'?.2:-.2)));syncExposure();t.done();
      });
    }
  };
}
