// A request with a time (nl_timed.js) waits in today's list until it has been done, however late:
// bookings that fall due together, or while he is busy, follow one another in time order. What is
// started, done or stopped is written on the entry, so a reload does not bring it back.
// owner_life.js asks through `bookings`.
import {bookings,edited,episodes,read,change} from './day_edits.js';
import {refused,allowed,taipeiHour} from './life_house.js';
import {lasts} from './life_daily.js';

// These have no end of their own: done when the day has moved on, or another booking waits.
const PASTIME=new Set(['read','pad','tv','sleep']);
const hourOf=ms=>Math.floor((ms+8*3600000)%86400000/60000)/60;
let seen,list=[];
function waiting(base,ms){
  const day=edited(base,ms);   // the same array until something changes
  if(day!==seen){seen=day;list=episodes(base,ms).filter(e=>e.once&&!e.skip&&!e.done);}
  return list;
}
/** Those whose time has come. Once he is in bed for the night, an earlier one is left. */
function ready(base,ms){
  const hour=hourOf(ms),day=edited(base,ms);
  return waiting(base,ms).filter(e=>e.row[0]<=hour&&!refused(e.row[1])&&
    !day.some(r=>r[1]==='sleep'&&r[0]>=18&&r[0]>e.row[0]&&r[0]<=hour));
}
function mark(key,patch,ms){
  if(key&&read(ms).added.some(a=>a.key===key))change(key,patch,ms);
}
const dayOf=ms=>Math.floor((ms+8*3600000)/86400000);
const OWED=/^(tea|trash)$/,TV=['tv','看電視 Watching TV'];
// What comes in place of a routine row whose job a booking has done. At dawn the next one starts early:
// no minutes of TV between. Never the pour-over: it would be made twice.
function after(live,i,did){
  const e=live[i],n=live[i+1];
  if(!(e.row[0]<7)||!n||n.row[1]==='brew')return TV;
  if(did(n))return after(live,i+1,did);
  return e.row[1]==='brew'?[n.row[1],n.row[2],{...n.row[3],fromBrew:true}]:n.row.slice(1);
}
const row=e=>e&&Object.assign([...e.row],{asked:true,booking:e.key});

Object.assign(bookings,{
  after,
  /** Rows of the day to leave out: done, or at dawn a job that a booking is waiting to do. */
  gone:(all,did)=>e=>did(e)||!e.set&&e.row[0]<7&&all.some(o=>o.once&&!o.done&&o.row[0]<7&&o.row[1]===e.row[1]),
  /** Planned tea or rubbish whose time passes during a request is noted (`owed`)… */
  owe(owed,base,doing,ms){
    const hour=taipeiHour(ms),r=edited(base,ms).findLast(x=>hour>=x[0]);
    if(r&&!r.asked&&OWED.test(r[1])&&r[1]!==doing)Object.assign(owed,{row:r,day:dayOf(ms),base});
  },
  /** …and follows afterwards, once. `did`: the day's chores done. */
  owing(owed,wanted,did,ms){
    const r=owed.row,day=dayOf(ms);
    if(!r)return;
    // Removed, skipped or moved in 今天的安排, or he is in bed: the list is followed.
    const listed=edited(owed.base,ms).some(x=>x[0]===r[0]&&x[1]===r[1]);
    if(owed.day!==day||!listed||wanted[1]==='sleep'||!allowed(r[1],taipeiHour(ms))||did.has(day+r[1])||did.has(day+r[1]+r[0]))owed.row=0;
    else if(!OWED.test(wanted[1]))return r;
  },
  due:(base,ms)=>row(ready(base,ms)[0]),
  /** The dogs' meal starts with the bowls at the counter. */
  as:(r,choreograph)=>choreograph&&r[1]==='feed'?Object.assign([r[0],'bowls',...r.slice(2)],{asked:true,booking:r.booking}):r,
  /** Called as he goes: `due` is the row the day wants now, null while something asked by name runs. */
  watch(base,current,due,elapsed,ms){
    if(due?.booking&&due[1]===current.id)current.booking??=due.booking;
    const key=current.booking;
    if(!key||!(elapsed>0))return;
    const entry=waiting(base,ms).find(e=>e.key===key);
    if(!entry)return;
    if(!entry.started)mark(key,{started:true},ms);
    if(elapsed<=(current.menu?40:current.lasts??lasts(current.id)))return;
    const hour=hourOf(ms);
    if(PASTIME.has(entry.row[1])&&ready(base,ms).length<2&&!edited(base,ms).some(r=>r[0]>entry.row[0]&&r[0]<=hour))return;
    mark(key,{done:true},ms);
  },
  /** He is on another booking's job than the one now wanted. */
  other:(current,due)=>!!due.booking&&!!current.booking&&due.booking!==current.booking,
  /** Done, or stopped: it is not started again by itself. */
  finish:(key,ms)=>mark(key,{done:true},ms)
});
