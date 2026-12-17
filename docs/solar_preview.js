import * as nightClock from './world/layers/night_clock.js';
import {loadHomeOrientation} from './home_orientation.js';
import {captureLight,comparisonControls} from './solar_compare.js';
import {lighting,taipei} from './solar_math.js';
import {createWeatherFeed} from './solar_weather.js';

export function installSolar({T,scene,renderer,sun,hemisphere,interiorFill,interiorLights,daylight,weather,openRoot,M,cx,cy,setShadowsEnabled}){
  const button=document.querySelector('#solarToggle'),rain=document.querySelector('#weatherRain');
  const panel=document.createElement('aside');
  panel.id='solarPanel';
  panel.style.cssText='position:fixed;z-index:1200;right:12px;top:max(65px,env(safe-area-inset-top));width:min(326px,calc(100vw - 24px));box-sizing:border-box;max-height:74dvh;overflow:auto;padding:15px;background:#fffef8f7;border:1px solid #dbd9cf;box-shadow:0 6px 32px #28344530;border-radius:18px;color:#253846;font-size:15px;line-height:1.6';
  panel.innerHTML=`<style>#solarPanel :is(button,select,input){min-height:40px;font:inherit;touch-action:manipulation}#solarPanel label{display:flex;align-items:center;justify-content:space-between;gap:8px}#solarPanel input[type=range]{width:100%;margin:0}#solarPanel small{display:block;color:#536378}#solarPanel output{font-variant-numeric:tabular-nums}</style>
    <button style="float:right" aria-label="收合採光面板">✕</button><b>☀ 採光預覽</b>　<output></output>
    <label>台北時間<input type="date" required></label>
    <input type="range" min="0" max="1439" aria-label="時間">
    <label>天候<select><option value="sunny">晴</option><option value="cloudy">多雲</option><option value="overcast">陰</option><option value="rain">雨</option></select>
    <input type="checkbox">室內燈</label>
    <small></small><small></small><button data-solar-now>回到現在</button> <button data-solar-stop>結束預覽</button>`;
  document.body.append(panel);panel.hidden=true;
  const $=s=>panel.querySelector(s),date=$('[type=date]'),time=$('[type=range]'),sky=$('select'),lamp=$('[type=checkbox]');
  let saved,feed,interval,live,reading,roof,panes=[];
  let orientation,record;
  comparisonControls(panel,
    ()=>captureLight(date.value,time.value,sky.value,lamp.checked,live?reading:record),
    value=>{
      live=false;record=value.reading;
      date.value=value.date;time.value=value.minute;sky.value=value.sky;lamp.checked=value.lamp;
      update();
    });
  const win=M.openings.find(o=>o.style==='living_street');
  // Estimate the visible sky fraction from glazing area and the room's floor area.
  const room=M.rooms.find(r=>r.name.startsWith('客廳'));
  const skyView=win&&room?Math.min(.9,Math.sqrt(Math.abs(win.x1-win.x0)*(win.top-win.sill)/(room.area*10000))):.5;
  function update(){
    if(!saved||document.hidden)return;
    const now=new Date(),clock=taipei(now);
    if(live){date.value=clock.day;time.value=clock.minute;sky.value=reading?.rain>0?'rain':reading?.cloud>80?'overcast':reading?.cloud>35?'cloudy':'sunny'}
    const hhmm=[Math.floor(time.value/60),time.value%60].map(v=>String(v).padStart(2,'0')).join(':');
    const at=live?now:new Date(date.value+'T'+hhmm+':00+08:00');
    if(!Number.isFinite(+at))return;
    const light=lighting(at,live?reading:record??sky.value,skyView,-(orientation?.northBearingDeg??0));
    const normal=orientation?.windows.find(w=>w.name===win?.name)?.normalPlan??[0,-1];
    const windowSun=light.direct>0&&normal[0]*light.vector[0]+normal[1]*light.vector[2]>0;
    const {elevation,azimuth,direct,ambient,day,vector}=light;
    sun.position.set(...vector.map(v=>v*1700));sun.intensity=direct;
    sun.color.setHex(elevation<12?0xffbf86:0xfff5e4);
    hemisphere.intensity=ambient;
    interiorFill.intensity=.05+.12*day;
    interiorLights.forEach((l,i)=>l.intensity=lamp.checked&&i<2?46000:0);
    scene.background.setHex(0x111d35).lerp(new T.Color(sky.value==='sunny'?0xd5e9fa:0xcad2dc),day);
    const wet=sky.value==='rain';
    weather.setRain(wet);rain.value=wet?'rain':'sunny';
    $('output').value=(live?'現在 ':'模擬 ')+hhmm;
    $('small').textContent='方位 '+azimuth.toFixed(1)+'°　仰角 '+elevation.toFixed(1)+'°'+(windowSun?'　朝向客廳窗':'　客廳窗無直射');
    $('small+small').textContent=!live?(record?.time?'記錄天候 '+record.time.replace('T',' '):'模擬天候'):reading?.time?'Open-Meteo　'+reading.time.replace('T',' ')+(reading.status==='cached'?'（快取）':'')+'　風速 '+reading.wind+' km/h':'示意天光　暫無即時資料';
    const detail={...light,wet,live,minute:+time.value};
    nightClock.setSolarClock?.(detail);
    window.dispatchEvent(new CustomEvent('home3d:solar',{detail}));
  }
  function stop(){
    if(!saved)return;
    clearInterval(interval);feed.dispose();
    scene.remove(roof);roof.geometry.dispose();roof.material.dispose();
    panes.forEach(m=>m.castShadow=true);panes=[];
    weather.setRain(saved.rain==='rain');rain.value=saved.rain;
    daylight.setPeriod(saved.period);
    setShadowsEnabled(saved.shadow);
    saved=null;button.setAttribute('aria-pressed','false');panel.hidden=true;
    nightClock.setSolarClock?.(null);
    window.dispatchEvent(new CustomEvent('home3d:solar',{detail:null}));
  }
  button.onclick=()=>{
    if(saved){panel.hidden=!panel.hidden;return}
    saved={period:daylight.period,rain:rain.value,shadow:renderer.shadowMap.enabled};
    button.setAttribute('aria-pressed','true');panel.hidden=false;
    live=true;record=null;lamp.checked=false;
    if(!orientation)loadHomeOrientation().then(data=>{orientation=data;update()}).catch(()=>{});
    // Shadow-only ceiling: close the cutaway to light while preserving the overview.
    roof=new T.Mesh(new T.BoxGeometry(945,4,683),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
    roof.position.set(472.5-cx,M.wallHeight+2,341.5-cy);roof.castShadow=true;roof.name='Solar ceiling';
    scene.add(roof);
    openRoot.traverse(m=>{
      if(m.castShadow&&m.material?.transparent&&m.material.opacity<=.35){panes.push(m);m.castShadow=false}
    });
    setShadowsEnabled(true);
    feed=createWeatherFeed(value=>{reading=value;if(live)update()});
    interval=setInterval(()=>{if(live)update()},60000);
  };
  $('button').onclick=()=>panel.hidden=true;
  $('[data-solar-stop]').onclick=stop;
  $('[data-solar-now]').onclick=()=>{live=true;update();feed.refresh()};
  for(const el of [time,date,sky])el.oninput=()=>{live=false;record=null;update()};
  lamp.onchange=update;
  document.addEventListener('visibilitychange',()=>{if(live)update()});
  document.querySelector('#daylightToggle').addEventListener('click',stop,true);
  window.addEventListener('home3d:daylight',stop,true);
  rain.addEventListener('change',()=>{if(saved){live=false;record=null;sky.value=rain.value;update()}});
}
