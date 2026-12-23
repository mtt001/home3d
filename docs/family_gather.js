// The one tap on 全家 (owner 12/23): an awake dog who is in another room, or too far to share a picture,
// walks over and sits near him. Only on the tap or the spoken word, never from the automatic view.
// No bark is made. Feeding, a game, a walk, a workout and the night are left alone.
import {cameraChoice} from './camera_choice.js';
import {coming,feeding} from './camera_hint.js';

export const REACH=300;   // cm: nearer than this and in his room, she is already with him
const IDS=['狗-1','狗-2'];
const taipei=now=>new Date(+now+28800000).getUTCHours();
const booked=new WeakMap();   // per brain: where each called dog is going or sits: the other one is not sent there

/** Why nobody is called just now; '' when a dog may come. */
export function refusal({fpv,play,now=Date.now(),walking=false}){
  const hour=taipei(now), scene=fpv.ownerActivity?.id;
  if(hour>=21||hour<6)return 'night';
  if(hour===7||hour===18||scene==='feed')return 'meal';
  if(scene==='sleep'||scene==='wake')return 'sleep';
  if(walking)return 'walk';
  if(fpv.workoutState)return 'workout';
  if(play?.game?.phase)return 'game';
  return '';
}

/** Send whoever is away to a spot beside him. Returns the ids on their way. */
export function gather(args){
  const {brain,fpv,play,now,walking,visible=()=>true,later=setTimeout,only=IDS,wanted=()=>true,tries=0}=args;
  const b=brain?.(), owner=fpv?.active&&fpv.displayPoint;
  if(!b?.playMove||!owner||b.guiding||refusal({fpv,play,now,walking}))return [];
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
    feeding.delete(id);
    if((dog.state==='eat'||dog.mealBite)&&tries<15){
      feeding.add(id);again(id,1000);
      continue;
    }
    if(dog.state==='rest')continue;   // asleep: left alone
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
    if(!goal||!b.playMove(id,goal,95,token)){if(tries<30)again(id,2000);continue;}
    goals.set(id,goal);sent.push(id);coming.add(id);
    let sat=null, waited=0;
    // She sits when she gets there and stays while 全家 is on and he is in that room, three minutes at most.
    (function check(){
      if(!b.ownsMove(sat||token)){coming.delete(id);goals.delete(id);return;}   // a newer command has her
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
