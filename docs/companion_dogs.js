import {quietHours} from './jrt_voice.js';
const names=['瑪吉','莎拉'];
const ids=['狗-1','狗-2'];
const action={come:'跑向主人',call:'等主人摸摸',pet:'享受摸摸',throw:'追球',pick:'撿球',carry:'把球叼回來',give:'送球給主人',search:'找玩具',find:'找到玩具',meal:'吃飯',supper:'跑向飯碗',invite:'邀主人玩球'};
const posture={walk:'走動中',chase:'跑步中',rest:'休息中',down:'趴著休息',sit:'坐著',eat:'吃飯',stretch:'伸懶腰',sniff:'聞聞地板',stand:'站著觀察'};
const behaviour={follow:'跟著主人',bow:'邀請玩耍',scratch:'抓癢',shake:'甩甩身體',roll:'打滾',nest:'準備小睡',window:'看窗外',groom:'整理毛髮',desk:'陪主人工作',yawn:'打呵欠'};
export function dogStatus(p,game,answering){
  if(!p)return '目前不在場';
  if(answering)return '聽見了，正在回應';
  if(p.airborne)return '跳躍中';
  if(p.sofa==='sleep')return '在沙發上小睡';
  if(p.sofa==='watch')return '一起看電視';
  if(game?.lead===p.id&&action[game.phase])return action[game.phase];
  return behaviour[p.activity]||posture[p.state]||'四處張望';
}
export function response(age,sara){
  if(age<=0||age>=2.4)return;
  const pulse=(start,width)=>Math.sin(Math.PI*Math.max(0,Math.min(1,(age-start)/width)))**2;
  const weight=pulse(0,2.4);
  return {nod:.24*(pulse(0,.36)+(sara?pulse(.37,.34):0))+.13*weight,
    tilt:(sara?-.31:.25)*weight,wag:.55*weight*Math.sin(age*(sara?18:15)),weight};
}

export function installDogs(ctx,panel,tools,button){
  const row=document.createElement('div');
  row.className='dog-now';
  const cards=names.map((name,i)=>button(row,name,()=>{panel.querySelector('input').value=name+'過來';panel.querySelector('input').dispatchEvent(new Event('input'));}));
  panel.querySelector('.home-chat').after(row);
  const voice=ctx.stage.querySelector('button[aria-label="開啟狗叫聲"],button[aria-label="關閉狗叫聲"]');
  if(voice){
    const sound=button(tools,'狗叫聲',()=>voice.click());
    const sync=()=>sound.setAttribute('aria-pressed',voice.getAttribute('aria-pressed'));
    new MutationObserver(sync).observe(voice,{attributes:true,attributeFilter:['aria-pressed']});sync();
  }
  const replies=new Map();
  const active=id=>replies.has(id)&&performance.now()-replies.get(id)<2400;
  ctx.companion.reply=id=>active(id)?response((performance.now()-replies.get(id))/1000,id===ids[1]):undefined;
  function update(){
    if(panel.hidden)return;
    const dogs=ctx.dogs?.()||[];
    cards.forEach((b,i)=>{
      const id=ids[i],p=ctx.visible(id)&&dogs.find(d=>d.id===id);
      const status=document.body.classList.contains('journey-active')?'全家散步中':dogStatus(p,ctx.play.game,active(id));
      const text=names[i]+'・'+status;
      if(b.textContent!==text)b.textContent=text;
      b.title='叫'+names[i]+'過來';b.disabled=!p;
    });
  }
  new MutationObserver(update).observe(panel,{attributes:true,attributeFilter:['hidden']});
  setInterval(update,600);
  const bubbles=new Map();
  function answer(id){
    if(!ids.includes(id)||!ctx.visible(id)||!ctx.dogs().some(p=>p.id===id))return;
    const start=performance.now();
    replies.set(id,start);update();
    bubbles.get(id)?.remove();
    const el=document.createElement('div');
    el.className='dog-answer';el.textContent=id===ids[0]?'瑪吉　汪！':'莎拉　汪汪！';
    if(!quietHours())ctx.stage.append(el);bubbles.set(id,el);   // no 「汪！」 while they may not bark
    function frame(now){
      if(replies.get(id)!==start)return;
      if(now-start>=2400||!ctx.visible(id)||document.hidden||ctx.stage.classList.contains('cinema')){
        el.remove();bubbles.delete(id);replies.delete(id);update();return;
      }
      const v=ctx.projectDog(id);
      el.hidden=!v||Math.abs(v.x)>1||Math.abs(v.y)>1||Math.abs(v.z)>1;
      if(!el.hidden){
        el.style.left=Math.min(88,Math.max(12,50+50*v.x))+'%';
        el.style.top=Math.max(15,50-50*v.y)+'%';
      }
      requestAnimationFrame(frame);
    }
    frame(start);
  }
  // A bark chosen on the 「狗叫」 page nods as an answer does: head and tail only, nothing else moves.
  window.addEventListener('home3d:dog-reply',({detail})=>answer(detail?.id));
  window.addEventListener('home3d:dog-cue',({detail})=>{
    if(detail?.action!=='call'||!detail.recall)return;
    answer(detail.id);
    const other=detail.recall.find(id=>id!==detail.id);
    if(other)setTimeout(()=>{
      if(!ctx.play.game.phase||!active(detail.id)||!ctx.visible(other))return;
      answer(other);
      window.dispatchEvent(new CustomEvent('home3d:dog-cue',{detail:{id:other,action:'call'}}));
    },530);
  });
}
