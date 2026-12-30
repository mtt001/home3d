// Leaving for a walk and coming home, as short acts inside the walk's own timeline (journey.js, `leave`): he calls the
// dogs, takes the leads off the rail by the door, clips them on, takes the keys, opens the door and lets the dogs
// through when he says. Every act is a standing segment with `act`, so 暫停, 略過, scrubbing and 回家 from indoors
// (the same acts run backwards) need nothing of their own. Positions are plan cm.
// Slippers become shoes out of the picture: from a kneel this body's hands stop 9-16 cm short of its own feet, so the
// change happens halfway through an act that is shot close, above the knees.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

export const HOOKS=[944,506];                       // dog_care.js's rail by the door
export const RAIL_SPOT=[906,0,506],FOYER=[905,0,605],KEY_SPOT=[912,0,575],DOOR_SPOT=[926,0,550],PULL_SPOT=[975,0,603];
export const KEY_AT=[888,107,578];                  // the corner of the 鞋櫃 top
const HINGE=[953,641],HANDLE_R=64,HANDLE_Y=85,LIVING=[740,0,350];
// Out of his way while he works: west of the line he walks between the hooks, the rail and the door.
const NEAR=[[862,0,536],[912,0,552]],WAIT=[[792,0,515],[840,0,476]];
// Their own ways through the doorway, one behind the other: 狗-2, waiting nearer, goes out first; 狗-1 comes in first.
const OUT=[[WAIT[0],[855,0,500],[888,0,525],[894,0,602],[962,0,602],[1040,0,515]],
  [WAIT[1],[888,0,520],[894,0,602],[962,0,604],[1030,0,640]]];
const IN=[[[1044,0,576],[958,0,611],[915,0,612],[888,0,611],[884,0,535],[855,0,505],WAIT[0]],
  [[1110,0,606],[958,0,606],[915,0,614],[888,0,604],[884,0,540],WAIT[1]]];
// The short way out has no pause: they wait north of the door, clear of the 鞋櫃 and far enough from where he
// stands not to be moved aside (journey_indoor.roundOwner), and go as soon as the leaf is out of their way.
const STAGE=[[859,0,507],[913,0,502]],SOON=[[STAGE[0],[879,0,546],[909,0,607],[962,0,601],[1040,0,515]],
  [STAGE[1],[880,0,545],[889,0,602],[962,0,615],[1038,0,650]]];
// Between their places and their spots, clear of the corner he walks round.
const AFTER=[[760,0,430],[800,0,400]],BACK=[[850,0,430],[876,0,408]];
// How long the second dog holds back for the first (s), and how fast each trots through (cm/s).
const BEHIND=.4,TROT=210;
// When each sets out in the short way, after he takes the handle (s), and its pace: the player shows a dog at home
// no faster than 300 cm/s.
const PAUSE=.18,STEP_OUT=.9;     // the short way: he lets them past, then steps out a little quicker
const SHORT_GO=[.34,.45],TROT_SHORT=300;
const long=points=>points.slice(1).reduce((n,p,i)=>n+Math.hypot(p[0]-points[i][0],p[2]-points[i][2]),0);
// 0..1 over `seconds` from `from`, picking up and slowing down in a fifth of the time each.
const run=(time,from,seconds)=>{
  const x=clamp((time-from)/seconds),r=.2;
  return x<r?x*x/(2*r*(1-r)):x>1-r?1-(1-x)*(1-x)/(2*r*(1-r)):(x-r/2)/(1-r);
};
const along=(points,u)=>{
  const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[2]-points[i][2]));
  let d=clamp(u)*lengths.reduce((a,b)=>a+b,0),i=0;
  while(i<lengths.length-1&&d>lengths[i])d-=lengths[i++];
  return mix(points[i],points[i+1],lengths[i]?clamp(d/lengths[i]):0);
};

