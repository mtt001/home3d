import {updateDining} from './life_dining.js';
import {edited,bookings} from './day_edits.js';
import {DAILY,isDaily,lasts,dailyShots,dailyStation,takeLeg} from './life_daily.js';
import {isHouse,allowed,refused,mealOf,HOUSE,DISHES,dishOf,taipeiHour} from './life_house.js';
import {onSofa,returnTime,remoteClock} from './life_remote.js';
// Home3D · Taipei household routine. Plan positions and distances are centimetres.
import {atCounter,finishCoffee,exitPace,exitSeconds} from './life_saucer.js';
import {createMorningBrew,STOW,JUICE_STOW,BREW_STOW,MEAL_SECONDS,SERVE_FROM,SERVE_SECONDS,SERVE_STOW} from './life_brew_schedule.js';
import {carryDinner} from './life_carry.js';
import {approach,transitions,setDownTime} from './life_transition.js';
import {additions,frames,extendedLife,FRIDGE_STAND} from './life_story.js';
import {findPath} from './fpv_path.js';
import {POUR_BACK} from './life_pour.js';
import {CORNER_ID,STAND} from './kitchen_coffee.js';
import {seatPose} from './fpv_seats.js';
import {wallFraction} from './fpv_orbit.js';
import {IDLE_START} from './owner_wander.js';
import {heldAtEdge} from './life_night.js';
import {nightRow,shift} from './new_year_clock.js';

export const day = [
  [5.5,'read','晨讀 Quiet reading'], [6,'coffee','沖咖啡 Making coffee'], [8,'read','讀早報 Morning news'],
  [10,'desk','打字 Desk work'], [14,'water','澆花 Watering plants'],
  [16,'stretch','伸展 Stretching'], [17,'cook','下廚 Cooking'],
  [19,'eat','晚餐 Dinner'], [20,'tv','看電視 Watching TV'], [22,'sleep','熄燈 Lights out']
];
export function scheduled(ms=Date.now()){
  const hour=taipeiHour(ms);
  return day.findLast(row=>hour>=row[0])??day.at(-1);
}
export const storyDay=[...additions,...day.filter(row=>!additions.some(a=>a[0]===row[0]))].sort((a,b)=>a[0]-b[0]);
export function storyAt(ms=Date.now(),{holiday=true}={}){
 if(!extendedLife)return scheduled(ms);
 const preview=new URLSearchParams(globalThis.location?.search).get('lifeScene');
 if(preview){const choice=storyDay.find(row=>row[1]===preview&&!row[3]?.alone);if(choice)return choice;}
 const at=ms+shift,date=new Date(at+8*3600000),hour=date.getUTCHours()+date.getUTCMinutes()/60;
 const today=edited(storyDay,at);   // 今天的安排
 // Before the first row it is still last night: today's edits do not reach back into it.
 const due=holiday&&bookings.due?.(storyDay,at);
 const row=due||today.findLast(row=>hour>=row[0])||storyDay.at(-1);
 return holiday&&!due?nightRow(at,row,0):row;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const ease=t=>t*t*(3-2*t);
// Seconds he takes to get up from a seat before he walks off (avatar_rig.js SIT_TIME).
const RISE=.92;
// Getting up: his feet stay on their spots this long; only then does he step away.
const UP_FEET=1;
const AWAY=50;   // cm/s, an unhurried step or two from the seat
const offset=(p,s,f,yaw=p.yaw)=>({x:p.x+s*Math.cos(yaw)+f*Math.sin(yaw),y:p.y+s*Math.sin(yaw)-f*Math.cos(yaw)});
const toward=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);

