// Entry choreography is evaluated from time, including when the slider seeks.
const clamp=t=>Math.max(0,Math.min(1,t));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const smooth=t=>t*t*(3-2*t);
export function entryDoorAmount(sample){
  const {type,t,time}=sample;
  if(type==='entry-open')return smooth(t);
  if(type==='entry-close')return 1-smooth(t);
  // Open between the matching open and close segments, in both directions.
  const doors=sample.entryDoors;
  if(doors)return doors.some(([a,b])=>time>=a&&time<b)?1:0;
  return 0;
}
export function entryDoorIntervals(segments){
  const opens=segments.filter(s=>s.type==='entry-open'),closes=segments.filter(s=>s.type==='entry-close');
  return opens.map((s,i)=>[s.start+s.duration,closes[i].start]);
}
export function entryParty(segments,sample,homes){
  const attach=segments.find(s=>s.type==='leash-attach'),release=segments.find(s=>s.type==='leash-release');
  const first=segments[0],last=segments.at(-1),foyer=attach.points[0];
  const {time,type,t}=sample;
  const finishStart=last.start;
  return homes.map((home,i)=>{
    // Each dog has its own way through the living room: through one shared point they ran into each other.
    const sign=i?1:-1,via=[860,0,450+sign*30],near=[foyer[0]+sign*25,foyer[1],foyer[2]-55+sign*10];
    if(time<attach.start){
      const u=smooth(clamp(time/first.duration));
      const position=u<.5?mix(home,via,u*2):mix(via,near,(u-.5)*2);
      return {position,leash:0,excited:false,free:true,moving:true};
    }
    if(type==='leash-attach'){
      const u=smooth(t),angle=t*Math.PI*4;
      const position=[near[0]+Math.sin(angle)*15,near[1]+Math.abs(Math.sin(angle))*9,near[2]+Math.sin(angle)*sign*12];
      return {position,leash:clamp((t-.25)/.65),excited:true,free:true,moving:true};
    }
    if(type==='leash-release')return {position:near,leash:1-smooth(t),free:true,moving:false};
    if(time>=finishStart){
      const u=smooth(clamp((time-finishStart)/last.duration));
      const position=u<.5?mix(near,via,u*2):mix(via,home,(u-.5)*2);
      return {position,leash:0,free:true,moving:u<1};
    }
    return {leash:1,free:false};
  });
}
