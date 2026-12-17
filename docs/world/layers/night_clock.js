// Taipei solar preview or the existing preset. All tiles share one set of uniforms.
import * as dusk from './dusk.js';
export const windowCoverage={value:0}, signPower={value:0};
const listeners=new Set();
let journey=null,preview=null, preset='default', current;
export function nightSchedule(period,minute){
  const evening=period==='dusk'||period==='night';
  const hour=minute/60+(minute<720?24:0);
  const late=Math.min(1,Math.max(0,(hour-21)/6));
  const coverage=evening?(0.56-0.46*late):0;
  const sign=evening?Math.min(1,Math.max(0,(24-hour)/2)):0;
  return Object.freeze({period,minute,coverage,sign,street:evening?1:0,
    lit:(building,face,floor,pane)=>(dusk.hash01?.(building,face,floor,pane)??1)<coverage});
}
function update(){
  const period=journey??preview?.period??preset;
  const minute=(journey?null:preview?.minute)??({morning:420,day:720,dusk:1080,night:1260}[period]??720);
  if(current?.period===period&&current.minute===minute)return;
  current=nightSchedule(period,minute);
  windowCoverage.value=current.coverage;
  signPower.value=current.sign;
  for(const fn of listeners)fn(current);
}
update();
export function onWindowLights(fn){
  listeners.add(fn);fn(current);return ()=>listeners.delete(fn);
}
export let solarSky=null;
export function setSolarClock(light){
  solarSky=light;
  preview=light?{minute:light.minute,period:light.elevation<-6?'night':
    light.elevation<4?(light.minute<720?'morning':'dusk'):'day'}:null;
  update();
}
export function skyPeriod(value){
  if(value!==preset){preset=value;update()}
  return current.period;
}

export function setWalkPeriod(value){journey=value;update();}