// Bind to the edited layout on each departure. The scan has neither a dining
// table nor a plant, so use a folding tray and a pot on the living-room table.
export function station(id,items,nav,start,options={}){
  const visible=items.filter(i=>!i.hidden&&i.visible!==false);
  const byId=name=>visible.find(i=>i.id===name);
  const plant=visible.find(i=>i.category==='plant');
  const table=visible.find(i=>i.category==='table'&&/餐桌/.test(i.name));
  if(isDaily(id)&&id!=='music')return dailyStation(id,items,nav,start,options);
  const sourceItem=({facewash:byId('浴廁-1'),handwash:byId('浴廁-1'),brush:byId('浴廁-1'),fridge:byId('廚房-14'),wash:byId('廚房-8'),balcony:byId('陽台-7'),feed:byId('狗食-1'),coffee:byId(options.fromBrew?CORNER_ID:'廚房-7'),brew:byId(CORNER_ID),tea:byId(CORNER_ID),juice:byId('廚房-8'),bowls:byId(CORNER_ID),cook:byId('廚房-6'),desk:byId('書桌-1'),
    water:plant||byId('客廳-4'),stretch:byId('客廳-4'),eat:table||byId('客廳掃描-5')})[id]
    || (['read','pad','tv','sleep','wake','music'].includes(id)&&byId('客廳-2'));
  if(!sourceItem)return null;
  const item=sourceItem;
  const local=(x,y)=>offset(item,x,-y,item.angle||0);
  let goals,seat,focus=item,extra;
  switch(id){
    case 'handwash':
    case 'facewash': goals=[local(0,-53),local(12,-48),local(-12,-48)];break;
    case 'brush': goals=[local(12,-48),local(0,-53)];break;
    case 'fridge':{
      // Face the doors at any fridge angle (front = -z, drawn with rotation -angle), standing
      // so the prop door's hinge (38 cm to the owner's right) meets the right door's outer edge.
      const a=item.angle||0,fx=-Math.sin(a),fy=-Math.cos(a),rx=fy,ry=-fx,side=item.w/2-38-FRIDGE_STAND.x;
      const at=k=>({x:item.x+fx*k+rx*side,y:item.y+fy*k+ry*side});
      goals=[at(item.d/2+43-FRIDGE_STAND.z)];focus=at(item.d/2);break;}
    // He stands at the worktop (廚房-7); the coffee things are beyond the sink.
    case 'juice': goals=[local(-48,-item.d/2-13),local(-48,-item.d/2-17),local(-48,-item.d/2-23)];focus=local(-48,4);break;
    case 'wash': goals=[local(0,-item.d/2-23)];break;
    case 'coffee':
      if(!options.fromBrew){goals=[local(0,-item.d/2-23)];break;}
    case 'tea':
    case 'brew': goals=[0,6,12].map(k=>local(-19,-item.d/2-STAND-14-k));focus=local(-8,-3);break;
    case 'bowls': goals=[0,6,12].map(k=>local(-15,-item.d/2-STAND-k));break;
    // With the dishes he stands back, towards 莎拉: room for the dogs.
    case 'feed': goals=[options?.fromKitchen?local(11,item.d/2+70):local(0,item.d/2+48)];break;
    case 'balcony': goals=[local(-70,-67-POUR_BACK)];focus=local(-70,-28);extra='plant';break;
    case 'cook': goals=[local(0,-item.d/2-23)];break;
    case 'desk':
      goals=[local(item.w/2+16,-item.d/2-15)];
      focus=local(item.w/2-12,-item.d/2+10);extra='stool';break;
    case 'water':
      goals=[local(0,item.d/2+25)];
      if(!plant){focus=local(0,item.d/2-12);extra='plant';}break;
    case 'stretch':goals=[local(-186,65)];break;
    case 'eat':
      if(table){goals=[local(0,item.d/2+27),local(0,-item.d/2-27)];extra='stool';}
      else if(transitions&&item.category==='chair'){
        // Enter from the side: the space directly ahead is bounded by the work desk.
        seat=seatPose(item);
        goals=[local(45,21),local(-45,21),local(46,14),local(-46,14)];
        extra='dinner';
      }else {goals=[local(56,0),local(0,-55)];seat=seatPose(item);extra='tray';}
      break;
    default:
      goals=[local(-item.w/2-63,13),local(-32,item.d/2+22)];
      seat=seatPose(item,0,0,goals[0]);
  }
  for(const goal of goals){
    if(!nav.free(goal.x,goal.y))continue;
    const path=distance(start,goal)<5?[]:findPath(nav,start,goal);
    const end=id==='juice'?local(-48,-item.d/2-15):(path.at(-1)||start);
    if(id==='juice'&&path.length)path[path.length-1]=end;
    if(distance(end,goal)>7)continue;
    const yaw=seat?.yaw??toward(end,focus);
    if(extra==='stool')seat={...end,yaw,seatOffset:5};
    if(id==='desk'&&item.category==='workdesk'){
      // Front surface of the 32-inch panel in the workdesk builder.
      const panel=local(item.w*.18,item.d*.2-1.7);
      seat.panel={x:panel.x-end.x,z:panel.y-end.y,y:item.h+38,angle:item.angle||0};
    }
    const sink=(id==='brew'||id==='tea')&&byId('廚房-8');
    const fridge=(id==='brew'||id==='bowls')&&byId('廚房-14');
    return {id,...(id==='facewash'?{lasts:24}:id==='handwash'?{lasts:20}:id==='juice'?{lasts:52,coffeeAnchor:byId(CORNER_ID)}:id==='tea'?{lasts:36}:id==='brew'?{lasts:44}:id==='bowls'?{lasts:MEAL_SECONDS}:{}),...(fridge?{fridgeAnchor:{x:fridge.x,y:fridge.y,angle:fridge.angle||0,w:fridge.w,d:fridge.d,h:fridge.h}}:{}),...(sink?{kettleAnchor:{x:sink.x,y:sink.y,angle:sink.angle||0,h:sink.h}}:{}),itemId:item.id,anchor:{x:item.x,y:item.y,angle:item.angle||0},path:approach(nav,start,path,yaw,!!seat),seat,extra,yaw,end,focus,height:item.h};
  }
  return null;
}

// Sitting down: he turns his back to the seat, steps back onto the spot where his feet rest
// when seated, then lowers. `STAND_F` is that spot ahead of the seat (cm).
export const STAND_F=6.5;
// Seconds⁻¹ the activity blends in and out. From the stove the hands come down slower.
// Give the sleeping body time to roll back.
export const fadeOut=pose=>pose?.id==='sleep'?1:pose?.id==='cook'||pose?.id==='juice'&&pose.t<52?1.1:pose?.id==='brew'&&pose.t<44?.5:pose?.fromBrew?1.2:1.6;
const ENTER={turn:.2,back:.7,settle:.1};
// An unfinished step-in is closed at this pace (cm/s), never in one frame.
const DRIFT=100;
const clamp01=t=>Math.max(0,Math.min(1,t));

// The 3D canvas and its zoom / auto-view buttons only move the camera. Opening or closing
// a panel, the map header or a sheet only changes what is on screen: none of these stops him.
const chrome='.six,.activities [data-act],.fpv-orbit,.home-dock nav [data-group],.home-dock nav [data-do=help],.guide-sheet,.after-set,.plan-card,.say-list,.day-plan,.context-sheet,.dock-tip,.fpv-mini-map .head,.restore-ui';
// So does anything outside the 3D stage: the page header, another tab of the page.
export const looking=target=>target?.id==='view3d'||!!target?.closest?.(chrome)||!!target?.isConnected&&!!target.closest&&!target.closest('#stage');
// Only walking, stance and view (C, V) keys take over; ⌘⇧4 or typing leaves him be.
const walks=e=>!e.metaKey&&!e.ctrlKey&&!e.altKey&&/^(?:[wasdcv]|arrow(?:up|down|left|right))$/i.test(e.key??'')&&!e.target?.closest?.('input,textarea,select');

