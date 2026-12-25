import {saveWorkout} from './workout_log.js';
import {FITNESS,WARMUP,STRETCH,MOBILITY,BADUANJIN,DYNAMIC,TAICHI,YOGA,AREAS,moveLength} from './avatar_exercise.js';

const names={
  'fitness-set':'健身・Fitness','warmup-set':'暖身・Warm-up','stretch-set':'拉筋・Stretch',
  'mobility-set':'肩髖拉筋・Mobility','baduanjin-set':'八段錦・Baduanjin',
  'dynamic-set':'動態暖身・Dynamic warm-up','taichi-set':'太極・Tai chi','yoga-set':'瑜伽・Yoga',
  'jog-set':'原地超慢跑・Slow jog',
  'course-1':'定時跟練 1 分・Timed jog 1 min','course-3':'定時跟練 3 分・Timed jog 3 min',
  'course-5':'定時跟練 5 分・Timed jog 5 min',
  'upper-set':'上半身・Upper body','core-set':'核心・Core','legs-set':'腿部・Lower body',
  'neck-set':'肩頸・Neck & shoulders','stretch-area-set':'伸展・Stretch'
};
const moves=[...FITNESS,...WARMUP,...STRETCH,...MOBILITY,...BADUANJIN,...DYNAMIC,...TAICHI,...YOGA,...Object.values(AREAS).flatMap(a=>a.moves)];
export const MIN_SECONDS=10;
const dayMs=86400000, offset=8*3600000;
const dayKey=ms=>new Date(ms+offset).toISOString().slice(0,10);

/** Capture snapshots before update: the exercise engine mutates its state in place. */
export function workoutSnapshot(state,routine){
  const move=routine.find(m=>m.id===state.move);
  return {move:state.move,seconds:state.seconds,loops:state.loops,phase:state.course?.phase,
    preparing:state.preparing,ending:state.ending,paused:state.playback?.paused,
    rate:state.playback?.rate||1,active:state.active,length:state.move==='jog'&&state.course?state.course.duration:move?moveLength(move):Infinity};
}

export function createWorkoutTracker(save=saveWorkout){
  let session=null;
  function finish(){
    if(!session)return;
    const s=session;session=null;
    // Opened and closed again: no workout, so no row and no day in the streak.
    if(s.seconds>=MIN_SECONDS||s.moves.length)save({id:s.id,label:s.label,start:s.start,end:s.end,seconds:s.seconds,moves:s.moves,days:s.days});
  }
  function select(id){
    // Changing programmes starts a new record. Moving within one keeps the programme identity.
    const move=moves.find(m=>m.id===id);
    const replay=names[id]?id:move?(FITNESS.some(m=>m.id===id)?id:null):null;
    if(!replay)return;
    if(session?.id===replay)return;
    finish();
    session={id:replay,label:names[replay]||move.name+'・'+move.en,seconds:0,moves:[],days:{},start:0,end:0};
  }
  function add(seconds,end){
    if(!session||!(seconds>0)||!Number.isFinite(seconds)||!Number.isFinite(end))return;
    const s=session;
    const cursor=end-seconds*1000;
    if(!s.seconds)s.start=cursor;
    s.end=end;s.seconds+=seconds;
    const boundary=(Math.floor((cursor+offset)/dayMs)+1)*dayMs-offset;
    const first=Math.min(seconds,Math.max(0,(boundary-cursor)/1000));
    const key=dayKey(cursor);
    s.days[key]=(s.days[key]||0)+first;
    if(first<seconds){
      const next=dayKey(boundary);
      s.days[next]=(s.days[next]||0)+(seconds-first);
    }
  }
  function tick(before,after,dt,end){
    if(!session||!Number.isFinite(dt)||dt<=0||before.paused||before.ending)return;
    const changed=before.move!==after.move||before.loops!==after.loops||before.phase!==after.phase;
    const limit=Math.min(dt,before.move==='jog'?.5:.1);
    const eligible=before.active&&!before.preparing&&!!before.move&&before.move!=='rest';
    const remaining=Math.max(0,before.length-before.seconds);
    // A timed jog publishes its last landing before the next block. Its final
    // frame can have zero remaining time, but the move still completed.
    const boundary=changed||after.ending;
    const used=!eligible?0:Math.min(limit,Math.max(0,boundary?remaining:after.seconds-before.seconds)/before.rate);
    const next=(!eligible||changed)&&after.active&&!after.ending&&!after.preparing&&
      after.move&&after.move!=='rest'?Math.min(limit-used,Math.max(0,after.seconds/after.rate)):0;
    add(used,boundary?end-(limit-used)*1000:end);
    if(eligible&&boundary&&remaining<=limit*before.rate+1e-7)session.moves.push(before.move);
    add(next,end);
  }
  return {select,tick,finish};
}
