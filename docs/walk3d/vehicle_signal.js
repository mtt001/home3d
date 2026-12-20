// The short game cycle has two all-red gaps. If walkers needed extra
// time, skip that vehicle phase entirely rather than give a short green.
export function vehicleCycle(){
  let blockedUntil=0,last=0;
  return (time,signal,enabled)=>{
    if(time<last||!enabled)blockedUntil=0;
    last=time;
    if(!enabled)return 'red';
    const clock=time%12;
    if(signal.green&&clock<5)blockedUntil=time-clock+5;
    if(signal.green||time<blockedUntil||clock<.6||clock>=4.4)return 'red';
    return clock<3?'green':'amber';
  };
}

// Record the ranges as the parts are built. Changing phase recolours
// only these lenses, leaving the shared tile material and other poles alone.
export function vehicleLenses(T,put,parts){
  const ranges=[];
  const count=()=>parts.reduce((n,g)=>n+g.attributes.position.count,0);
  for(const [i,phase] of ['red','amber','green'].entries()){
    const x=.94+.41*i,y=4.31;
    put(new T.CylinderGeometry(.169,.169,.066,24).rotateX(Math.PI/2),0x0e191c,x,y,.187);
    const start=count();
    put(new T.CircleGeometry(.147,24),0x182324,x,y,.222);
    const dots=count();
    for(let row=-3;row<=3;row++)for(let col=-3;col<=3;col++){
      const dx=(col+(row%2)*.5)*.041,dy=row*.0355;
      if(Math.hypot(dx,dy)<=.127)put(new T.CircleGeometry(.016,6),0x354346,x+dx,y+dy,.224);
    }
    ranges.push({phase,start,dots,end:count(),ink:new T.Color([0xff2714,0xffbc15,0x1aff81][i])});
  }
  const dark=new T.Color(0x142024),off=new T.Color(0x364142);
  let current;
  return (attribute,phase)=>{
    if(current===phase)return;
    current=phase;
    for(const {phase:key,start,dots,end,ink} of ranges){
      const on=key===phase;
      for(let j=start;j<end;j++){
        const c=on?ink:j<dots?dark:off,gain=on?(j<dots ? .72 : 3.4):1;
        attribute.setXYZ(j,c.r*gain,c.g*gain,c.b*gain);
      }
    }
    attribute.needsUpdate=true;
  };
}
