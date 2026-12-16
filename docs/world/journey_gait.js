// Gait feed for the dog rigs (journey side only). The rig advances its leg cycle by the change of the `phase` it is given (one
// cycle per STRIDE_CM of travel, at half rate while it climbs) and scales its stride by `speed`. The journey used to give every
// dog the OWNER's walk distance and a constant speed, so a dog that caught up, waited, danced at the owner's feet or was pushed
// sideways by the avoidance moved its body without moving its feet (or the feet stepped while it stood). This feeds each dog
// its own travelled ground distance and its own ground speed.
export const STRIDE_CM=35;
export const MAX_STEP=2.8;               // rad per frame the rig can follow (it wraps a change of pi or more)
const smoothstep=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function createGaitFeed(){
  let prev=null,prevTime=0,prevY=0,acc=0,speed=0,climb=0,blend=0,vx=0,vz=0,out={phase:0,speed:0,moving:false,step:0,rate:1,heading:null,stride:STRIDE_CM};
  return {
    reset(){prev=null;speed=0;climb=0;blend=0;},
    // [x,y,z] scene cm; `time` is journey (story) time in seconds, so speeds are story speeds at any playback rate (a 20x frame of
    // normal walking is ~135 cm/s, not a jump). `cut` = the player knows this frame is a seek: no walking.
    // `playback` = the player's speed setting. Above 2x the drawn stride grows with it, so the legs never
    // cycle faster than at 2x (a 5x trot at the real 35 cm stride is a ~19 Hz blur at 60 fps). `stride` in the
    // output is the cm of travel per leg cycle; the rig widens its paw sweep to match, up to what a leg can reach.
    step(p,time,cut=false,playback=1){
      const stride=STRIDE_CM*Math.max(1,(Number(playback)||1)/2);
      const dt=time-prevTime;
      if(cut||prev===null||dt<-1e-6||dt>4){prev=[p[0],p[2]];prevTime=time;prevY=p[1];speed=0;climb=0;blend=0;vx=vz=0;out={phase:acc,speed:0,moving:false,step:0,rate:1,heading:null,stride};return out;}
      if(dt<1e-5)return out;
      const d=Math.hypot(p[0]-prev[0],p[2]-prev[1]);
      // A jump (stage cut, seek-sized hop) is not walking: no phase, no speed.
      if(d>dt*400+30){prev=[p[0],p[2]];prevTime=time;prevY=p[1];vx=vz=0;out={phase:acc,speed:0,moving:false,step:0,rate:out.rate,heading:null,stride};return out;}
      const v=d/dt,k=1-Math.exp(-dt*12);speed+=(v-speed)*k;vx+=((p[0]-prev[0])/dt-vx)*k;vz+=((p[2]-prev[1])/dt-vz)*k;
      const dy=(p[1]-prevY)/dt;climb+=((Math.abs(dy)<160?dy:0)-climb)*Math.min(1,dt*6);
      const moving=speed>8;
      blend+=((moving?smoothstep(18,32,Math.abs(climb)):0)-blend)*(1-Math.exp(-dt*5));
      const rate=1-.5*blend,step=Math.min(MAX_STEP,d/stride*Math.PI*2/rate);
      acc+=step;prev=[p[0],p[2]];prevTime=time;prevY=p[1];
      out={phase:acc,speed,moving,step,rate,stride,heading:Math.hypot(vx,vz)>20?Math.atan2(vz,vx):null};return out;
    }
  };
}
