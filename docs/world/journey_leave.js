// Leaving for a walk and coming home, as short acts inside the walk's own timeline (journey.js, `leave`): he calls the
// dogs, takes the leads off the rail by the door, clips them on, takes the keys, opens the door and lets the dogs
// through when he says. Every act is a standing segment with `act`, so 暫停, 略過, scrubbing and 回家 from indoors
// (the same acts run backwards) need nothing of their own. Positions are plan cm.
// Slippers become shoes out of the picture: from a kneel this body's hands stop 9-16 cm short of its own feet, so the
// change happens halfway through an act that is shot close, above the knees.
const clamp=t=>Math.max(0,Math.min(1,t)),smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);

export const HOOKS=[944,506];                       // dog_care.js's rail by the door
export const RAIL_SPOT=[906,0,506],FOYER=[905,0,605],KEY_SPOT=[912,0,575],DOOR_SPOT=[926,0,547],PULL_SPOT=[975,0,603];
export const KEY_AT=[888,107,578];                  // the corner of the 鞋櫃 top
const HINGE=[953,641],HANDLE_R=64,HANDLE_Y=85,LIVING=[740,0,350];
const NEAR=[[872,0,540],[912,0,550]],WAIT=[[884,0,488],[828,0,508]];
// Their own way through the doorway (瑪吉, 莎拉), so both are on the far side before the leaf moves again.
const OUT=[[WAIT[0],[896,0,604],[962,0,602],[1040,0,515]],[WAIT[1],[884,0,610],[962,0,606],[1030,0,640]]];
const IN=[[[1045,0,590],[958,0,602],[900,0,608],[868,0,540],WAIT[0]],[[1085,0,600],[958,0,612],[890,0,606],[826,0,580],WAIT[1]]];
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
function gearAct(add,name,seconds){
  const at=name.startsWith('pack')?GEAR_SPOT:CAP_SPOT;
  const seg=add('indoor-walk',[at,at],seconds,name==='packOn'?'背上背包':name==='capOn'?'戴上帽子':name==='capOff'?'脫下帽子':'放下背包');
  seg.gear=name;seg.face=name.startsWith('pack')?[928,425]:[928,550];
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
    gearAct(add,'packOn',brief?1.69:1.89);
    betweenHooks(add);
    gearAct(add,'capOn',brief?1.65:1.85);
    add('indoor-walk',[CAP_SPOT,RAIL_SPOT]);
  }else{
  act(add,'call',LIVING,brief?.25:.9,'叫瑪吉、莎拉過來',[860,480]);
  add('indoor-walk',[LIVING,[790,0,480],RAIL_SPOT],undefined,'到玄關');
  }
  act(add,'take',RAIL_SPOT,brief?.9:1.5,'拿牽繩和胸背',HOOKS,undefined,brief?.45:.6);
  add('indoor-walk',[RAIL_SPOT,FOYER]);
  act(add,'clip',FOYER,brief?1.45:2,'玄關扣牽繩',[905,550],'leash-attach',brief?.5:.6);
  if(!brief){
    add('indoor-walk',[FOYER,KEY_SPOT],.4,'拿鑰匙');
    act(add,'keys',KEY_SPOT,1.2,'拿鑰匙',[KEY_AT[0],KEY_AT[2]]);
    add('indoor-walk',[KEY_SPOT,DOOR_SPOT],.3,'開家門');
  }else add('indoor-walk',[FOYER,DOOR_SPOT],undefined,'開家門');
  act(add,'open',DOOR_SPOT,brief?.85:1.6,'開家門',[966,547],'entry-open');
  if(!brief)act(add,'wait',DOOR_SPOT,1.3,'等一下，好，走吧',[845,530]);
  add('indoor-walk',[DOOR_SPOT,[932,0,598],door,outside,PULL_SPOT],undefined,'走出家門');
  act(add,'shut',PULL_SPOT,brief?.7:.9,'關家門',[935,603],'entry-close');
  add('indoor-walk',[PULL_SPOT,clearEntry],undefined,'走出家門').leaveEnd=true;
}
export function leaveBack(add,{brief,gear=false,inside,door,outside}){
  add('indoor-walk',[outside,PULL_SPOT],undefined,'回家').leaveBack=true;
  act(add,'enter',PULL_SPOT,.8,'開家門',[935,603],'entry-open');
  add('indoor-walk',[PULL_SPOT,outside,door,[932,0,598],DOOR_SPOT],undefined,'回家');
  act(add,'close',DOOR_SPOT,brief?.8:1.2,'關家門',[966,547],'entry-close');
  add('indoor-walk',[DOOR_SPOT,FOYER],undefined,'回家');
  act(add,'release',FOYER,brief?1.4:2,'玄關解牽繩',[905,550],'leash-release');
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
  // Coming in: they follow him through the open door (`place` is blended over where the walk had them).
  if(enter>=0&&i>enter&&i<close){
    const from=segments[enter+1].start,u=(s.time-from)/(segments[close].start-from);
    return homes.map((_,k)=>({leash:1,free:false,place:along(IN[k],u-k*.06),w:smooth(u*5),moving:u<1}));
  }
  if(close>=0&&i>=close&&i<back){
    const start=segments[close].start+segments[close].duration*.2;
    const end=segments[back].start;
    const u=smooth((s.time-start)/(end-start));
    return homes.map((_,k)=>({leash:1,free:true,position:mix(WAIT[k],NEAR[k],u),moving:u<1}));
  }
  if(i>out&&(back<0||i<back))return null;
  return homes.map((home,k)=>{
    const sign=k?1:-1,via=[860,0,450+sign*30],near=NEAR[k],spot=WAIT[k];
    const dog=extra=>({position:near,leash:0,free:true,moving:false,...extra});
    if(i>out){                                     // indoors again: unclipped, left by the door, then home
      if(seg.act==='release')return dog({leash:1-smooth(s.t)});
      if(seg.leaveHome){
        const u=smooth(s.t);
        return dog({position:u<.5?mix(spot,via,u*2):mix(via,home,(u-.5)*2),moving:u<1});
      }
      const first=i===back+1;
      return dog({position:first?mix(near,spot,smooth(s.t)):spot,moving:first});
    }
    const clip=segments.findIndex(v=>v.act==='clip');
    if(i<clip){                                    // called: they come to him
      const called=segments.find(v=>v.act==='call');
      const u=smooth(s.time/(segments.some(v=>v.gear)?Math.min(segments[clip].start,(called?.duration??0)+2.5):segments[clip].start));
      return dog({position:u<.5?mix(home,via,u*2):mix(via,near,(u-.5)*2),moving:true,excited:s.time<1.2});
    }
    if(i===clip){
      const angle=s.t*Math.PI*4;
      return dog({position:[near[0]+Math.sin(angle)*8,near[1]+Math.abs(Math.sin(angle))*5,near[2]+Math.sin(angle)*sign*6],
        leash:clamp((s.t-.25)/.65),excited:s.t<.75,moving:true});
    }
    // Clipped: they make room and sit by the open door until he says, then go through it on the leads.
    const open=act('open'),wait=act('wait'),gate=segments[wait>=0?wait:open],go=gate.start+gate.duration*.7;
    if(s.time>=go){
      const u=(s.time-go)/(segments[act('shut')].start-go);
      return dog({position:along(OUT[k],u-k*.05),leash:1,moving:u<1});
    }
    const u=i===clip+1?smooth(s.t):1;
    return dog({position:mix(near,spot,u),leash:1,moving:u<1,sit:i===open||i===wait});
  });
}
