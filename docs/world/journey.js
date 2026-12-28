// Journey positions use plan centimetres indoors and world metres outdoors.
// The adapter converts both to the home scene before actors are positioned.
import {CORE,CORE_WAYPOINTS as W,stairRoute} from '../building_core.js';
import {GUARDHOUSE} from './layers/guardhouse.js';
import {groundCoreRoute} from './journey_core_route.js';
import {createDeckLift} from './journey_deck.js';
import {leaveOut,leaveBack,departureEnd} from './journey_leave.js';
import {routeSlice,shortestRouteEnd,nearestRoutePoint} from './journey_return.js';
import {sniffStops,sniffApproach} from './journey_behavior.js';
import {crossingStops} from './journey_crossings.js';
import {pickupStop} from './journey_moments.js';
import {createPace,STAIR_CM_S} from './journey_pace.js';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export function createJourney({route,access='lift',toScene,toWorld,ground,crossings=[],attractions=[],handlers={},leave=null,steps=null}){
  const segments=[];
  function path(type,points,duration,label){
    const lengths=[0];
    for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+dist(points[i-1],points[i]));
    const length=lengths.at(-1);
    const segment={type,points,lengths,length,duration:duration??Math.max(.3,length/135),fixedLabel:label};
    segments.push(segment);return segment;
  }
  const P=(x,y,z)=>[x,y,z], door=P(953,0,602), bottom=W.lift1F, gate=W.frontGate;
  const exit=[gate[0]-160,gate[1],gate[2]];
  function stairs(reverse=false){
    const pts=[];
    for(let f=0;f<CORE.floorHeights.length-1;f++){
      const flight=stairRoute(f);
      pts.push(...(f?flight.slice(1):flight));
    }
    path('stairs',reverse?pts.reverse():pts);
  }
  const foyer=P(905,0,605),inside=P(920,0,602),outside=P(1000,0,602),clearEntry=P(1060,0,560);
  // `leave` ({brief}) acts out the departure and the way in (journey_leave.js); without it the plain walk through the door.
  if(leave)leaveOut(path,{...leave,inside,door,outside,clearEntry});
  else{
    path('indoor-walk',[P(740,0,350),P(790,0,480),P(900,0,510),foyer]);
    path('leash-attach',[foyer,foyer],2);
    path('indoor-walk',[foyer,inside]);
    path('entry-open',[inside,inside],.8);
    path('indoor-walk',[inside,door,outside,clearEntry],undefined,'走出家門');
    path('entry-close',[clearEntry,clearEntry],.8);
  }
  if(access==='lift'){
    const call=[...W.lift4F],l=CORE.lift,car=P((l.x0+l.x1)/2,0,(l.doorZ0+l.doorZ1)/2),
      arrival=P(car[0],CORE.floorHeights[0],car[2]);
    path('indoor-walk',[clearEntry,call],undefined,'走到電梯');
    path('lift-call',[call,call],3);
    path('lift-open',[call,call],.8);
    path('indoor-walk',[call,car]);
    path('lift-close',[car,car],.8);
    path('lift',[car,arrival],7);
    path('lift-open',[arrival,arrival],.8);
    path('indoor-walk',[arrival,bottom]);
    // Leave room for both dogs to clear the threshold before closing.
    path('lift-close',[bottom,bottom],.8);
  }else{
    path('indoor-walk',[clearEntry,outside,W.stair4F],undefined,'走到樓梯');
    stairs(true);
  }
  const court=groundCoreRoute(access).reverse();
  const entryIndex=court.findIndex(p=>p[2]===CORE.entrance.north&&p[0]===(CORE.entrance.doorX0+CORE.entrance.doorX1)/2);
  function visitGuard(points){
    const i=points.findIndex(p=>p[0]===W.guardroom[0]&&p[2]===W.guardroom[2]);
    path('management',points.slice(0,i+1));
    path('management',[points[i],points[i]],1.7,'警衛室前');
    path('management',points.slice(i));
  }
  const guardIndex=court.findIndex(p=>p[0]===W.courtyard[0]&&p[2]===W.courtyard[2]);
  path('indoor-walk',court.slice(0,entryIndex+1));
  path('courtyard',court.slice(entryIndex,guardIndex+1));visitGuard(court.slice(guardIndex));
  path('gate',[gate,gate],2);path('indoor-walk',[gate,exit],undefined,'出大門');
  const outdoor=route.path3d
    ?route.path3d.map(([x,y,z])=>toScene(x,y,z))
    :route.p.map(([x,z])=>toScene(x,ground(x,z),z));
  path('outdoor-route',[exit,...outdoor,exit],route.total*100/160);
  const outdoorSegment=segments.at(-1);
  // Alternate dogs at deterministic intervals so seeking reproduces the walk.
  const sniffs=sniffStops(outdoorSegment,attractions);
  outdoorSegment.sniffs=sniffs;
  outdoorSegment.moveDuration=outdoorSegment.duration;
  const kerbs=crossingStops(crossings,outdoorSegment),pickup=pickupStop(sniffs,kerbs,outdoorSegment.length);
  outdoorSegment.stops=[
    ...sniffs.map(s=>({...s,kind:'sniff'})),
    ...(pickup?[pickup]:[]),
    ...kerbs.map(s=>({...s,kind:'crossing'}))
  ].sort((a,b)=>a.distance-b.distance);
  if(route.path3d)segments.at(-1).surfaceOffsets=[
    0,...route.path3d.map(([x,y,z])=>y-ground(x,z)),0
  ];
  path('gate',[exit,gate],2);
  visitGuard(court.slice(guardIndex).reverse());path('courtyard',court.slice(entryIndex,guardIndex+1).reverse());
  // The way home mirrors the chosen way out: the same lift segments, or the stairs.
  const returnInside=groundCoreRoute(access).slice(0).reverse();
  const returnEntry=returnInside.findIndex(p=>p[2]===CORE.entrance.north&&p[0]===(CORE.entrance.doorX0+CORE.entrance.doorX1)/2);
  // Walking back across the 1F lobby: at least 2 s, but never faster than the owner's pace (the lift way home is 16 m
  // long and used to be covered in 2 s, so the dogs could not keep up and the owner raced).
  const lobbyWalk=returnInside.slice(0,returnEntry+1).reverse();
  const lobbyLength=lobbyWalk.reduce((n,p,i)=>i?n+Math.hypot(p[0]-lobbyWalk[i-1][0],p[1]-lobbyWalk[i-1][1],p[2]-lobbyWalk[i-1][2]):0,0);
  path('indoor-walk',lobbyWalk,Math.max(2,lobbyLength/135));
  if(access==='lift'){
    const call=[...W.lift1F],l=CORE.lift,top=[...W.lift4F],
      car=P((l.x0+l.x1)/2,0,(l.doorZ0+l.doorZ1)/2),
      board=P(car[0],CORE.floorHeights[0],car[2]);
    const up='搭電梯上樓';
    path('lift-call',[call,call],3);
    path('lift-open',[call,call],.8,up);
    path('indoor-walk',[call,board],undefined,up);
    path('lift-close',[board,board],.8,up);
    path('lift',[board,car],7,up);
    path('lift-open',[car,car],.8,up);
    path('indoor-walk',[car,top],undefined,up);
    path('lift-close',[top,top],.8,up);
    path('indoor-walk',[top,clearEntry,outside],undefined,'走回家門');
  }else{
    stairs();
    path('indoor-walk',[W.stair4F,outside]);
  }
  if(leave)leaveBack(path,{...leave,inside,door,outside});
  else{
    path('entry-open',[outside,outside],.8);
    path('indoor-walk',[outside,door,inside,foyer],undefined,'回家');
    path('entry-close',[foyer,foyer],.8);
    path('leash-release',[foyer,foyer],2);
    path('indoor-walk',[foyer,P(900,0,510),P(790,0,480),P(740,0,350)],4,'回家');
  }
  const outdoorIndex=segments.findIndex(s=>s.type==='outdoor-route');
  const names={'leash-attach':'玄關扣牽繩','leash-release':'玄關解牽繩','entry-open':'開家門','entry-close':'關家門','door':'走到大門','lift-call':'按電梯按鈕','lift-open':'搭電梯','lift-close':'搭電梯','lift':'搭電梯','stairs':'走樓梯',
    courtyard:'庭院',management:'警衛室前',gate:'出大門','outdoor-route':'戶外路線'};
  segments.forEach((s,i)=>{
    s.label=s.fixedLabel??names[s.type]??(i===0?'客廳出發':i>outdoorIndex?'回程':'走到大門');
    if(i>=segments.length-5&&s.type==='indoor-walk'&&!s.fixedLabel)s.label='進屋';
    if(i===outdoorIndex+1)s.label='回程';
    if(i<outdoorIndex&&s.type==='indoor-walk'&&segments[i-1]?.type==='lift-open')s.label='搭電梯';
  });
  // Ramps on and off the raised footbridge decks, so the owner never pops 1 m in one frame (see journey_deck.js).
  const deckLift=toWorld&&Array.isArray(route.p)?createDeckLift(route.p,ground):()=>0;
  // The flights are taken at one unhurried pace; he has slowed to it before the first step and picks up after the last.
  segments.forEach((s,i)=>{
    if(s.type==='outdoor-route')paceSegment(s);
    else if(s.type==='stairs')s.duration=s.length/STAIR_CM_S;
    else{
      // (Not on the way home: dawdling in the lobby by the stairs left the dogs under the journey panel too long.)
      const home=i>segments.findIndex(v=>v.type==='outdoor-route');
      const from=!home&&segments[i-1]?.type==='stairs'?STAIR_CM_S:Infinity,to=!home&&segments[i+1]?.type==='stairs'?STAIR_CM_S:Infinity;
      if(s.length&&Math.min(from,to)<Infinity){
        s.pace=createPace(s.length,d=>pointAt(s,d),[],{from,to});s.duration=s.moveDuration=s.pace.duration;
      }
    }
  });
  let total=0;
  let walked=0;
  for(const s of segments){
    s.start=total;total+=s.duration;s.walkStart=walked;
    if(s.type!=='lift')walked+=s.length;
  }
  const original=segments.map(s=>({...s})),originalTotal=total;
  let time=0,playing=false,speed=1,returning=false,reverseHome=false,finished=false,reverseStart=0,reverseDistance=0;
  // Whether he has got out of the flat: 回家 before that is not a walk (no record, no coming-home care).
  const leftAt=departureEnd(segments);let departed=false;
  function groundOutdoor(p,segment,index,t){
    if(segment.type!=='outdoor-route'||!toWorld)return p;
    const [x,,z]=toWorld(...p);
    const offsets=segment.surfaceOffsets;
    const offset=offsets?offsets[index-1]+(offsets[index]-offsets[index-1])*t:0;
    return toScene(x,ground(x,z)+offset+deckLift(x,z),z);
  }
  const outdoorIndexNow=()=>segments.findIndex(v=>v.type==='outdoor-route');
  // Seconds of walking to reach distance d of a segment, and the other way round.
  function pointAt(seg,d){
    let i=1;while(i<seg.lengths.length-1&&seg.lengths[i]<d)i++;
    const lo=seg.lengths[i-1],u=(d-lo)/(seg.lengths[i]-lo||1);
    return groundOutdoor(mix(seg.points[i-1],seg.points[i],u),seg,i,u);
  }
  function paceSegment(seg){
    const drawn=seg.type==='outdoor-route'&&steps&&toWorld?p=>{const [x,,z]=toWorld(...p);return steps(x,z);}:null;
    seg.pace=createPace(seg.length,d=>pointAt(seg,d),(seg.stops??[]).map(v=>v.distance),{steps:drawn});
    seg.moveDuration=Math.max(.000001,seg.pace.duration);
    seg.duration=seg.moveDuration+(seg.stops??[]).reduce((n,v)=>n+v.duration,0);
  }
  const moveTime=(seg,d)=>seg.pace?seg.pace.timeAt(d):d/seg.length*seg.moveDuration;
  const moveDist=(seg,t)=>seg.pace?seg.pace.distAt(t):Math.min(seg.length,t/seg.moveDuration*seg.length);
  function sample(){
    const s=segments.find(s=>time<s.start+s.duration)??segments.at(-1);
    const lead=s.turnLead??0;
    const progress=reverseHome?(time-s.start)/(s.duration-lead):(time-s.start-lead)/(s.duration-lead);
    const t=time>=total?1:Math.max(0,Math.min(1,progress));
    let d=s.pace&&!s.stops?moveDist(s,time>=total?s.duration:time-s.start):t*s.length,sniff=null,crossing=null,pickup=null;
    if(s.stops){
      let elapsed=Math.max(0,time-s.start);
      let waiting=null;
      for(const stop of s.stops){
        const arrival=moveTime(s,stop.distance);
        if(elapsed<arrival)break;
        if(elapsed<arrival+stop.duration){
          waiting=stop;d=stop.distance;
          if(stop.kind==='sniff')sniff=stop;
          else if(stop.kind==='pickup')pickup={t:(elapsed-arrival)/stop.duration,dog:stop.dog};
          else crossing={signal:stop.signal,green:elapsed-arrival>=stop.duration*.65,waiting:true};
          break;
        }
        elapsed-=stop.duration;
      }
      if(!waiting)d=moveDist(s,elapsed);
      if(!crossing){
        const stop=s.stops.find(e=>e.kind==='crossing'&&d>=e.distance&&d<=e.end);
        if(stop)crossing={signal:stop.signal,green:true,waiting:false};
      }
    }
    let i=1;while(i<s.lengths.length-1&&s.lengths[i]<d)i++;
    const a=s.points[i-1],b=s.points[i],span=s.lengths[i]-s.lengths[i-1];
    const u=span?(d-s.lengths[i-1])/span:0;
    const position=groundOutdoor(mix(a,b,u),s,i,u);
    let direction=b.map((v,k)=>v-a[k]);
    if(Math.hypot(direction[0],direction[2])<.01){
      // A purely vertical piece (the half step at each end of a flight): keep the heading of the longer
      // adjoining horizontal piece of the same segment instead of the segment's very first direction.
      const flat=k=>{const q=s.points[k-1],r=s.points[k];return q&&r&&Math.hypot(r[0]-q[0],r[2]-q[2])>.01?r.map((v,j)=>v-q[j]):null;};
      let before=null,after=null;
      for(let k=i-1;k>=1&&!before;k--)before=flat(k);
      for(let k=i+1;k<s.points.length&&!after;k++)after=flat(k);
      const near=before&&after?(Math.hypot(before[0],before[2])>=Math.hypot(after[0],after[2])?before:after):before??after;
      if(near)direction=near;
    }
    if(Math.hypot(direction[0],direction[2])<.01){
      const index=segments.indexOf(s);
      const candidates=[...segments.slice(0,index+1).reverse(),...segments.slice(index+1)];
      for(const candidate of candidates){
        const pairs=candidate.points.slice(1).map((p,k)=>p.map((v,j)=>v-candidate.points[k][j]));
        const d=pairs.find(v=>Math.hypot(v[0],v[2])>.01);
        if(d){direction=d;break;}
      }
    }
    if(reverseHome)direction=direction.map(v=>-v);
    if(s.type==='management' && !s.length){
      const [left,right]=GUARDHOUSE.front.glass;
      direction=[(left+right)/2-position[0],0,GUARDHOUSE.z1-position[2]];
    }
    const moving=s.length>0&&s.type!=='lift'&&!sniff&&!pickup&&!crossing?.waiting&&time<total&&!finished;
    const walkDistance=s.walkStart+(s.type==='lift'?0:d);
    const result={type:s.type,label:pickup?'撿便便':crossing?.waiting?'路口等燈':s.label,t,pathT:s.length?d/s.length:0,
      sniff,pickup,sniffApproach:sniffApproach(s.sniffs,d),legDistance:d,crossing,moving,walkDistance,position,direction,time,total,playing,finished,returning,reversed:reverseHome,segment:segments.indexOf(s),
      // Walking home (after the outdoor leg): lets the camera frame the way back in differently from the way out.
      homeward:segments.indexOf(s)>outdoorIndexNow()};
    handlers[s.type]?.update?.(result);
    return result;
  }
  let current=null;
  function seek(value){
    time=Math.max(0,Math.min(total,value));
    const next=segments.find(s=>time<s.start+s.duration)??segments.at(-1);
    if(next!==current){if(current)handlers[current.type]?.exit?.();current=next;handlers[next.type]?.enter?.(next);}
    finished=time===total||(reverseHome&&time===0);
    if(time>=leftAt&&!reverseHome)departed=true;
    if(finished)playing=false;
    return sample();
  }
  seek(0);
  function trail(offset){
    const s=sample(), segment=segments[s.segment];
    let remaining=Math.max(0,offset),p=s.position;
    if(reverseHome){
      for(let n=s.segment;n<segments.length;n++){
        const seg=segments[n];if(seg.type==='lift')continue;
        let begin=n===s.segment?seg.length*s.pathT:0;
        for(let i=1;i<seg.points.length;i++){
          const lo=seg.lengths[i-1],hi=seg.lengths[i];
          if(begin>=hi||hi===lo)continue;
          const start=Math.max(begin,lo),length=hi-start;
          if(remaining<=length){
            const u=(start+remaining-lo)/(hi-lo);
            return groundOutdoor(mix(seg.points[i-1],seg.points[i],u),seg,i,u);
          }
          remaining-=length;begin=hi;
        }
      }
      return [...segments.at(-1).points.at(-1)];
    }
    for(let n=s.segment;n>=0;n--){
      const seg=segments[n];
      if(seg.type==='lift')continue;
      let end=n===s.segment?Math.max(0,seg.length*s.pathT):seg.length;
      for(let i=seg.points.length-1;i>0;i--){
        const lo=seg.lengths[i-1],hi=seg.lengths[i];
        if(end<=lo||hi===lo)continue;
        const upper=Math.min(end,hi),length=upper-lo;
        if(remaining<=length){
          const u=(upper-remaining-lo)/(hi-lo);
          return groundOutdoor(mix(seg.points[i-1],seg.points[i],u),seg,i,u);
        }
        remaining-=length;end=lo;
      }
    }
    const first=segments[0].points[0],next=segments[0].points[1],d=dist(first,next)||1;
    return first.map((v,i)=>v-(next[i]-v)*remaining/d);
  }
  function returnHome(){
    if(returning||finished)return false;
    const s=sample(),index=s.segment,seg=segments[index],out=segments.findIndex(v=>v.type==='outdoor-route');
    if(index>out)return false;
    returning=true;
    if(index<out){
      // Retrace the known indoor path with the same door and lift timing.
      reverseHome=true;reverseStart=time;reverseDistance=s.walkDistance;playing=true;return true;
    }
    const d=s.pathT*seg.length,end=shortestRouteEnd(seg.length,d);
    const prefix=routeSlice(seg,0,d),back=routeSlice(seg,d,end);
    const elapsed=time-seg.start;
    const prior=[];
    let used=0;
    for(const stop of seg.stops){
      const arrival=moveTime(seg,stop.distance)+used;
      if(arrival>=elapsed)break;
      const duration=Math.min(stop.duration,elapsed-arrival);
      prior.push({...stop,duration});used+=duration;
    }
    Object.assign(prefix,{type:'outdoor-route',label:seg.label,start:seg.start,walkStart:seg.walkStart,
      duration:Math.max(.000001,elapsed),moveDuration:Math.max(.000001,moveTime(seg,d)),
      pace:{duration:moveTime(seg,d),timeAt:v=>seg.pace.timeAt(Math.min(v,d)),distAt:v=>Math.min(d,seg.pace.distAt(v))},
      stops:prior,sniffs:seg.sniffs});
    const stops=seg.stops.filter(v=>v.kind==='crossing'&&
      (end===0?v.end<d:v.distance>d)).map(v=>end===0?
        {...v,distance:d-v.end,end:d-v.distance}:{...v,distance:v.distance-d,end:v.end-d})
      .sort((a,b)=>a.distance-b.distance);
    Object.assign(back,{type:'outdoor-route',label:'回程',stops});
    paceSegment(back);
    segments.splice(index,1,prefix,back);
    total=0;walked=0;
    for(const v of segments){
      v.start=total;total+=v.duration;v.walkStart=walked;
      if(v.type!=='lift')walked+=v.length;
    }
    playing=true;seek(time);return true;
  }
  // A point `offset` cm further along the CURRENT segment's path (clamped to its end): the camera of the way up the
  // stairs stands there and looks back at the owner and the dogs coming up towards it.
  function ahead(offset){
    const s=sample(),seg=segments[s.segment];
    if(!seg?.points?.length)return [...s.position];
    const d=Math.max(0,Math.min(seg.length,seg.length*s.pathT+offset));
    for(let i=1;i<seg.points.length;i++){
      const lo=seg.lengths[i-1],hi=seg.lengths[i];
      if(d<=hi&&hi>lo){const u=(d-lo)/(hi-lo);return mix(seg.points[i-1],seg.points[i],u);}
    }
    return [...seg.points.at(-1)];
  }
  function reset(){
    segments.splice(0,segments.length,...original.map(s=>({...s})));total=originalTotal;
    finished=false;returning=false;reverseHome=false;playing=false;seek(0);departed=leftAt===0;
  }
  return {segments,get total(){return total;},get departed(){return departed;},get elapsed(){return reverseHome?2*reverseStart-time:time;},
    get metres(){return (reverseHome?2*reverseDistance:segments.reduce((n,s)=>n+(s.type==='lift'?0:s.length),0))/100;},
    get canReturn(){return !returning&&!finished&&sample().segment<=segments.findIndex(s=>s.type==='outdoor-route');},
    seek,sample,trail,ahead,deckLift,returnHome,reset,
    play(){if(finished||time===total)reset();playing=true;},
    pause(){playing=false;},
    update(dt){
      const step=playing?Math.max(0,Math.min(dt,.1))*speed:0;
      if(reverseHome&&playing&&time<=step){
        playing=false;return seek(0);
      }
      return seek(time+(reverseHome?-step:step));
    },
    outdoorTime(worldPoint){
      const s=segments.find(v=>v.type==='outdoor-route'&&v.start<=time&&time<v.start+v.duration);
      if(!s||!toWorld)return null;
      const points=s.points.map(p=>{const [x,,z]=toWorld(...p);return [x,z];});
      const lengths=[0];
      for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
      const hit=nearestRoutePoint(points,lengths,worldPoint);
      if(!hit)return null;
      // Convert horizontal projection back to the measured 3D distance.
      let i=1;while(i<lengths.length-1&&lengths[i]<hit.at)i++;
      const u=(hit.at-lengths[i-1])/(lengths[i]-lengths[i-1]||1);
      const d=s.lengths[i-1]+u*(s.lengths[i]-s.lengths[i-1]);
      return s.start+moveTime(s,d)+(s.stops??[]).filter(v=>v.distance<d).reduce((n,v)=>n+v.duration,0);
    },
    setSpeed(v){speed=Math.max(.25,Math.min(20,Number(v)||1));},get playing(){return playing;}};
}
