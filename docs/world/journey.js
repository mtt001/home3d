// Journey positions use plan centimetres indoors and world metres outdoors.
// The adapter converts both to the home scene before actors are positioned.
import {CORE,coreFlights} from '../building_core.js';
import {crossingStops} from './journey_crossings.js';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
export function createJourney({route,access='lift',toScene,toWorld,ground,crossings=[],handlers={}}){
  const segments=[];
  function path(type,points,duration){
    const lengths=[0];
    for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+dist(points[i-1],points[i]));
    const length=lengths.at(-1);
    segments.push({type,points,lengths,length,duration:duration??Math.max(.3,length/135)});
  }
  const P=(x,y,z)=>[x,y,z], door=P(953,0,602), lobby=P(1080,0,297),
    bottom=P(1080,-1020,297), gate=P(-94,-1065,-1115), exit=P(-250,-1065,-1115);
  function stairs(reverse=false){
    const pts=[P(1000,-1020,212)];
    for(let f=0;f<3;f++){
      const [a,b]=coreFlights(f);
      pts.push(P(a.xStart,a.y,(a.z0+a.z1)/2),P(a.xEnd,b.y,(a.z0+a.z1)/2),
        P(1270,b.y,(a.z0+a.z1)/2),P(1270,b.y,(b.z0+b.z1)/2),
        P(b.xStart,b.y,(b.z0+b.z1)/2),P(b.xEnd,CORE.floorHeights[f+1],(b.z0+b.z1)/2),
        P(990,CORE.floorHeights[f+1],(b.z0+b.z1)/2),P(990,CORE.floorHeights[f+1],143.5),
        P(1000,CORE.floorHeights[f+1],212));
    }
    path('stairs',reverse?pts.reverse():pts);
  }
  const foyer=P(905,0,605),inside=P(920,0,602),outside=P(1000,0,602),clearEntry=P(1060,0,560);
  path('indoor-walk',[P(740,0,350),P(790,0,480),P(900,0,510),foyer]);
  path('leash-attach',[foyer,foyer],2);
  path('indoor-walk',[foyer,inside]);
  path('entry-open',[inside,inside],.8);
  path('indoor-walk',[inside,door,outside,clearEntry]);
  path('entry-close',[clearEntry,clearEntry],.8);
  if(access==='lift'){
    const call=P(1110,0,350),car=P(1240,0,297),arrival=P(1240,-1020,297);
    path('indoor-walk',[clearEntry,call]);
    path('lift-call',[call,call],3);
    path('lift-open',[call,call],.8);
    path('indoor-walk',[call,car]);
    path('lift-close',[car,car],.8);
    path('lift',[P(1240,0,297),P(1240,-1020,297)],7);
    path('lift-open',[arrival,arrival],.8);
    path('indoor-walk',[arrival,bottom]);
    // Leave room for both dogs to clear the threshold before closing.
    const clear=P(1025,-1020,230);
    path('indoor-walk',[bottom,clear]);
    path('lift-close',[clear,clear],.8);
  }else{
    path('indoor-walk',[clearEntry,outside,P(1000,0,212)]);
    stairs(true);
    path('indoor-walk',[P(1000,-1020,212),bottom]);
  }
  const court=[access==='lift'?P(1025,-1020,230):bottom,P(1080,-1020,-200),P(1080,-1065,-490),P(450,-1065,-850),
    P(190,-1065,-1280),P(100,-1065,-1190),gate];
  path('courtyard',court.slice(0,4));path('management',court.slice(3));path('gate',[gate,gate],2);path('indoor-walk',[gate,exit]);
  const outdoor=route.path3d
    ?route.path3d.map(([x,y,z])=>toScene(x,y,z))
    :route.p.map(([x,z])=>toScene(x,ground(x,z),z));
  path('outdoor-route',[exit,...outdoor,exit],route.total*100/160);
  const outdoorSegment=segments.at(-1);
  // Alternate dogs at deterministic intervals so seeking reproduces the walk.
  const intervals=[18000,22000,16500,23500],sniffs=[];
  for(let d=intervals[0],i=0;d<outdoorSegment.length-10000;i++){
    sniffs.push({distance:d,dog:i%2,duration:1.6});
    d+=intervals[(i+1)%intervals.length];
  }
  outdoorSegment.sniffs=sniffs;
  outdoorSegment.moveDuration=outdoorSegment.duration;
  outdoorSegment.stops=[
    ...sniffs.map(s=>({...s,kind:'sniff'})),
    ...crossingStops(crossings,outdoorSegment).map(s=>({...s,kind:'crossing'}))
  ].sort((a,b)=>a.distance-b.distance);
  outdoorSegment.duration+=outdoorSegment.stops.reduce((n,s)=>n+s.duration,0);
  if(route.path3d)segments.at(-1).surfaceOffsets=[
    0,...route.path3d.map(([x,y,z])=>y-ground(x,z)),0
  ];
  path('gate',[exit,gate],2);
  path('management',court.slice(3).reverse());path('courtyard',court.slice(0,4).reverse());
  path('indoor-walk',[court[0],P(1000,-1020,212)]);
  stairs();
  path('indoor-walk',[P(1000,0,212),outside]);
  path('entry-open',[outside,outside],.8);
  path('indoor-walk',[outside,door,inside,foyer]);
  path('entry-close',[foyer,foyer],.8);
  path('leash-release',[foyer,foyer],2);
  path('indoor-walk',[foyer,P(900,0,510),P(790,0,480),P(740,0,350)],4);
  const outdoorIndex=segments.findIndex(s=>s.type==='outdoor-route');
  const names={'leash-attach':'玄關扣牽繩','leash-release':'玄關解牽繩','entry-open':'開家門','entry-close':'關家門','door':'走到大門','lift-call':'按電梯按鈕','lift-open':'搭電梯','lift-close':'搭電梯','lift':'搭電梯','stairs':'走樓梯',
    courtyard:'庭院',management:'管理室前',gate:'出大門','outdoor-route':'戶外路線'};
  segments.forEach((s,i)=>{
    s.label=names[s.type]??(i===0?'客廳出發':i>outdoorIndex?'回程':'走到大門');
    if(i>=segments.length-5&&s.type==='indoor-walk')s.label='進屋';
    if(i===outdoorIndex+1)s.label='回程';
    if(i<outdoorIndex&&s.type==='indoor-walk'&&segments[i-1]?.type==='lift-open')s.label='搭電梯';
  });
  let total=0;
  let walked=0;
  for(const s of segments){
    s.start=total;total+=s.duration;s.walkStart=walked;
    if(s.type!=='lift')walked+=s.length;
  }
  let time=0,playing=false,speed=1;
  function groundOutdoor(p,segment,index,t){
    if(segment.type!=='outdoor-route'||!toWorld)return p;
    const [x,,z]=toWorld(...p);
    const offsets=segment.surfaceOffsets;
    const offset=offsets?offsets[index-1]+(offsets[index]-offsets[index-1])*t:0;
    return toScene(x,ground(x,z)+offset,z);
  }
  function sample(){
    const s=segments.find(s=>time<s.start+s.duration)??segments.at(-1);
    const t=time>=total?1:Math.max(0,Math.min(1,(time-s.start)/s.duration));
    let d=t*s.length,sniff=null,crossing=null;
    if(s.stops){
      let elapsed=Math.max(0,time-s.start);
      let waiting=null;
      for(const stop of s.stops){
        const arrival=stop.distance/s.length*s.moveDuration;
        if(elapsed<arrival)break;
        if(elapsed<arrival+stop.duration){
          waiting=stop;d=stop.distance;
          if(stop.kind==='sniff')sniff=stop;
          else crossing={signal:stop.signal,green:elapsed-arrival>=stop.duration*.65,waiting:true};
          break;
        }
        elapsed-=stop.duration;
      }
      if(!waiting)d=Math.min(s.length,elapsed/s.moveDuration*s.length);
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
      const index=segments.indexOf(s);
      const candidates=[...segments.slice(0,index+1).reverse(),...segments.slice(index+1)];
      for(const candidate of candidates){
        const pairs=candidate.points.slice(1).map((p,k)=>p.map((v,j)=>v-candidate.points[k][j]));
        const d=pairs.find(v=>Math.hypot(v[0],v[2])>.01);
        if(d){direction=d;break;}
      }
    }
    const moving=s.length>0&&s.type!=='lift'&&!sniff&&!crossing?.waiting&&time<total;
    const walkDistance=s.walkStart+(s.type==='lift'?0:d);
    const result={type:s.type,label:crossing?.waiting?'路口等燈':s.label,t,pathT:s.length?d/s.length:0,
      sniff,crossing,moving,walkDistance,position,direction,time,total,playing,segment:segments.indexOf(s)};
    handlers[s.type]?.update?.(result);
    return result;
  }
  let current=null;
  function seek(value){
    time=Math.max(0,Math.min(total,value));
    const next=segments.find(s=>time<s.start+s.duration)??segments.at(-1);
    if(next!==current){if(current)handlers[current.type]?.exit?.();current=next;handlers[next.type]?.enter?.(next);}
    if(time===total)playing=false;
    return sample();
  }
  seek(0);
  function trail(offset){
    const s=sample(), segment=segments[s.segment];
    let remaining=Math.max(0,offset),p=s.position;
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
  return {segments,total,seek,sample,trail,play(){if(time===total)seek(0);playing=true;},pause(){playing=false;},
    update(dt){return seek(time+(playing?Math.max(0,Math.min(dt,.1))*speed:0));},
    setSpeed(v){speed=Math.max(.25,Math.min(20,Number(v)||1));},get playing(){return playing;}};
}
