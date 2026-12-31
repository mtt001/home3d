// 「人物／活動」 as two groups of buttons (owner 12/23): dock, then one button. Every button sends the
// words the owner would type or say, through the command panel's own path (`run`), so feedback,
// cancelling and rules stay the same. Crouch, TV off and stop-life reuse the HUD's own buttons.
export const activities=[
  // key, icon, 中文, English, command, owner scenes that mean "he is doing it"
  {group:'owner',key:'tv',icon:'📺',zh:'看電視',en:'Watch TV',text:'看電視',scenes:['tv']},
  {group:'owner',key:'pad',icon:'📱',zh:'看 iPad',en:'iPad',text:'看 iPad',scenes:['pad']},
  {group:'owner',key:'read',icon:'📖',zh:'看書',en:'Read',text:'看書',scenes:['read']},
  {group:'owner',key:'coffee',icon:'☕',zh:'喝咖啡',en:'Coffee',text:'泡咖啡',scenes:['brew','coffee']},
  {group:'owner',key:'juice',icon:'🥤',zh:'打果汁',en:'Juice',text:'打果汁',scenes:['juice']},
  {group:'owner',key:'cook',icon:'🍳',zh:'煮飯',en:'Cook',text:'煮飯',scenes:['cook']},
  {group:'owner',key:'fridge',icon:'🥛',zh:'拿牛奶',en:'Fridge',text:'開冰箱',scenes:['fridge']},
  {group:'owner',key:'balcony',icon:'🪴',zh:'陽台澆花',en:'Balcony',text:'澆花',scenes:['balcony']},
  {group:'owner',key:'drink',icon:'💧',zh:'喝水',en:'Water',text:'喝水',scenes:['drink']},
  {group:'owner',key:'phone',icon:'📞',zh:'接電話',en:'Phone',text:'接電話',scenes:['phone']},
  {group:'owner',key:'music',icon:'🎧',zh:'聽音樂',en:'Music',text:'聽音樂',scenes:['music']},
  {group:'owner',key:'workout',icon:'🏋️',zh:'健身',en:'Workout',text:'開始健身',off:'停止健身',scenes:[]},
  {group:'owner',key:'crouch',icon:'🧎',zh:'蹲下',en:'Crouch',scenes:[]},
  {group:'owner',key:'sleep',icon:'🛏️',zh:'睡覺',en:'Sleep',text:'睡覺',scenes:['sleep']},
  {group:'dogs',key:'call',icon:'🐕',zh:'過來',en:'Come',text:'過來'},
  {group:'dogs',key:'sit',icon:'🐶',zh:'坐下',en:'Sit',text:'坐下'},
  {group:'dogs',key:'pet',icon:'✋',zh:'摸摸',en:'Pet',text:'兩隻狗摸摸'},
  {group:'dogs',key:'search',icon:'🔍',zh:'找球球',en:'Find ball',text:'找球球'},
  {group:'dogs',key:'romp',icon:'🐾',zh:'去玩玩',en:'Play',text:'去玩玩'},
  {group:'dogs',key:'spin',icon:'🔄',zh:'轉一圈',en:'Spin',text:'轉一圈'},
  {group:'dogs',key:'meal',icon:'🍚',zh:'餵飯',en:'Feed',text:'餵飯',scenes:['feed','bowls']},
  {group:'dogs',key:'water',icon:'💧',zh:'換水',en:'Fresh water',text:'換水'},
  {group:'dogs',key:'sofa',icon:'🛋️',zh:'上沙發',en:'Sofa',text:'兩隻狗上沙發'}
];
const titles={owner:['主人','Owner'],dogs:['瑪吉・莎拉','Dogs']};

