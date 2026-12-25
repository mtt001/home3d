// 跨年守夜 (owner 12/25): what New Year's Eve in Taipei changes. Small and always loaded: the timetable's
// few different rows and the gate that fetches new_year_show.js only on that night or when asked.
// `?nye=23:59:50` (or 21:50, 00:02, 00:30 …) previews that moment of the night on any day.
import {demand} from './later.js';
import {setClock,quietHours} from './jrt_voice.js';
import {unlockFireworks,closeFireworks,hasFireworksContext} from './new_year_audio.js';

/** The next such moment of the night 31 Dec → 1 Jan, as an offset from `now`; 0 without a preview. */
export function previewShift(search=globalThis.location?.search??'',now=Date.now()){
  const m=/[?&]nye=(\d{1,2})(?::|%3A)(\d\d)(?:(?::|%3A)(\d\d))?(?:&|$)/i.exec(search);
  if(!m)return 0;
  const hour=+m[1],minute=+m[2],second=+(m[3]??0);
  if(hour>23||minute>59||second>59)return 0;
  const today=new Date(now+8*3600000),year=today.getUTCFullYear()-
    (today.getUTCMonth()===0&&today.getUTCDate()===1?1:0);
  const at=Date.UTC(year,11,hour<12?32:31,hour,minute,second)-8*3600000;
  return at-now;
}
export const shift=previewShift();
// The preview's household hears the same quiet hours as its timetable.
if(shift)setClock(()=>new Date(Date.now()+shift));

export const LIVE={countdown:10,length:300};
/** null | 'vigil' | 'gather' | 'count' | 'fireworks' | 'sleepin'. `ms` is epoch time, so any time zone works. */
export function phaseOf(ms){
  const d=new Date(ms+8*3600000),month=d.getUTCMonth(),day=d.getUTCDate();
  const s=d.getUTCHours()*3600+d.getUTCMinutes()*60+d.getUTCSeconds()+d.getUTCMilliseconds()/1000;
  if(month===11&&day===31){
    if(s>=86400-LIVE.countdown)return 'count';
    if(s>=23*3600+50*60)return 'gather';
    return s>=21.75*3600?'vigil':null;
  }
  if(month===0&&day===1){
    if(s<LIVE.length)return 'fireworks';
    return s<7*3600?'sleepin':null;
  }
  return null;
}
/** Seconds from that night's midnight (negative before it). Only meaningful near midnight. */
export function sinceMidnight(ms){
  const s=((ms+8*3600000)%86400000)/1000;
  return s>43200?s-86400:s;
}
/** 21:00 on 31 December to 06:00 on 1 January: the one night the fireworks may be heard. */
export function newYearNight(ms){
  const d=new Date(ms+8*3600000),h=d.getUTCHours();
  return d.getUTCMonth()===11&&d.getUTCDate()===31&&h>=21||d.getUTCMonth()===0&&d.getUTCDate()===1&&h<6;
}

const DRINK=[21.75,'coffee','煮熱飲守夜 A warm drink'],WATCH=[22.05,'tv','守夜看電視 Watching TV'],
  SLEEP=[0,'sleep','熄燈 Lights out'];
/** The timetable's row on that night. A row the owner put in himself (`asked`) stands. */
export function nightRow(ms,row,offset=shift){
  const at=ms+offset,phase=phaseOf(at);
  if(!phase||row?.asked)return row;
  if(phase==='sleepin')return SLEEP;
  if(phase==='fireworks')return WATCH;
  return ((at+8*3600000)%86400000)/3600000<WATCH[0]?DRINK:WATCH;
}

/**
 * Stands in the frame loop. On every other day it looks at the clock once a second and does nothing else.
 * `load` imports new_year_show.js, `make(module)` builds the show.
 */
export function createNewYearGate({load,make,clock=()=>Date.now()+shift}){
  // UTC + 2 hours reaches midnight at 06:00 Taipei (UTC + 8).
  let show=null,age=1,first=false,stoppedDay=null;
  // iPadOS requires a gesture before the lazy show starts. No nodes are kept running.
  const gesture=()=>{const p=phaseOf(clock());const d=new Date(clock()+8*3600000);if(d.getUTCMonth()===11&&d.getUTCDate()===31||p==='fireworks')unlockFireworks();};
  for(const type of ['pointerup','keydown'])globalThis.document?.addEventListener?.(type,gesture,true);
  globalThis.window?.addEventListener?.('pagehide',closeFireworks);
  const need=demand(async()=>{const m=await load();if(!m)return null;show=make(m);first=!!show;return show;});
  return {
    render(){show?.render?.();},
    tick(dt){
      if(stoppedDay===Math.floor((clock()+2*3600000)/86400000)){
        if(show?.needsTick)show.tick(dt,clock(),true);
        return;
      }
      if(show&&(first||show.needsTick)){first=false;show.tick(dt,clock());return;}
      if((age+=dt)<1)return;
      age=0;
      const phase=phaseOf(clock());
      if(phase==='sleepin'&&hasFireworksContext(globalThis.window))closeFireworks();
      if(phase==='gather'||phase==='count'||phase==='fireworks'){
        if(show)show.tick(dt,clock());else need();
      }
    },
    /** 「放煙火」: at any hour. */
    play:ticket=>{if(!quietHours(new Date(clock()))||newYearNight(clock())&&sinceMidnight(clock())>=0&&sinceMidnight(clock())<LIVE.length)unlockFireworks();return need().then(s=>{
      if(ticket&&['cancel','fail','done'].includes(ticket.state))return;
      if(!s)ticket?.fail?.('煙火載入失敗，請再試一次');else s.play(ticket);
    });},
    stop(){if(show?.mode==='live')stoppedDay=Math.floor((clock()+2*3600000)/86400000);
      show?.stop();},
    get show(){return show;},
    get awake(){return !!show?.awake;},
  };
}
