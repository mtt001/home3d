// How fast he covers each piece of the route: by its grade, slow before the steep part begins, and easing into and out
// of every halt. Distances are cm along the path, times seconds.
export const FLAT_CM_S=165,STAIR_CM_S=55;
const SPEED_BY_GRADE=[[-.45,110],[-.3,128],[-.2,149],[-.1,165],[-.03,165],[.03,165],[.1,160],[.2,145],[.3,128],[.45,110]];
const GRADE_EASE=68;          // cm/s2: from flat to stair pace in about 1.25 s
const STOP_IN=123,STOP_OUT=170; // cm/s2: about 1.1 s to halt, 0.8 s to get going
const LOOK_CM=60,STEP_CM=40,SPAN_CM=200; // grade read over 4 m, so bumps in the terrain do not brake him
export function gradeSpeed(grade){
  const t=SPEED_BY_GRADE;
  if(grade<=t[0][0])return t[0][1];
  for(let i=1;i<t.length;i++)if(grade<=t[i][0])return t[i-1][1]+(t[i][1]-t[i-1][1])*(grade-t[i-1][0])/(t[i][0]-t[i-1][0]);
  return t.at(-1)[1];
}
// `at(d)` is the point [x,y,z] (y up) at distance d; `halts` the distances where he stands; `from` and `to` the pace
// he has to have at the two ends, where the next piece of the walk is a slower one (the stairs); `steps(point)` is
// true where steps are drawn underfoot: those are taken at the stair pace.
export function createPace(length,at,halts=[],{from=Infinity,to=Infinity,steps=null}={}){
  const knots=[];
  for(let d=0;d<length;d+=STEP_CM)knots.push(d);
  knots.push(length,...halts.filter(d=>d>=0&&d<=length));
  // Between two halts close together he still walks: a knot half way, or both ends stand still and it takes a minute.
  halts.slice().sort((a,b)=>a-b).forEach((h,i,all)=>{const mid=(h+all[i-1])/2;if(mid>0&&mid<length)knots.push(mid);});
  knots.sort((a,b)=>a-b);
  const d=knots.filter((v,i)=>!i||v-knots[i-1]>1e-6),n=d.length;
  const raw=d.map(s=>{
    const a=at(Math.max(0,s-SPAN_CM)),b=at(Math.min(length,s+SPAN_CM)),run=Math.hypot(b[0]-a[0],b[2]-a[2]),rise=b[1]-a[1];
    const pace=gradeSpeed(run>1?rise/run:Math.abs(rise)>1?1:0);
    return steps?.(at(s))?Math.min(pace,STAIR_CM_S):pace;
  });
  const v=raw.map((s,i)=>{for(let k=i+1;k<n&&d[k]-d[i]<=LOOK_CM;k++)s=Math.min(s,raw[k]);return s;});
  const ease=(rate,i,j)=>{v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*rate*Math.abs(d[i]-d[j])));};
  v[0]=Math.min(v[0],from);v[n-1]=Math.min(v[n-1],to);
  for(let i=1;i<n;i++)ease(GRADE_EASE,i,i-1);
  for(let i=n-2;i>=0;i--)ease(GRADE_EASE,i,i+1);
  for(const h of halts){const i=d.findIndex(s=>Math.abs(s-h)<=1e-6);if(i>=0)v[i]=0;}
  for(let i=1;i<n;i++)ease(STOP_OUT,i,i-1);
  for(let i=n-2;i>=0;i--)ease(STOP_IN,i,i+1);
  const t=[0];
  for(let i=1;i<n;i++)t.push(t[i-1]+2*(d[i]-d[i-1])/Math.max(1,v[i]+v[i-1]));
  // Constant acceleration between two knots, so the pace never steps.
  const find=(list,x)=>{let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(list[m]<=x)lo=m;else hi=m;}return lo;};
  return {
    duration:t[n-1],
    timeAt(s){
      if(s<=0)return 0;if(s>=length)return t[n-1];
      const i=find(d,s),u=s-d[i],h=d[i+1]-d[i],v0=v[i],v1=v[i+1],speed=Math.sqrt(Math.max(0,v0*v0+(v1*v1-v0*v0)*u/h));
      return t[i]+2*u/Math.max(1,v0+speed);
    },
    distAt(time){
      if(time<=0)return 0;if(time>=t[n-1])return length;
      const i=find(t,time),span=t[i+1]-t[i],u=time-t[i],v0=v[i],v1=v[i+1],h=d[i+1]-d[i];
      return d[i]+Math.min(h,span>0?v0*u+(v1-v0)*u*u/(2*span):h);
    }
  };
}