// `add(type,points,duration,label)` is journey.js's own path(), returning the segment.
function act(add,name,at,seconds,label,face,type='indoor-walk',lead=.6){
  const seg=add(type,[at,at],seconds,label);
  seg.act=name;if(face)seg.face=face;
  // Turn on the approach and during the act, keeping the short departure within its time budget.
  if(['take','clip','release'].includes(name)){
    seg.turnLead=lead;seg.duration+=seg.turnLead;
  }
  return seg;
}
// Each hook has its own standing position, clear of the leads and keys.
export const GEAR_SPOT=[880,0,425],CAP_SPOT=[884,0,545];
function gearTurn(add,back=false){
  const at=back?CAP_SPOT:GEAR_SPOT;
  const seg=add('indoor-walk',[at,at],.4,'轉向壁鉤');
  seg.gearView=true;
  seg.face=back?[928,550]:[928,425];
}
// `wait` (s) is time added at the start: hurrying, he has turned to the hook before his hand is up there.
function gearAct(add,name,seconds,wait=0){
  const at=name.startsWith('pack')?GEAR_SPOT:CAP_SPOT;
  const seg=add('indoor-walk',[at,at],seconds+wait,name==='packOn'?'背上背包':name==='capOn'?'戴上帽子':name==='capOff'?'脫下帽子':'放下背包');
  seg.gear=name;if(wait)seg.wait=wait;seg.face=name.startsWith('pack')?[928,425]:[928,550];
}
function betweenHooks(add,back=false){
  const seg=add('indoor-walk',back?[CAP_SPOT,GEAR_SPOT]:[GEAR_SPOT,CAP_SPOT],.73,'走到另一個壁鉤');
  seg.gearView=true;
  seg.face=back?[928,425]:[928,550];
}
export function leaveOut(add,{brief,gear=false,inside,door,outside,clearEntry}){
  if(gear){
    act(add,'call',LIVING,brief?.25:.9,'叫瑪吉、莎拉過來',[860,480]);
    add('indoor-walk',[LIVING,[790,0,480],GEAR_SPOT]);
    gearTurn(add);
    gearAct(add,'packOn',brief?1.69:1.89,brief?.3:0);
    betweenHooks(add);
    gearAct(add,'capOn',brief?1.65:1.85);
    add('indoor-walk',[CAP_SPOT,RAIL_SPOT]);
  }else{
  act(add,'call',LIVING,brief?.25:.9,'叫瑪吉、莎拉過來',[860,480]);
  add('indoor-walk',[LIVING,[790,0,480],RAIL_SPOT],undefined,'到玄關');
  }
  act(add,'take',RAIL_SPOT,brief?.9:1.5,'拿牽繩和胸背',HOOKS,undefined,brief?.45:.6);
  add('indoor-walk',[RAIL_SPOT,FOYER]);
  act(add,'clip',FOYER,brief?1.45:2.4,'玄關扣牽繩',[905,550],'leash-attach',brief?.5:.6);
  if(!brief){
    add('indoor-walk',[FOYER,KEY_SPOT],.4,'拿鑰匙');
    act(add,'keys',KEY_SPOT,1.2,'拿鑰匙',[KEY_AT[0],KEY_AT[2]]);
    add('indoor-walk',[KEY_SPOT,DOOR_SPOT],.3,'開家門');
  }else add('indoor-walk',[FOYER,DOOR_SPOT],undefined,'開家門');
  act(add,'open',DOOR_SPOT,brief?.85:1.6,'開家門',[966,547],'entry-open');
  if(!brief)act(add,'wait',DOOR_SPOT,1.7,'等一下，好，走吧',[845,530]);
  // He lets both of them through the door before he follows. (The short way has no time for it: they set out
  // while the leaf is still swinging.)
  if(!brief)add('indoor-walk',[DOOR_SPOT,DOOR_SPOT],.6,'開家門').face=[966,600];
  if(brief){
    add('indoor-walk',[DOOR_SPOT,DOOR_SPOT],PAUSE,'開家門').face=[966,600];
    add('indoor-walk',[DOOR_SPOT,[932,0,598],door,outside,PULL_SPOT],STEP_OUT,'走出家門');
  }else add('indoor-walk',[DOOR_SPOT,[932,0,598],door,outside,PULL_SPOT],undefined,'走出家門');
  act(add,'shut',PULL_SPOT,brief?.7:.9,'關家門',[935,603],'entry-close');
  add('indoor-walk',[PULL_SPOT,clearEntry],undefined,'走出家門').leaveEnd=true;
}
export function leaveBack(add,{brief,gear=false,inside,door,outside}){
  add('indoor-walk',[outside,PULL_SPOT],undefined,'回家').leaveBack=true;
  act(add,'enter',PULL_SPOT,.8,'開家門',[935,603],'entry-open');
  add('indoor-walk',[PULL_SPOT,outside,door,[932,0,598],DOOR_SPOT],1.35,'回家');
  // He waits inside for both of them before the leaf moves.
  add('indoor-walk',[DOOR_SPOT,DOOR_SPOT],.6,'回家').face=[966,600];
  act(add,'close',DOOR_SPOT,brief?.8:1.2,'關家門',[966,547],'entry-close');
  add('indoor-walk',[DOOR_SPOT,FOYER],undefined,'回家');
  act(add,'release',FOYER,brief?1.8:2.4,'玄關解牽繩',[905,550],'leash-release');
  if(gear){
    // Hang both leads before handling the cap and pack.
    add('indoor-walk',[FOYER,RAIL_SPOT]);
    act(add,'stow',RAIL_SPOT,.35,'掛回牽繩和胸背',HOOKS);
    if(!brief){
      add('indoor-walk',[RAIL_SPOT,KEY_SPOT],.4,'放鑰匙');
      act(add,'keysBack',KEY_SPOT,1.2,'放鑰匙',[KEY_AT[0],KEY_AT[2]]);
      add('indoor-walk',[KEY_SPOT,CAP_SPOT]);
    }else add('indoor-walk',[RAIL_SPOT,CAP_SPOT]);
    gearTurn(add,true);
    gearAct(add,'capOff',brief?1.65:1.85);
    betweenHooks(add,true);
    gearAct(add,'packOff',brief?1.69:1.89);
    add('indoor-walk',[GEAR_SPOT,[790,0,480],LIVING],undefined,'回家').leaveHome=true;
  }else{
    if(!brief){
      add('indoor-walk',[FOYER,KEY_SPOT],.4,'放鑰匙');
      act(add,'keysBack',KEY_SPOT,1.2,'放鑰匙',[KEY_AT[0],KEY_AT[2]]);
      add('indoor-walk',[KEY_SPOT,FOYER],.4,'回家');
    }
    add('indoor-walk',[FOYER,[900,0,510],[790,0,480],LIVING],brief?3:2.8,'回家').leaveHome=true;
  }
}