// Launch and reload open on the household routine (owner 12/22). Links that ask for a
// particular place or layout keep their own view; ?start=overview opts out.
export function opensInLife(search='',hash=''){
  if(/^#layout=/.test(hash))return false;
  const query=new URLSearchParams(search);
  if(query.get('start')==='overview'||query.get('journey')==='1'||query.get('worldReturn')==='1')return false;
  return !['view','camera','fpv','tower','street'].some(key=>query.has(key));
}

const MEAL=40;   // s: eight mouthfuls
const PASTIME=new Set(['sleep','wake','read','pad','tv','desk','music']);
const requestsByHost=new WeakMap();
export const ownerRequestActive=host=>requestsByHost.get(host)?.()??false;
export function createLife({host,begin,stop,getMealDogs,clock=Date.now,select:selectRow=scheduled,wander=null,patience=()=>IDLE_START}){
  let replay=null;
  const select=ms=>selectRow(ms,{holiday:replay===null});
  const time=()=>replay??clock();
  const morning=createMorningBrew();
  let goal='';   // the label of what he set out to do
  let current=null,idle=0,free=0,elapsed=0,check=0,fade=0,last=null;
  let asked=null;   // asked for by name: holds a few minutes, then the schedule
  requestsByHost.set(host,()=>!!asked||!!wander?.row?.asked);
  let roused=false;
  let held=null;    // an everyday activity another one was put in front of: taken up again afterwards
  let fed=null;   // the meal he has had, so the clock does not sit him down to it again
  const did=new Set();   // chores done, by day
  // A dish asked for after a real meal must not make the day forget that meal.
  const had=menu=>{if(menu?.key===mealOf(time()).key)fed=menu.key;};
  // The day the row began: done before midnight is still done at 00:00.
  const choreKey=row=>Math.floor((time()+(8-row[0])*3600000)/86400000)+row[1]+(row.asked?'@'+row[0]:'');
  const trashKey=(ms=time())=>Math.floor((ms+8*3600000)/86400000)+'trash';
  const teaKey=(ms=time())=>Math.floor((ms+8*3600000)/86400000)+'tea';
  const facewashKey=(ms=time())=>Math.floor((ms+8*3600000)/86400000)+'facewash'+(taipeiHour(ms)<12?'am':'pm');
  const mealKey=row=>Math.floor((time()+(8-row[0])*3600000)/86400000)+'meal@'+row[0];
  const atMeal=()=>current?.id==='bowls'||current?.id==='feed'&&current.fromKitchen;
  const eaten=()=>current?.fromKitchen&&last?.fromKitchen&&!!last.dining?.eaten.every(v=>v>=.99);
  const owed={};
  // The counter work done: with the dishes in his hands he walks to the feeding place.
  function serve(){
    const next=begin('feed',{fromKitchen:true});
    if(!next)return false;
    // A step back and right first, so the dishes clear the fridge as he turns.
    const from=current.end,a=current.yaw;
    // In place: the walk holds this array.
    if(next.path?.length)next.path.splice(0,next.path.length,
      {x:from.x+10*Math.cos(a)-22*Math.sin(a),y:from.y+10*Math.sin(a)+22*Math.cos(a)},...next.path.filter(q=>distance(q,from)>45));
    const row=asked??pick();
    did.add(mealKey(row));bookings.finish?.(row.booking,time());
    Object.assign(next,{fromKitchen:true,from:SERVE_FROM,lasts:SERVE_SECONDS});
    asked=[row[0],'feed','餵狗狗 Feeding the dogs',{fromKitchen:true}];
    current=next;goal=asked[2];chip.textContent=goal;
    last={...next,choreography:true,carry:true,t:SERVE_FROM,weight:1};
    elapsed=check=0;fade=1;align=.28;entry=null;
    return true;
  }
  // Underneath a row of the owner's: the last one he did not put in (熄燈 counts,
  // also at the very same time: 22:00 is the hour the list offers in the evening).
  const seasonal=r=>globalThis.__season?.row(r,time(),current?.id)??r;
  const under=row=>seasonal(edited(storyDay,time()).findLast(r=>r[0]<row[0]&&!r.asked||r[1]==='sleep'&&r[0]<=row[0])??storyDay.at(-1));
  // Done once and over: one-off jobs, a job the owner timed, and anything with an end that he timed
  // into the night. A book or a screen has none and stays until the next row.
  // One-off jobs end early.
  const once=row=>/^(facewash|handwash|tea|juice)$/.test(row[1])||HOUSE[row[1]]?.once||row.asked&&(isHouse(row[1])||!PASTIME.has(row[1])&&under(row)[1]==='sleep');
  function pick(){
    if(asked)return asked;
    // A row the owner put in comes before the holiday timetable.
    const own=replay===null&&wander?.row;
    const now=select(time()),raw=now.booking||own?.booking?now:own||now;
    let row=selectRow===storyAt?morning.select(raw,time()):raw;
    if(replay!==null||selectRow!==storyAt)return row;
    if(row.booking)return bookings.as(row,choreograph);
    row=bookings.owing?.(owed,row,did,time())??row;
    // A command can finish before the scheduled wash. Only skip the
    // remaining brush time if that command interrupted brushing at dawn.
    if(row[3]?.dawn&&did.has(facewashKey())&&
       (row[1]==='facewash'||row[1]==='brush'&&did.has(facewashKey()+'brush')))
      return storyDay.find(r=>r[1]==='coffee'&&r[3]?.dawn);
    row=seasonal(row);
    // A chore already done today, or washing in the rain: he does not set out on it.
    const chore=once(row);
    if(chore){
      // A job he put in is done once; then the day goes on (at night, bed).
      const done=did.has(choreKey(row))||row[1]==='trash'&&did.has(trashKey())||row[1]==='tea'&&(did.has(teaKey())||did.has(teaKey()+row[0]))||row[1]==='facewash'&&did.has(facewashKey());
      if(done&&(row.asked||row[1]==='tea'))return under(row);
      if(done||(row.asked?refused(row[1]):!allowed(row[1],taipeiHour(time()))))return [row[0],'tv','看電視 Watching TV'];
    }
    if(choreograph&&(row[1]==='feed'||row[1]==='bowls')){
      if(did.has(mealKey(row)))return row.asked?under(row):[row[0],'tv','看電視 Watching TV'];
      return [row[0],'bowls',...row.slice(2)];
    }
    if(row[1]!=='eat')return row;
    const meal=mealOf(time());
    // A meal he timed into the night is eaten although he has had dinner.
    if(meal.key===fed&&!(row.asked&&under(row)[1]==='sleep'))return [row[0],'tv','看電視 Watching TV'];
    return row;
  }
  const choreograph=transitions&&selectRow===storyAt;
  let depart=0,align=0;
  // His body offset from the walking point: stepping back to a seat, or what is left of
  // that step after something else took over. `stay`: same seat, so he does not get up.
  let entry=null,entries=0,drift={dx:0,dy:0},stay=false,keep=false;
  // The seat step in reverse, over the same two footprints.
  let sat=null,rising=0,satOn=null,away=false;
  let up=null;   // the seat he is still getting up from, on his way to a workout or the dogs
  const standing=(seat,yaw)=>({x:seat.x+Math.sin(yaw)*STAND_F,y:seat.y-Math.cos(yaw)*STAND_F});
  function entering(){
    const k=clamp01((entry.total-align-ENTER.turn)/ENTER.back),stand=standing(entry.seat,entry.yaw),e=ease(k);
    return {dx:(stand.x-entry.end.x)*e,dy:(stand.y-entry.end.y)*e,
      feet:{x:stand.x,y:stand.y,yaw:entry.yaw,k,key:entry.key}};
  }
  function stance(){
    leftSeat();
    const now=entry&&entering();
    if(!now&&!drift.dx&&!drift.dy&&!sat)return null;
    return {dx:drift.dx+(now?.dx??0),dy:drift.dy+(now?.dy??0),feet:sat?.feet??now?.feet??null};
  }
  // Leaving a seat, he rises where he sat, whoever asks first in that frame.
  const leftSeat=()=>{
    const on=seatedOn();
    if(satOn&&!on&&sat&&!(current?.seat&&distance(satOn.seat,current.seat)<1)){rising=UP_FEET;away=true;drift={dx:sat.dx,dy:sat.dy};}
    satOn=on;
    return on;
  };
  // The seat he is on, or has not yet left.
  const seatedOn=()=>current?.seat&&elapsed>0?current:current&&keep&&(stay||depart>RISE&&fade>0)&&last?.seat?last:
    !current&&depart>RISE&&fade>0?up:null;
  // Once down, the body belongs to the seat; only a step still in progress is left to close.
  function leave(){
    if(entry&&(elapsed>0||stay)){const {feet}=entering();sat={feet,dx:feet.x-entry.end.x,dy:feet.y-entry.end.y};}
    if(entry&&!(elapsed>0)&&!stay){const now=entering();drift={dx:drift.dx+now.dx,dy:drift.dy+now.dy};}
    entry=null;stay=false;
  }
  const chip=document.createElement('div');chip.className='life-status';
  chip.style.cssText='position:absolute;bottom:24%;left:50%;transform:translateX(-50%);pointer-events:none;z-index:71;background:#211d19b8;color:#fff6e5;border-radius:24px;padding:7px 16px;font:500 15px system-ui;white-space:nowrap';
  chip.hidden=true;host.append(chip);
  // A command, a tap or another mode: he is no longer on his own.
  function cancel(stow){
    wander?.stop();
    held=null;
    if(stow===true&&!current&&up&&depart>0)return; // held key during return
    if(!asked&&!wander?.row&&selectRow===storyAt)
      morning.interrupt(current?.id,elapsed,select(time()),time());
    // Stopped: this tea is not planned again, one at another hour is.
    const row=select(time());
    if(current?.id==='tea'&&row[1]==='tea')did.add(teaKey(current.teaStart)+row[0]);
    if(current?.id===owed.row?.[1])owed.row=0;
    if(replay===null)bookings.finish?.(current?.booking,time());
    up=null;halt(stow===true);
  }
  // Nothing to put back until the hand clears the tray.
  function stowRemote(){
    if(!onSofa(last)||last.remoteReturn!=null||remoteClock(last)<=.62)return false;
    last.remoteReturn=0;
    depart+=returnTime;
    return true;
  }
  function halt(stow){
    idle=free=0;asked=null;
    if(!current)return;
    if(choreograph&&elapsed>0)depart=fade/fadeOut(last??current)+(current.seat ? RISE : 0);
    // Put the mug back before releasing this pose, also if stopped mid-sip.
    if(choreograph&&elapsed>0&&(current.id==='brew'&&last.t<44||current.id==='juice'&&last.t<52||current.id==='bowls'&&last.t<MEAL_SECONDS)&&last.stow==null){last.stow=0;depart+=current.id==='brew'?BREW_STOW:current.id==='juice'?JUICE_STOW:STOW;}
    if(choreograph&&elapsed>0&&last.id==='tea'&&last.t<36&&last.stow==null){last.stow=0;depart+=3.4;}
    if(choreograph&&elapsed>0&&/^(face|hand)wash$/.test(last.id)&&last.t<current.lasts&&last.stow==null){last.stow=0;depart+=3.4;}
    if(choreograph&&elapsed>0&&last.id==='trash'&&last.t<current.lasts&&last.stow==null){last.stow=0;depart+=6;}
    if(choreograph&&elapsed>0&&last.id==='wipe'&&last.t<current.lasts-.5&&last.stow==null){last.stow=0;depart+=2.2;}
    // Dishes in his hands: he sets them down in front of him before anything else.
    if(choreograph&&current.fromKitchen&&last?.stow==null&&(last.carry||last.t<10.8)){
      last.stow=0;
      if(last.carry)depart=fade/fadeOut(last);
      depart+=SERVE_STOW;
    }
    if(choreograph&&elapsed>0&&current.id==='coffee'&&last?.fromBrew&&!last.coffeeExit){
      last.coffeeExit=finishCoffee(last);
      depart+=exitSeconds(last);
    }
    // Remote in hand: he puts it back before he gets up.
    if(stow&&choreograph&&elapsed>0&&current.seat&&stowRemote())up=current;
    if(choreograph)leave();
    if(last?.carryTime!=null)delete last.carryTime;
    if(last?.washBowl)last.releasing=true;
    if(last?.coffeeExit&&!last.fromBrew)delete last.coffeeExit;
    current=null;chip.hidden=true;host.dataset.fpvLife='';stop();
  }
  function start(on){
    // Only someone still on a seat stays on it while the last thing is put down.
    keep=!!on;up=null;
    idle=free=0;
    if(!asked&&replay===null){wander?.begin();roused=false;}
    if(wander?.item?.kind)return;
    const row=pick(),[,id,label,options]=row;
    goal=label;
    current=begin(id,options);
    if(current)current.booking=row.booking;
    if(current&&id==='tea'){current.teaStart=time();import('./life_tea.js').catch(()=>{});}   // fetched en route
    if(current&&id==='facewash')current.washStart=time();
    if(current&&options)Object.assign(current,options);
    if(current?.id==='eat')current.menu??=mealOf(time());
    if(current?.dawn&&taipeiHour(time())>=6)delete current.dawn;   // asked for by day: the lamps stay up
    if(!current){if(!asked)wander?.refused();return;}
    const continuous=choreograph&&last?.id==='sleep'&&id==='wake'&&last.seat&&
      current.seat&&distance(last.seat,current.seat)<1&&fade>.99;
    if(continuous){depart=0;delete current.from;}
    // Already on this seat: put the last thing down and carry on without getting up.
    stay=!continuous&&choreograph&&!!on&&on.id!=='sleep'&&!!current.seat&&!current.path?.length&&
      distance(on.seat,current.seat)<1;
    if(stay)depart=Math.max(0,depart-RISE);
    // Only extend an automatic transition. Direct user input can still
    // interrupt a meal without waiting for the table choreography.
    if(depart>0&&atCounter(last)&&!last.coffeeExit){
      last.coffeeExit=finishCoffee(last);
      depart+=exitSeconds(last);
    }
    if(depart>0)stowRemote();
    if(choreograph&&depart>0&&last?.extra==='dinner'&&last.t>1.34&&last.setDown==null){
      if(carryDinner&&id==='wash'){
        current.washBowl=true;
        last.carryTime=0;
      }
      last.setDown=0;
      depart+=setDownTime;
    }
    align=choreograph&&!continuous&&!stay?(current.seat ? ENTER.turn+ENTER.back+ENTER.settle : .28):0;
    if(choreograph&&current.seat){
      const end=current.end??current.seat;
      entry={seat:current.seat,end,yaw:current.yaw??current.seat.yaw??0,total:ENTER.turn+ENTER.back+ENTER.settle,key:'in'+ ++entries};
      if(continuous||stay)align=0;
    }else entry=null;
    elapsed=check=0;host.dataset.fpvLife='1';
    chip.textContent=current.menu?current.menu.slot+'：'+current.menu.name:label;chip.hidden=false;
  }
  function input(e){
    if(replay!==null)return;
    // Looking around is not an interruption (owner 12/22): hovering, orbiting, panning and
    // zooming only restart the idle clock. A tap on the scene moves him and cancels in fpv.js.
    if(e?.type==='pointermove'||(e?.type==='keydown'?!walks(e):looking(e?.target))){idle=free=0;return;}
    if((e.type==='pointerdown'||e.type==='touchstart'||e.type==='keydown')&&e?.target?.closest?.('[data-action="life"]')){idle=free=0;return;}
    cancel();
  }
  for(const name of ['pointerdown','pointermove','wheel','keydown','touchstart'])
    window.addEventListener(name,input,{capture:true,passive:true});
  return {
    streamTargets(origin,targets){return streamTargets(this.pose,origin,targets);},
    replay(ms){
      const before=replay;
      replay=ms;
      if(ms===null){cancel();return;}
      if(before===null||select(before)[1]!==select(ms)[1]){const on=seatedOn();cancel();start(on);}
    },
    toggle(){if(current||wander?.item)cancel();else start();},cancel,
    /** The page was opened: he is found in the living room. */
    open(){if(current||wander?.item)return;wander?.open?.();start();},
    /** Told to get up: up until three quiet minutes, at any hour. */
    rouse(){cancel(true);roused=true;},
    ask(id){
      // A dish asked for by name is a meal with that on the plate.
      const named=DISHES[id],dish=named&&dishOf(id,time());
      if(dish)id='eat';
      // Watering is the balcony scene now: 'water' is its old name.
      if(id==='water')id='balcony';
      if(id==='sleep')roused=false;
      // A meal is one thing from the counter to the empty dishes: asked again, he carries on.
      if(choreograph&&(id==='feed'||id==='bowls')){
        if(atMeal()&&!eaten())return true;
        id='feed';
      }
      const rows=isDaily(id)?[[0,id,DAILY[id].label]]:id==='handwash'?   // no row of the day
        [[0,id,'洗手 Washing hands']]:storyDay.filter(row=>row[1]===id);
      if(!rows.length||refused(id))return false;   // asked for: at any hour
      // A wipe of the forehead is done: not taken up again.
      const paused=current&&isDaily(current.id)&&current.id!=='towel'&&current.id!==id&&elapsed<lasts(current.id)?
        [0,current.id,DAILY[current.id].label]:held&&held[1]!==id?held:null;
      const hour=taipeiHour(time()),last=rows.findLast(row=>row[0]<=hour)??rows[0];
      // An early-morning row asked for later: normal lamps, no 「晨間閱讀」 at night.
      const timed=last[3]?.dawn&&!last[3].alone&&(hour<5||hour>=7)?[last[0],id,id==='desk'?'用電腦 At the computer':last[2]]:last;
      const row=dish?[timed[0],id,named.label,{menu:dish}]:
        choreograph&&id==='feed'?[timed[0],'bowls','準備狗狗的飯 Making the dogs’ meal']:timed;
      // Asked for what he is already doing: he carries on.
      if(choreograph&&id!=='juice'&&current?.id===id&&(!dish||current.menu?.food===dish.food)&&!(id==='feed'&&eaten())){replay=null;asked=row;return true;}
      const on=seatedOn();
      const due=owed.row;replay=null;cancel();owed.row=due;
      asked=row;
      start(on);
      if(id==='wipe'&&current)wander?.done?.(id);
      if(!current)asked=null;
      held=current?paused:null;
      return !!current;
    },
    // At launch he is already in place: no walk from the door with the camera over his head.
    settle(){
      if(!current)return null;
      current.path?.splice(0);depart=align=0;fade=1;
      return {...current.end,yaw:current.yaw};
    },
    reset(){replay=null;cancel();owed.row=0;morning.reset();held=null;depart=align=fade=0;last=entry=null;drift={dx:0,dy:0};stay=false;sat=satOn=null;rising=0;},
    get stance(){return stance();},
    get holding(){return depart>0&&!!(current||up||last?.stow!=null||last?.fromBrew&&last.coffeeExit);},
    get sitting(){return seatedOn();},
    get rising(){leftSeat();return rising>0;},
    get leaving(){leftSeat();return rising>0||away;},   // up, or still stepping away from the seat
    get facing(){return current&&!current.path?.length&&!depart?current.yaw:null;},
    get active(){return !!current;},
    get bound(){return current?.seat?current.end??current.seat:null;},   // where he is going to sit
    get boundYaw(){return current?.yaw??current?.seat?.yaw??0;},
    get pose(){return fade>0||stay||last?.carryTime!=null?last:null;},
    get activity(){return current&&elapsed>0?current:null;},
    // On the way with the dishes: the dogs go ahead to the feeding place.
    // The meal, counter to empty dishes: 'doing', 'eaten', or null.
    get meal(){return atMeal()?eaten()?'eaten':current.fromKitchen?'serving':'making':null;},
    get serving(){return current?.fromKitchen&&last?.carry&&!(elapsed>0)?current:null;},
  get requested(){return !!asked||!!wander?.row?.asked;},
  get ate(){return fed!=null&&mealOf(time()).key===fed;},   // this meal is done
    get wiping(){return current?.id==='wipe'?current:null;},
    get scene(){return current?.id??null;},   // also while he is still walking there
    get tvIntent(){return current?.id==='tv'?current.seat:null;},
    get heading(){return current&&!(elapsed>0)?goal:null;},   // set out, not there yet
    tick(dt,available,walking){
      if(rising>0)rising=Math.max(0,rising-dt);
      depart=Math.max(0,depart-dt);
      if(!leftSeat()&&!rising)sat=null;
      const left=rising?0:Math.hypot(drift.dx,drift.dy);
      if(!rising&&!left)away=false;
      // A walk already takes him forward. Do not add the entire speed of
      // a separate standing step to the route and make his first stride a run.
      const speed=away?(walking?36:AWAY):DRIFT;
      if(left){const k=Math.max(0,1-speed*dt/left);drift={dx:drift.dx*k,dy:drift.dy*k};}
      if(!current){
        // Left alone he starts after a wait, shorter when seen standing there.
        // 'wait': the clock runs on, but he finishes his steps or a dog's invitation first.
        idle=available?idle+dt:0;
        // A dog with him, or steps still to go: only then does the short wait begin.
        free=available===true?free+dt:0;
        if(available&&available!=='wait'&&(wander?.row||idle>=IDLE_START||free>=(roused?IDLE_START:patience()))){roused=false;start();return;}
      }else if((check+=dt)>=(current.id==='wipe'?.1:1)||current.id==='bowls'&&elapsed>=MEAL_SECONDS){
        check=0;
        if(selectRow===storyAt&&(asked||current.booking))bookings.owe?.(owed,storyDay,current.id,time());
        // What the owner asked for runs at any hour; his own jobs keep theirs.
        const mine=asked?asked[1]===current.id:pick()[1]===current.id&&pick().asked;
        if(mine?refused(current.id):!allowed(current.id,taipeiHour(time()))){asked=null;wander?.done?.(current.id);halt();return;}
        // A meal ends when the bowl is empty; the dishes then go to the sink.
        const then=current.menu?'wash':null,long=then?MEAL:current.lasts??lasts(current.id);
        bookings.watch?.(storyDay,current,asked?null:pick(),elapsed,time());
        if(then&&elapsed>long){
          // He gets up and takes the dishes to the sink.
          const menu=current.menu,was=current.id,on=seatedOn();
          const due=wander?.row||select(time());
          if(due.asked&&due[1]===was)did.add(choreKey(due));   // a meal he timed is over too
          had(menu);wander?.done?.(was);
          halt();asked=[0,then,'洗碗 Washing up'];start(on);
          if(!current)asked=null;
          else if(menu.coffee&&taipeiHour(time())<18)held=[0,'coffee','喝咖啡 Coffee'];
          return;
        }
        if(!asked&&selectRow===storyAt)
          morning.complete(current.id,elapsed,select(time()),time());
        if(current.id==='tea'&&elapsed>long)did.add(teaKey(current.teaStart));
        if(current.id==='facewash'&&elapsed>long){
          if(current.dawn&&select(time())[1]==='brush')did.add(facewashKey()+'brush');
          const hour=taipeiHour(current.washStart);
          // A wash he was given for the afternoon ends its own row; the evening one stays.
          if(hour<12||hour>=20||!asked&&!current.booking&&!pick().asked)did.add(facewashKey(current.washStart));
        }
        if(current.id==='trash'&&elapsed>long){did.add(trashKey());wander?.done?.('trash');}
        const row=asked?null:pick();
        if(choreograph&&current.id==='bowls'&&elapsed>=MEAL_SECONDS&&serve())return;
        if(elapsed>long&&(row?.[1]===current.id&&(row.asked||current.id==='juice'||HOUSE[current.id]?.once)||asked&&HOUSE[current.id]?.once))
          did.add(choreKey(row??asked));
        if(!asked&&isHouse(current.id)&&elapsed>long)wander?.done?.(current.id);   // then the next
        if(asked&&elapsed>(current.lasts??lasts(asked[1]))){
          if(held){const on=seatedOn(),next=held;held=null;halt();asked=next;start(on);return;}
          if(roused){halt();return;}
          wander?.begin(asked[1]);asked=null;
        }
        if(!asked&&!current.booking&&wander?.item?.kind){   // he gets up to work out or play
          up=current.seat&&elapsed>0?current:null;halt(true);return;
        }
        // A meal under way is finished first; the dishes follow it anyway.
        if(!current.menu&&!(current.fromKitchen&&elapsed<=SERVE_SECONDS)&&(pick()[1]!==current.id||bookings.other?.(current,pick()))){const on=seatedOn();halt();if(choreograph)start(on);else idle=IDLE_START-1;}
      }
      if(last?.carryTime!=null)last.carryTime+=dt;
      const arrived=current&&!walking&&!current.path?.length&&!depart&&!rising;
      if(arrived&&align>0)align=Math.max(0,align-dt);
      if(arrived&&!align){
        if(!elapsed){last={...current,choreography:choreograph,replaying:extendedLife&&replay!==null};elapsed=current.from??0;}
        elapsed=current.id==='sleep'?heldAtEdge(elapsed,dt):elapsed+dt;last.t=elapsed;stay=false;   // the dogs go up first
        if(current.menu&&elapsed>MEAL)had(current.menu);   // eaten, whatever follows (今天的安排)
        takeLeg(current,last,elapsed);
        if(last.id==='feed'&&getMealDogs)updateDining(last,getMealDogs());
      }
      let blendDt=dt;
      if(depart>0&&last?.coffeeExit?.remaining>0){
        const exit=last.coffeeExit, pace=exitPace(last), used=Math.min(dt*pace,exit.remaining);
        exit.remaining-=used;
        last.t=exit.end-exit.direction*exit.remaining;
        blendDt-=used/pace;
      }
      const stowFor=last?.fromKitchen?SERVE_STOW:last?.id==='brew'?BREW_STOW:last?.id==='juice'?JUICE_STOW:last?.id==='trash'?6:last?.id==='wipe'?2.2:/^(tea|facewash|handwash)$/.test(last?.id)?3.4:STOW;
      if(depart>0&&last?.stow<stowFor){
        const used=Math.min(dt,stowFor-last.stow);
        last.stow+=used;
        blendDt-=used;
      }
      if((current||up)&&depart>0&&last?.remoteReturn!=null&&last.remoteReturn<returnTime){
        const used=Math.min(dt,returnTime-last.remoteReturn);
        last.remoteReturn+=used;
        blendDt-=used;
      }
      if(current&&depart>0&&last?.setDown!=null&&last.setDown<setDownTime){
        const used=Math.min(dt,setDownTime-last.setDown);
        last.setDown+=used;
        blendDt-=used;
      }
      // Only the scripted kitchen exit needs extra time to lower the utensils.
      const rate=current&&(elapsed>0||last?.carry&&current.fromKitchen)?1.6:choreograph?-fadeOut(last):-1.6;
      fade=Math.max(0,Math.min(1,fade+blendDt*rate));
      if(last)last.weight=ease(fade);
    }
  };
}

// One 44-second reel per scene. Only change the camera side on a cut.
// Trim against both the follow camera wall faces and round wall endpoints.
function clearance(walls,p,x,z){
  let k=wallFraction(walls,p,x,z);
  const d=x*x+z*z;
  if(d<.01)return 0;
  for(const w of walls){
    for(let i=0;i<2;i++){
      const a=(i?w.x1:w.x0)-p.x,b=(i?w.y1:w.y0)-p.y;
      const t=(x*a+z*b)/d;
      if(t<=0)continue;
      const r=(w.t||12)/2+6;
      const h=r*r-(a-t*x)**2-(b-t*z)**2;
      if(h>0)k=Math.min(k,Math.max(0,t-Math.sqrt(h/d)));
    }
  }
  return k;
}
const feedOptions=new URLSearchParams(globalThis.location?.search);
const pourView=feedOptions.get('lifePourView')!=='off';
const showStreams=pourView&&extendedLife&&feedOptions.get('lifeServe')!=='off'&&feedOptions.get('lifeStreamView')!=='off';
// Keep both lines of falling food clear through the handover. Fixed
// targets avoid flicker as individual pellets pass behind the rail.
export function streamTargets(pose,origin,targets){
  if(!showStreams||pose?.id!=='feed'||pose.fromKitchen||!(pose.weight>=.99)||!Number.isFinite(pose.yaw))return null;
  const t=pose.t%14;
  if(!(t>=3&&t<10.5))return null;
  const s=Math.sin(pose.yaw),c=Math.cos(pose.yaw);
  for(let i=0;i<2;i++){
    const x=i?14:-13;
    targets[i].set(origin.x+38*s+x*c,66,origin.z-38*c+x*s);
  }
  return targets;
}
const exchangeView=['lifeAfterMealView','lifeAfterMeal','lifeFeedWatch','lifeFeedGaze','lifeServe','lifeGateView']
  .every(key=>feedOptions.get(key)!=='off');
const exchangeRadius=66;
const bowlDistance=46;
const bowlView=feedOptions.get('lifeBowlView')!=='off';
const framing={...frames,
  coffee:[-1.15,119],read:[-.7,94],desk:[1.6,82],water:[1.2,99],
  pad:[-.7,94],stretch:[-.6,164],cook:[-1.62,107],eat:[1,92],tv:[.95,85],sleep:[-.8,80]
};
// At his meal the lens is across from him, a little to one side; the first with a clear line.
const AT_POLE=new Set(['hang','unpeg']);
// At the machine the lens stands to one side, where the floor is longest: from behind, his back hid the
// work. The drum is low under the board, so loading is seen from his side. Folding is seen close and
// from above on the window side: further back, the shelf over the machine stood across him.
// Frame the machine from the side.
const WASHER_TURNS={load:[1.5,-1.5,1.9,-1.9,1.1,-1.1]}, WASHER_REACH=130;
const FOLD_TURN=-1.3, FOLD_REACH=66;
const EAT_TURNS=[-.95,.95,-.6,.6,-.3,.3], EAT_REACH=130;
// The indoor camera is 73° tall; keep the top of his head within 33° of the aim.
const headAngle=33*Math.PI/180, headTop=seated=>seated?146:174;
export function direct(view,p,walls,pose,still=false){
  if(!pose||!pose.weight)return view;
  const {id,t,weight,yaw,seat}=pose;
  const time=still?0:(t*(pose.replaying?5:1))%44;
  const shot=time<12?0:time<23?1:time<32?2:3;
  const u=ease((time-[0,12,23,32][shot])/[12,11,9,12][shot]);
  const [side,h]=framing[id]??[0,110],wide=shot===0,detail=shot===2;
  const kitchen=id==='cook'||id==='coffee'||id==='juice'||id in frames;
  // Keep the pour and both dogs in frame. Cut down to the cups only
  // after the second pour, independently of the timelapse camera speed.
  const meal=extendedLife&&id==='feed';
  const beat=t%14;
  const bowls=meal&&!still&&beat>=11&&!pose.fromKitchen;
  // Stay just inside the wire gate, below the held jar. Use the feeding
  // clock for a single push-in, even when the replay reel changes shots.
  const overhead=bowls&&bowlView&&clearance(walls,p,bowlDistance*Math.sin(yaw),-bowlDistance*Math.cos(yaw))>.99;
  // After a completed serving, hold the glance until both dogs sit.
  // Return to the wide shot before the next pour.
  const exchange=meal&&!still&&!pose.fromKitchen&&exchangeView&&pose.dining?.pair!==false&&t>=14&&beat<2.3&&
    clearance(walls,p,exchangeRadius*Math.sin(yaw),-exchangeRadius*Math.cos(yaw))>=1;
  // Keep one sightline down the aisle for both pours. A reel cut or
  // moving sideways here would put the sliding screen across the lens.
  const pourAngle=yaw+.38, pourRadius=178;
  const pouring=meal&&!pose.fromKitchen&&!bowls&&!exchange&&pourView&&
    clearance(walls,p,pourRadius*Math.sin(pourAngle),-pourRadius*Math.cos(pourAngle))>=1;
  let angle,radius,y,focus,forward;
  if(exchange){
    angle=yaw;
    radius=exchangeRadius;
    y=46;
    focus=24+7*ease(beat/2.3);
    forward=23;
  }else if(overhead){
    angle=yaw;
    radius=bowlDistance;
    y=69-4*ease((beat-11)/3);
    focus=25;
    forward=28;
  }else if(pouring){
    angle=pourAngle;
    radius=pourRadius;
    y=145;   // about chest height: from 212 the lens saw the top of his bowed head, not his face
    focus=80;
    forward=20;
  }else if(id==='balcony'&&wide&&extendedLife){
    // Look diagonally through the kitchen doorway, clear of the south jamb.
    angle=yaw-.87;radius=111;y=176;focus=92;forward=-11;
  }else if(dailyShots[id]){
    let [turn,far,high,aim,ahead]=dailyShots[id];
    // At the pole the lens runs along the balcony, just ahead of him.
    const at=pose.stops?.[pose.leg??0]?.kind;
    // Look down the entry aisle over the bag, clear of the shoe cabinet.
    if(id==='trash'){
      const k=ease(clamp01((p.x-745)/150));
      turn+=1.31*k;far+=40*k;aim-=22*k;
    }
    if(AT_POLE.has(at))turn=1.3;
    if(at in WASHER_TURNS){
      let best=-1;
      for(const t of WASHER_TURNS[at]){
        const open=clearance(walls,p,WASHER_REACH*Math.sin(yaw+t),-WASHER_REACH*Math.cos(yaw+t));
        if(open>best){best=open;turn=t;}
        if(open>=1)break;
      }
      far=WASHER_REACH;high=188;aim=100;ahead=22;
    }
    if(at==='fold'){
      // The other side only when the window side leaves the lens no room at all.
      const open=t=>clearance(walls,p,FOLD_REACH*Math.sin(yaw+t),-FOLD_REACH*Math.cos(yaw+t));
      turn=open(FOLD_TURN)<.5&&open(-FOLD_TURN)>open(FOLD_TURN)?-FOLD_TURN:FOLD_TURN;
      far=FOLD_REACH;high=190;aim=110;ahead=18;
    }
    angle=id==='wipe'||id==='trash'?yaw+turn:yaw+turn+(at==='fold'?.05:.1)*Math.sin(time/44*Math.PI*2);
    radius=far;
    y=high;
    focus=aim;
    forward=ahead;
  }else if(id==='eat'){
    let turn=EAT_TURNS[0];
    for(const t of EAT_TURNS)
      if(clearance(walls,p,EAT_REACH*Math.sin(yaw+t),-EAT_REACH*Math.cos(yaw+t))>=1){turn=t;break;}
    angle=yaw+turn;
    radius=EAT_REACH;
    y=140;
    focus=50;
    forward=20;
  }else if(id==='sleep'){
    // High from the room, past the foot of the bed: him, both dogs and nothing in between. The
    // folding chair by the pillow (客廳-3) stood across every view from that end. No reel cuts.
    angle=yaw+.69+.08*Math.sin(time/44*Math.PI*2);
    radius=142;
    y=200;
    focus=45;
    forward=-39;
  }else if(id==='wake'&&extendedLife){
    // The dogs greet him on the floor beside his knees. One raised view from a step back holds his
    // face, both hands and both dogs; the closer reel shots cut the dogs off at the bottom.
    angle=yaw+side+.08*Math.sin(time/44*Math.PI*2);
    radius=165;
    y=178;
    focus=62;
    forward=12;
  }else if(id==='wash'&&extendedLife){
    // Along the front edge of the counter, below the upper cupboards.
    // A fixed angle keeps the hood out of the lens at reel boundaries.
    angle=yaw-1.35;
    radius=111;
    y=157;
    focus=118;
    forward=21;
  }else if(id==='fridge'&&extendedLife){
    // From his left, inside the kitchen: face, hands, milk and the lit shelves all show. On the right
    // the lens sat behind the sliding door and its top rail crossed his head (he stands further back).
    // Keep his face and hands in view.
    angle=yaw-1.34+.16*u;
    radius=wide?104:detail?90:98;
    y=detail?176:182;
    focus=112;
    forward=24;
  }else if(id==='cook'&&wide){
    // Opening: three-quarter front from across the counter, so face, hands and pan show. The side view
    // from the aisle was pushed by the walls to a high look at the back of his head.
    // Open on the cook and pan.
    angle=yaw-1.08+.1*(u-.5);
    radius=150-8*u;
    y=168;
    focus=112;
    forward=15;
  }else{
    const tight=extendedLife&&({feed:106,balcony:107})[id];
    angle=yaw+(meal?(bowls?3.1:2.59):side)*(shot===3&&!kitchen?-1:1)+(u-.5)*(kitchen ? .1 : .2);
    radius=meal?(bowls?105:192):tight?(detail?tight*.81:tight)*(1-.035*u):(wide?(kitchen?152:225):detail?62:113)*(1-.09*u);
    y=meal?(bowls?90:150):tight?(detail?h+42:155):wide?seat?158:192:detail?h+32:seat?128:155;
    focus=meal?(bowls?36:77):tight?(detail?h:115):wide?seat?79:98:detail?h:seat?99:131;
    forward=meal?24:tight?24:detail?21:wide?6:10;
    // Leave room for a companion at the counter on the opening wide shot.
    if(id==='juice'){angle=yaw-.95;radius=145;y=165;focus=112;forward=18;}
    if(wide&&(id==='brew'||id==='bowls')){focus=87;forward=0;}
    // A close-up at 62 cm cut his head off; step back far enough to hold face and hands.
    if(detail&&!meal)radius=Math.max(radius,105);
    // His arms reach wide and well over his head: keep both hands in frame.
    if(id==='stretch'){
      if(wide)focus+=10;
      else{radius=Math.max(radius,190);focus=116;forward=6;y=168;}
    }
  }
  const start=Math.atan2(view.dx,-view.dz);
  const a=start+weight*Math.atan2(Math.sin(angle-start),Math.cos(angle-start));
  const r=Math.hypot(view.dx,view.dz)*(1-weight)+radius*weight;
  const x=r*Math.sin(a),z=-r*Math.cos(a),k=clearance(walls,p,x,z);
  const ahead=weight*forward;
  const eye=view.y+(y-view.y)*weight, targetX=Math.sin(yaw)*ahead, targetZ=-Math.cos(yaw)*ahead;
  let targetY=view.targetY+(focus-view.targetY)*weight;
  // Tilt up only as far as his head needs, after walls have shortened the boom.
  // The dogs' bowl close-ups and the lights-out shot keep their own aim.
  if(id!=='sleep'&&!overhead&&!exchange){
    const up=Math.atan2(headTop(seat)-eye,Math.hypot(x*k,z*k));
    const need=eye+Math.hypot(x*k-targetX,z*k-targetZ)*Math.tan(up-headAngle);
    targetY+=weight*Math.max(0,need-targetY);
  }
  if(id==='wipe'&&pose.stops?.[0]) {
    const first=pose.stops[0].end;
    const dx=first.x-p.x,dz=first.y-p.y;
    return {dx:x*k+dx,dz:z*k+dz,y:eye,targetX:targetX+dx/2,targetZ:targetZ+dz/2,targetY};
  }
  return {dx:x*k,dz:z*k,y:eye,targetX,targetZ,targetY};
}
