const key='home3d.solarWeather.v2', interval=900000;
const fields=['direct_normal_irradiance','diffuse_radiation','rain','cloud_cover','wind_speed_10m'];
const url='https://api.open-meteo.com/v1/forecast?latitude=25.08&longitude=121.60&timezone=Asia%2FTaipei&current='+fields.join(',');
export function usable(v,now=Date.now()){
  const age=now-Date.parse(v?.time+'+08:00');
  return age>=-60000&&age<interval*4&&[v.dni,v.dhi,v.rain,v.wind,v.cloud].every(x=>Number.isFinite(x)&&x>=0)&&v.cloud<=100;
}
export function createWeatherFeed(onChange){
  let controller,disposed=false,latest;
  try{latest=JSON.parse(localStorage.getItem(key))}catch{}
  const backup=()=>usable(latest)?{...latest,status:'cached'}:{status:'fallback',dni:null,dhi:null,rain:0};
  async function refresh(){
    if(disposed||document.hidden)return;
    controller?.abort();
    const req=controller=new AbortController(),timer=setTimeout(()=>req.abort(),7000);
    let result;
    try{
      if(navigator.onLine===false)throw Error();
      const response=await fetch(url,{signal:req.signal,cache:'no-store'});
      if(!response.ok)throw Error();
      const {current:c}=await response.json();
      const [dni,dhi,rain,cloud,wind]=fields.map(k=>c[k]);
      const value={dni,dhi,rain,cloud,wind,time:c.time,status:'live'};
      if(!usable(value)||Date.now()-Date.parse(c.time+'+08:00')>interval*2)throw Error();
      if(req!==controller||disposed)return;
      latest=result=value;
      try{localStorage.setItem(key,JSON.stringify(value))}catch{}
    }catch{result=backup()}finally{clearTimeout(timer)}
    if(!disposed&&req===controller)onChange(result);
  }
  onChange(backup());
  refresh();
  const tick=setInterval(refresh,interval);
  window.addEventListener('online',refresh);
  document.addEventListener('visibilitychange',refresh);
  return {refresh,dispose(){
    disposed=true;controller?.abort();clearInterval(tick);
    window.removeEventListener('online',refresh);
    document.removeEventListener('visibilitychange',refresh);
  }};
}
