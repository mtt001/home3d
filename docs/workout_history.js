import {workoutSummary,clearWorkouts} from './workout_log.js';
import {FITNESS,WARMUP,STRETCH,MOBILITY,BADUANJIN,DYNAMIC,TAICHI,YOGA} from './avatar_exercise.js';

const moves=new Map([...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC,...TAICHI,...YOGA,
  {id:'easeMarch',name:'緩和踏步',en:'Cool down'},{id:'jog',name:'原地超慢跑',en:'Slow jogging'}].map(m=>[m.id,m]));
const programs={
  'baduanjin-set':'八段錦・Baduanjin','taichi-set':'太極・Tai chi','yoga-set':'瑜伽・Yoga',
  'dynamic-set':'動態伸展・Dynamic stretch','legs-set':'腿部・Legs','core-set':'核心・Core',
  'upper-set':'上半身・Upper body','neck-set':'肩頸・Neck & shoulders',
  'warmup-set':'暖身・Warm-up','stretch-set':'全身拉筋・Stretch',
  'stretch-area-set':'伸展・Stretch','mobility-set':'肩髖拉筋・Mobility','jog-set':'超慢跑・Slow jogging',
  'fitness-set':'健身・Fitness'
};
const moveName=id=>{
  const m=moves.get(id);
  return m?m.name+(m.en?'・'+m.en:''):'動作・Movement';
};
function programName(r){
  if(!r)return '';
  if(programs[r.id])return programs[r.id];
  if(moves.has(r.id))return moveName(r.id);
  if(typeof r.label==='string'&&r.label)return r.label;
  if(r.label&&typeof r.label==='object')return [r.label.zh,r.label.en].filter(Boolean).join('・');
  return '運動・Workout';
}
const minutes=s=>s>0&&s<3?'<0.1':Math.round(Math.max(0,Number(s)||0)/60*10)/10;
const dateText=key=>{
  const d=new Date(key+'T12:00:00Z');
  return Number.isNaN(d.getTime())?key:d.getUTCMonth()+1+'/'+d.getUTCDate();
};
const stamp=ms=>new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms);
function styles(){
  if(document.querySelector('link[data-workout-history-style]'))return;
  const link=document.createElement('link');
  link.rel='stylesheet';link.href=new URL('./workout_history.css',import.meta.url).href;
  link.dataset.workoutHistoryStyle='';document.head.append(link);
}
let sheet;
/** Mount a local history sheet. Replay uses the caller's normal exercise command path. */
export function openWorkoutHistory({onReplay=()=>{}}={}){
  styles();
  if(sheet?.open){sheet.focus();return sheet;}
  const page=document.createElement('dialog');
  sheet=page;page.className='workout-history';page.setAttribute('aria-labelledby','wh-title');
  page.innerHTML=`<header><div><small>本機紀錄・On this device</small><h2 id="wh-title">運動紀錄・Workout history</h2></div>
    <button type="button" data-wh-close aria-label="關閉・Close">×</button></header>
    <div class="wh-scroll"><section aria-label="最近七天・Last seven days">
    <h3>最近七天・Last 7 days</h3><div class="wh-stats"></div><div class="wh-chart" role="list" aria-label="每日分鐘・Daily minutes"></div>
    </section><section class="wh-last"><h3>最近一次・Last workout</h3><div class="wh-detail"></div></section>
    <section><h3>近七天紀錄・Last 7 days</h3><div class="wh-records"></div></section></div>
    <footer><span class="wh-status" role="status" aria-live="polite"></span>
    <button type="button" data-wh-clear>清除紀錄・Clear</button></footer>
    <div class="wh-confirm" hidden role="group" aria-label="確認清除・Confirm clear">
    <p>清除本機所有運動紀錄？・Clear all local workout history?</p>
    <button type="button" data-wh-cancel>取消・Cancel</button>
    <button type="button" data-wh-confirm>確認清除・Confirm</button></div>`;
  document.body.append(page);
  const q=s=>page.querySelector(s);
  const el=(tag,cls,text)=>{
    const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;
  };
  const detail=r=>{
    const box=el('div','wh-entry');
    box.append(el('strong','',programName(r)),el('p','wh-muted',stamp(r.end)+'・'+minutes(r.seconds)+' 分鐘・min'));
    if(r.moves?.length){
      box.append(el('p','wh-muted','已完成動作・Completed moves'));
      const list=el('ul','wh-moves');
      for(const id of r.moves)list.append(el('li','',moveName(id)));
      box.append(list);
    }else box.append(el('p','wh-muted','尚無完成動作・No completed moves'));
    return box;
  };
  function render(){
    const s=workoutSummary();
    const stats=q('.wh-stats');stats.replaceChildren();
    for(const [value,label] of [[minutes(s.seconds),'分鐘・Minutes'],[s.streak,'連續天數・Day streak']]){
      const stat=el('div','wh-stat');stat.append(el('strong','',value),el('span','',label));stats.append(stat);
    }
    const chart=q('.wh-chart');chart.replaceChildren();
    const max=Math.max(60,...s.days.map(d=>d.seconds));
    for(const d of s.days){
      const col=el('div','wh-col');col.setAttribute('role','listitem');
      const track=el('div','wh-track');const bar=el('div','wh-bar');
      bar.style.height=(d.seconds/max*100)+'%';track.append(bar);
      col.append(el('span','wh-value',minutes(d.seconds)),track,el('span','wh-date',dateText(d.date)));
      col.setAttribute('aria-label',d.date+'・'+minutes(d.seconds)+' 分鐘・minutes');chart.append(col);
    }
    const last=q('.wh-detail');last.replaceChildren();
    if(s.last){
      last.append(detail(s.last));
      const replay=el('button','wh-replay','再做一次・Repeat');replay.type='button';
      replay.onclick=()=>{page.close();onReplay(s.last.id);};last.append(replay);
    }else last.append(el('p','wh-muted','還沒有運動紀錄・No workouts yet'));
    const records=q('.wh-records');records.replaceChildren();
    if(!s.records.length)records.append(el('p','wh-muted','最近七天沒有紀錄・No records in the last 7 days'));
    for(const r of s.records){
      const fold=el('details','wh-record');
      fold.append(el('summary','',stamp(r.end)+'・'+programName(r)+'・'+minutes(r.seconds)+' min'),detail(r));
      records.append(fold);
    }
    // Older local records may exist even when the last seven days are empty.
    q('.wh-status').textContent=s.persistent?'只存本機・Local only':'儲存空間無法使用・Changes may not be saved';
  }
  q('[data-wh-close]').onclick=()=>page.close();
  q('[data-wh-clear]').onclick=()=>{q('.wh-confirm').hidden=false;q('[data-wh-cancel]').focus();};
  const cancel=()=>{q('.wh-confirm').hidden=true;q('[data-wh-clear]').focus();};
  q('[data-wh-cancel]').onclick=cancel;
  q('[data-wh-confirm]').onclick=()=>{
    const ok=clearWorkouts();q('.wh-confirm').hidden=true;render();
    q('.wh-status').textContent=ok?'已清除紀錄・History cleared':'無法清除儲存的紀錄・Could not clear stored history';
    q('[data-wh-close]').focus();
  };
  const refresh=()=>{if(page.open)render();};
  let currentDate=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const timer=setInterval(()=>{
    const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    if(day!==currentDate){currentDate=day;refresh();}
  },60000);
  const changed=e=>{if(!e.key||e.key.startsWith('home3d.workout.'))refresh();};
  window.addEventListener('storage',changed);
  document.addEventListener('visibilitychange',refresh);
  page.addEventListener('close',()=>{
    clearInterval(timer);window.removeEventListener('storage',changed);
    document.removeEventListener('visibilitychange',refresh);page.remove();sheet=null;
  },{once:true});
  render();page.showModal();return page;
}
