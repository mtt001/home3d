// The one tap on 全家 (owner 12/23): an awake dog who is in another room, or too far to share a picture,
// walks over and sits near him. Only on the tap or the spoken word, never from the automatic view.
// No bark is made. Feeding, a game, a walk and a workout are left alone; at any hour (the tap asks for it).
import {quietHours} from './jrt_voice.js';
import {cameraChoice} from './camera_choice.js';
import {coming,feeding,cannot} from './camera_hint.js';

export const REACH=300;   // cm: nearer than this and in his room, she is already with him
const IDS=['狗-1','狗-2'];
const booked=new WeakMap();   // per brain: where each called dog is going or sits: the other one is not sent there

/** Why nobody is called just now; '' when a dog may come. */
export function refusal({fpv,play,now=Date.now(),walking=false}){
  const scene=fpv.ownerActivity?.id;
  if(scene==='feed'||scene==='bowls')return 'meal';
  if(walking)return 'walk';
  if(fpv.workoutState)return 'workout';
  if(play?.game?.phase)return 'game';
  return '';
}

/** A wait on the dogs' own clock: it runs with the frames that move them (0.1 s a frame at most, as their
 * step), so a slow or hidden page does not give the call up before she has had time to walk. */
export function frameLater(f,ms,frame=globalThis.requestAnimationFrame){
  if(!frame)return setTimeout(f,ms);
  let left=ms, last;
  const tick=t=>{left-=last===undefined?0:Math.min(100,Math.max(0,t-last));last=t;if(left>0)frame(tick);else f();};
  frame(tick);
}

/** Send whoever is away to a spot beside him. Returns the ids on their way. */
export function gather(args){
  const {brain,fpv,play,now,walking,visible=()=>true,later=frameLater,only=IDS,wanted=()=>true,tries=0}=args;
  const b=brain?.(), owner=fpv?.active&&fpv.displayPoint;
  if(!b?.playMove||!owner||b.guiding||refusal({fpv,play,now,walking})){
    for(const id of only)feeding.delete(id);   // nobody is coming after all: the hint must not say so
    return [];
  }
  const room=fpv.roomOf(owner), sent=[];
  if(!booked.has(b))booked.set(b,new Map());
  // Once more in a moment: she was at her bowl, no spot was free, or he has moved on to another room.
  const again=(id,wait)=>later(()=>{
    if(wanted())gather({...args,only:[id],tries:tries+1,now:now===undefined?now:now+wait});else feeding.delete(id);
  },wait);
  const goals=booked.get(b);
  for(const id of only){
    const dog=b.poses.find(p=>p.id===id);
    if(!dog||!visible(id)||coming.has(id)||b.isHeld?.(id))continue;
    // A snack of her own is left to finish, a quarter of a minute at most. His meals are refused above.
    feeding.delete(id);cannot.delete(id);
    if((dog.state==='eat'||dog.mealBite)&&tries<15){
      feeding.add(id);again(id,1000);
      continue;
    }
    // A daytime nap is left alone, and the hint says so; in the night the tap wakes her. Beside him in bed
    // she is with him already.
    if(dog.state==='rest'&&!quietHours(now===undefined?undefined:new Date(now))){cannot.set(id,'睡著了');continue;}
    if(dog.sofa&&fpv.ownerActivity?.id==='sleep')continue;
    if(fpv.roomOf(dog)===room&&Math.hypot(dog.x-owner.x,dog.y-owner.y)<REACH)continue;
    let goal=null;
    const other=b.poses.filter(p=>p.id!==id).concat([...goals].filter(([who])=>who!==id).map(([,q])=>q));
    for(let i=0;i<16&&!goal;i++){
      const a=(i>>1)*Math.PI/4+id.length*.7, far=i&1?110:75;
      const p=b.playPoint({x:owner.x+Math.cos(a)*far,y:owner.y+Math.sin(a)*far});
      if(p&&fpv.roomOf(p)===room&&Math.hypot(p.x-owner.x,p.y-owner.y)>45&&
        !other.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<50))goal=p;
    }
    const token={come:true};
    if(!goal||!b.playMove(id,goal,95,token)){   // the next look may find a free spot
      if(tries<30)again(id,2000);
      if(!goal&&tries)cannot.set(id,'沒位子過來');
      continue;
    }
    goals.set(id,goal);sent.push(id);coming.add(id);
    let sat=null, waited=0;
    // She sits when she gets there and stays while 全家 is on and he is in that room, three minutes at most.
    (function check(){
      if(!b.ownsMove(sat||token)){
        coming.delete(id);goals.delete(id);
        // A newer command has her. Dropped with no command at all: the call still holds.
        if(!sat&&!b.isPlaying?.(id)&&wanted()&&tries<30)again(id,1000);
        return;
      }
      const here=fpv.displayPoint, stay=wanted()&&here&&fpv.roomOf(here)===room;
      waited++;
      if(!sat){
        if(b.poses.find(p=>p.id===id)?.playArrived){
          sat=b.playTrick(id,'sit');coming.delete(id);
          if(sat){sat.soft=true;waited=0;later(check,1000);}
          return;
        }
        if(waited>150||!stay){
          coming.delete(id);goals.delete(id);b.playEnd(token);
          if(!stay&&wanted()&&tries<30)again(id,1000);
          if(stay)cannot.set(id,'走不過來');
          return;
        }
        later(check,200);return;
      }
      if(waited>180||!stay){
        goals.delete(id);b.playEnd(sat);
        if(!stay&&wanted()&&tries<30)again(id,1000);
        return;
      }
      later(check,1000);
    })();
  }
  return sent;
}

export function installGather(ctx){
  return cameraChoice.on(id=>{
    if(id==='family')gather({brain:ctx.brain,fpv:ctx.fpv,play:ctx.play,visible:ctx.visible,wanted:()=>cameraChoice.id==='family',
      walking:!!globalThis.document?.body?.classList.contains('journey-active')});
  });
}
