// A request with a time (nl_timed.js) waits in today's list until it has been done, however late:
// bookings that fall due together, or while he is busy, follow one another in time order. What is
// started, done or stopped is written on the entry, so a reload does not bring it back.
// owner_life.js asks through `bookings`.
import {bookings,edited,episodes,read,change} from './day_edits.js';
import {refused} from './life_house.js';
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
const row=e=>e&&Object.assign([...e.row],{asked:true,booking:e.key});

Object.assign(bookings,{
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