export function installActivities(ctx,dock,run){
  // The compact menu submits through the very same command session.
  ctx.runActivity=run;
  globalThis.addEventListener?.('home3d:activity',e=>run(e.detail));   // the dog's own tap menu
  const section=dock.querySelector('[data-section="people"]'),host=ctx.stage,{fpv}=ctx;
  if(!section)return;
  const root=document.createElement('div');
  root.className='activities';
  root.innerHTML=Object.entries(titles).map(([group,[zh,en]])=>
    `<div role="group" aria-label="${zh} ${en}" data-who="${group}"><h3><span lang="zh-Hant">${zh}</span><small lang="en">${en}</small></h3><div class="grid">${
      activities.filter(a=>a.group===group).map(a=>
        `<button type="button" data-act="${a.key}" aria-label="${a.zh} ${a.en}"><span aria-hidden="true">${a.icon}</span><span class="name"><span lang="zh-Hant">${a.zh}</span><small lang="en">${a.en}</small></span></button>`).join('')
    }</div></div>`).join('')+'<p role="status" aria-live="polite" hidden></p>';
  section.prepend(root);
  // 帶路 and 生活模式 are the owner's too; they keep their own buttons.
  const mine=root.querySelector('[data-who=owner] .grid');
  for(const s of ['.dog-guide','.dock-quick']){const node=dock.querySelector(s);if(node)mine.append(node);}
  dock.classList.add('with-activities');

  const note=root.querySelector('p'),tickets=new Map(),find=s=>host.querySelector(s);
  const buttons=new Map(activities.map(a=>[a.key,root.querySelector('[data-act="'+a.key+'"]')]));
  const posture=()=>find('.fpv-events .posture');
  const doing=a=>!!a.scenes?.includes(fpv.ownerScene??fpv.ownerActivity?.id);
  // Sitting also offers 「站起」, so a seat does not count as crouching.
  const running=a=>a.key==='crouch'?!!fpv.active&&!fpv.seatItemId&&!!posture()?.textContent.includes('站起')
    :a.key==='workout'?host.dataset.fpvWorkout==='1'
    :doing(a)||tickets.get(a.key)?.state==='running';
  const close=()=>{if(host.dataset.panel==='people')dock.querySelector('[data-group=people]').click();};

  function paint(){
    for(const a of activities){
      const button=buttons.get(a.key),on=running(a),ticket=tickets.get(a.key);
      const why=!on&&(ticket?.state==='fail'?ticket.detail:'');
      if(button.getAttribute('aria-pressed')!==String(on))button.setAttribute('aria-pressed',String(on));
      button.toggleAttribute('data-unavailable',!!why);
      button.title=why||(on?'再點一次停止 / Tap again to stop':a.zh+' '+a.en);
    }
  }
  const say=text=>{note.textContent=text;note.hidden=!text;if(text)note.scrollIntoView?.({block:'nearest'});};
  function stop(a){
    if(a.key==='crouch'){posture()?.click();return;}
    if(a.off){run(a.off);return;}
    const ticket=tickets.get(a.key);
    if(ticket?.state==='running'){ticket.cancel();return;}
    // Manual TV is left with the TV button; a household scene ends with 停止生活.
    find('.quick [data-action="'+(fpv.ownerScene?'life':'tv')+'"]')?.click();
  }
  function start(a){
    if(a.key!=='crouch'){tickets.set(a.key,run(a.text));return;}
    if(!fpv.active)find('#bfpv')?.click();
    const button=fpv.active&&posture();
    if(button)button.click();else return '請先返回室內並結束拖曳';
  }
  for(const a of activities)buttons.get(a.key).addEventListener('click',()=>{
    say('');
    const on=running(a);
    const refused=on?stop(a):start(a);
    const ticket=tickets.get(a.key);
    paint();
    // A refusal at once keeps the panel open with the reason; otherwise the picture is free.
    if(refused||!on&&ticket?.state==='fail')say(a.zh+'：'+(refused||ticket.detail));
    else close();
  });

  let timer;
  const sync=()=>{
    const open=host.dataset.panel==='people';
    if(open){
      // At most 40 % of the picture's height; the rest scrolls inside.
      dock.style.setProperty('--stage-h',host.clientHeight+'px');
      dock.style.setProperty('--stage-w',host.clientWidth+'px');
      paint();
    }else say('');
    if(open&&!timer)timer=setInterval(paint,400);
    else if(!open){clearInterval(timer);timer=0;}
  };
  new MutationObserver(sync).observe(host,{attributes:true,attributeFilter:['data-panel']});
  globalThis.addEventListener?.('resize',sync);
  sync();
}