/** Seconds at which the walk has left home: where 略過 goes. 0 when there is no departure. */
export function departureEnd(segments){
  const s=segments.find(v=>v.leaveEnd);
  return s?s.start+s.duration:0;
}
/** The act whose close shot covers the change of footwear: going out, or coming home. -1 when there is none. */
export function shoeAct(segments,home=false){
  const at=name=>segments.findIndex(v=>v.act===name);
  const keys=at(home?'keysBack':'keys');
  return keys>=0?keys:at(home?'close':'open');
}
/** True while he stands in his outdoor shoes (and the slippers wait by the door). */
export function shoesOn(segments,{segment,t}){
  const out=shoeAct(segments),home=shoeAct(segments,true);
  if(out<0)return true;
  return (segment>out||segment===out&&t>=.5)&&(segment<home||segment===home&&t<.5);
}
/** Door leaf 0..1 for the acts that have a hand on the handle; null elsewhere (entryDoorAmount decides). */
export function leaveDoor(segments,{segment,t}){
  const a=segments[segment]?.act;
  if(a==='open'||a==='enter')return smooth((t-.28)/.72);
  if(a==='shut'||a==='close')return 1-smooth((t-.15)/.7);
  return null;
}
/** The lever's plan position and height with the leaf `amount` open; side -1 the inner face, 1 the outer. */
export function doorHandle(amount,side=-1){
  const a=amount*Math.PI/2,x=-Math.sin(a),z=-Math.cos(a);
  return [HINGE[0]+x*HANDLE_R+side*4*Math.cos(a),HANDLE_Y,HINGE[1]+z*HANDLE_R-side*4*Math.sin(a)];
}

/** The dogs during the departure and the way in (journey_entry.entryParty's shape); null where that function decides. */
export function leaveParty(segments,s,homes){
  const out=segments.findIndex(v=>v.leaveEnd),back=segments.findIndex(v=>v.act==='release');
  const i=s.segment,seg=segments[i];
  if(out<0)return null;
  const act=name=>segments.findIndex(v=>v.act===name),enter=act('enter'),close=act('close');
  // Coming in: they follow him through the open door, one and then the other (`place` is blended over where the
  // walk had them), and go on to their spots while he shuts it.
  if(enter>=0&&i>enter&&i<back){
    const from=segments[enter+1].start;
    return homes.map((_,k)=>{
      // The short way has no pause at the door, so they hold back a moment longer.
      const start=from+(segments.some(v=>v.act==='wait')?.65:.75)+k*BEHIND*.85,u=run(s.time,start,long(IN[k])/TROT),moving=u>0&&u<1;
      return i<close?{leash:1,free:false,place:along(IN[k],u),w:smooth((s.time-from)/.3),moving}:
        {leash:1,free:true,position:along(IN[k],u),moving};
    });
  }
  if(i>out&&(back<0||i<back))return null;
  const gear=segments.some(v=>v.gear);
  return homes.map((home,k)=>{
    const sign=k?1:-1,via=[860,0,450+sign*30],near=NEAR[k];
    const spot=WAIT[k];
    const dog=extra=>({position:near,leash:0,free:true,moving:false,...extra});
    if(i>out){                                     // indoors again: unclipped, left by the door, then home
      // Off the lead, each steps aside at once: he walks to the rail right past where they stood.
      const rel=segments[back],aside=rel.start+rel.duration-.3;
      const clearing=run(s.time,aside+k*.08,.7);
      if(seg.leaveHome){                            // they go home behind him, each by its own way
        const u=run(s.time,seg.start+.5+(1-k)*.35,seg.duration-.9),by=gear?BACK[k]:via;
        return dog({position:u<.5?mix(spot,by,u*2):mix(by,home,(u-.5)*2),moving:u>0&&u<1});
      }
      // They come up to his hands together, each in the same time, so their ways do not cross.
      const up=run(s.time,rel.start,.45);
      return dog({position:mix(mix(spot,near,up),spot,clearing),leash:seg.act==='release'?1-smooth(s.t):0,
        moving:up>0&&up<1||clearing>0&&clearing<1});
    }
    const clip=segments.findIndex(v=>v.act==='clip');
    // With the pack and cap to put on first, they wait aside and come to him when he goes to clip the leads on.
    const last=segments[clip-1];
    const from=last.start+.3,arrive=segments[clip].start+.5,coming=gear?run(s.time,from,arrive-from):0;
    if(i<clip){                                    // called: they come to him
      const called=segments.find(v=>v.act==='call');
      // With the gear on the way, they set out behind him and do not cross where he is about to walk.
      const u=gear?run(s.time,.9+k*.2,(called?.duration??0)+2.4):smooth(s.time/segments[clip].start);
      const by=gear?AFTER[k]:via,end=gear?spot:near;
      return dog({position:coming>0?mix(spot,near,coming):u<.5?mix(home,by,u*2):mix(by,end,(u-.5)*2),moving:u>0&&u<1||coming>0,excited:s.time<1.2});
    }
    const wait=act('wait');
    if(i===clip){
      const angle=s.t*Math.PI*4,at=gear?mix(spot,near,coming):near;
      if(wait<0&&s.t>.60){
        const u=smooth((s.t-.60)/.40);
        return dog({position:[(at[0]+Math.sin(angle)*8)*(1-u)+STAGE[k][0]*u,
          (at[1]+Math.abs(Math.sin(angle))*5)*(1-u)+STAGE[k][1]*u,
          (at[2]+Math.sin(angle)*sign*6)*(1-Math.min(1,u*1.7))+STAGE[k][2]*Math.min(1,u*1.7)],leash:clamp((s.t-.25)/.65),moving:u<1});
      }
      return dog({position:[at[0]+Math.sin(angle)*8,at[1]+Math.abs(Math.sin(angle))*5,at[2]+Math.sin(angle)*sign*6],
        leash:clamp((s.t-.25)/.65),excited:s.t<.75,moving:true});
    }
    // Clipped: they make room and sit by the open door until he says, then go through it on the leads.
    const open=act('open');
    // 「好，走吧」 in the full walk; in the short one they set out as the leaf starts, reach the doorway as it
    // is nearly open, and go close behind one another so that both are clear before he steps off.
    const start=wait>=0?segments[wait].start+segments[wait].duration*.45+(1-k)*BEHIND:segments[open].start+SHORT_GO[k];
    if(s.time>=start){
      const path=wait>=0?OUT[k]:SOON[k];
      const u=run(s.time,start,long(path)/(wait>=0?TROT:TROT_SHORT));
      return dog({position:along(path,u),leash:1,moving:u<1});
    }
    if(wait<0)return dog({position:STAGE[k],leash:1,sit:i===open});
    const u=i===clip+1?smooth(s.t):1;
    return dog({position:mix(near,spot,u),leash:1,moving:u<1,sit:i===open||i===wait});
  });
}
