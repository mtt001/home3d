import * as seasons from './season_clock.js';
import * as nightClock from './world/layers/night_clock.js';
import {loadHomeOrientation} from './home_orientation.js';
import {captureLight,comparisonControls} from './solar_compare.js';
import {apertures,lighting,taipei} from './solar_math.js';
import {createWeatherFeed} from './solar_weather.js';

export function installSolar({T,toon,scene,renderer,sun,hemisphere,interiorFill,interiorLights,daylight,weather,openRoot,M,cx,cy,setShadowsEnabled}){
  const button=document.querySelector('#solarToggle'),rain=document.querySelector('#weatherRain');
  const panel=document.createElement('aside');
  panel.id='solarPanel';
  panel.style.cssText='position:fixed;z-index:1200;right:12px;top:max(65px,env(safe-area-inset-top));width:min(326px,calc(100vw - 24px));box-sizing:border-box;max-height:74dvh;overflow:auto;padding:15px;background:#fffef8f7;border:1px solid #dbd9cf;box-shadow:0 6px 32px #28344530;border-radius:18px;color:#253846;font-size:15px;line-height:1.6';
  panel.innerHTML=`<style>#solarPanel :is(button,select,input){min-height:44px;min-width:44px;font:inherit;touch-action:manipulation}#solarPanel label{display:flex;align-items:center;justify-content:space-between;gap:8px}#solarPanel input[type=range]{width:100%;margin:0}#solarPanel .solar-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:2px 0}
    #solarPanel .solar-row label{flex:1 0 auto;min-height:44px;justify-content:flex-start;cursor:pointer}
    #solarPanel input[type=checkbox]{min-width:22px;width:22px;height:22px;min-height:0;margin:0;accent-color:#2865bf}
    #solarPanel button,#solarPanel select{border:1px solid #ccd4db;background:white;border-radius:10px;color:inherit;padding:4px 9px}
    #solarPanel summary{min-height:44px;box-sizing:border-box}
    #solarPanel small{display:block;color:#536378}#solarPanel output{font-variant-numeric:tabular-nums}</style>
    <button style="float:right" aria-label="收合採光面板">✕</button><b>☀ 時間／季節</b>　<output></output>
    <label>台北時間<input type="date" required></label>
    <input type="range" min="0" max="1439" aria-label="時間">
    <div class="solar-row"><label>天候<select><option value="sunny">晴</option><option value="cloudy">多雲</option><option value="overcast">陰</option><option value="rain">雨</option></select>
    <label><input type="checkbox">室內燈</label></div>
    <div class="solar-row"><label>季節<select data-season><option value="spring">春</option><option value="summer">夏</option><option value="autumn">秋</option><option value="winter">冬</option></select></label>
      <button data-play>▶ 快轉一天</button></div>
    <div class="solar-row"><label><input type="checkbox" data-auto checked>日落自動開燈</label></div>
    <small></small><small></small><button data-solar-now>真實時間</button> <button data-solar-stop>結束預覽</button>`;
  document.body.append(panel);panel.hidden=true;
  const $=s=>panel.querySelector(s),date=$('[type=date]'),time=$('[type=range]'),sky=$('select'),lamp=$('[type=checkbox]');
  let saved,feed,interval,live,reading,roof,panes=[];
  let orientation,record,playback,lastSeason;
  const season=$('[data-season]'),auto=$('[data-auto]'),play=$('[data-play]'),outside=document.querySelector('#weatherSeason');
  function pause(){
    clearInterval(playback);playback=null;play.textContent='▶ 快轉一天';
  }
  function choose(){
    pause();live=false;record=null;
    date.value=date.value.slice(0,4)+'-'+String(seasons.profiles[season.value].month).padStart(2,'0')+'-15';
    update();
  }
  season.onchange=choose;
  outside.addEventListener('change',()=>{
    if(!saved)return;
    if(outside.value==='original'){lastSeason=null;return;}
    season.value=outside.value;choose();
  });
  play.onclick=()=>{
    if(playback){pause();return;}
    live=false;record=null;auto.checked=true;
    play.textContent='Ⅱ 暫停';
    let elapsed=0;
    playback=setInterval(()=>{
      if(document.hidden||document.body.classList.contains('journey-active'))return;
      time.value=(+time.value+6)%1440;elapsed+=6;
      sky.value=seasons.shower?.(date.value,+time.value)?'rain':'sunny';
      update();if(elapsed>=1440)pause();
    },100);
  };
  comparisonControls(panel,
    ()=>captureLight(date.value,time.value,sky.value,lamp.checked,live?reading:record),
    value=>{
      pause();auto.checked=false;live=false;record=value.reading;
      date.value=value.date;time.value=value.minute;sky.value=value.sky;lamp.checked=value.lamp;
      update();
    });
  const win=apertures(M).find(o=>o.style==='living_street');
  // Estimate the visible sky fraction from glazing area and the room's floor area.
  const room=M.rooms.find(r=>r.name.startsWith('客廳'));
  const skyView=win&&room?Math.min(.9,Math.sqrt(Math.abs(win.x1-win.x0)*(win.top-win.sill)/(room.area*10000))):.5;
  function update(){
    if(!saved||document.hidden||document.body.classList.contains('journey-active'))return;
    const now=new Date(),clock=taipei(now);
    if(live){date.value=clock.day;time.value=clock.minute;sky.value=reading?.rain>0?'rain':reading?.cloud>80?'overcast':reading?.cloud>35?'cloudy':'sunny'}
    const hhmm=[Math.floor(time.value/60),time.value%60].map(v=>String(v).padStart(2,'0')).join(':');
    const at=live?now:new Date(date.value+'T'+hhmm+':00+08:00');
    if(!Number.isFinite(+at))return;
    const name=seasons.seasonOf?.(date.value);
    if(name!==lastSeason){
      lastSeason=season.value=outside.value=name;
      weather.setSeason?.(name);
    }
    const light=lighting(at,live?reading:record??sky.value,skyView,-(orientation?.northBearingDeg??0),M.worldOrigin);
    const normal=[win?.nx??0,win?.nz??-1];
    const windowSun=light.direct>0&&normal[0]*light.vector[0]+normal[1]*light.vector[2]>0;
    const {elevation,azimuth,direct,ambient,day,vector}=light;
    sun.position.set(...vector.map(v=>v*1700));sun.intensity=direct;
    const warm=1-T.MathUtils.smoothstep(elevation,1,32);
    const twilight=T.MathUtils.smoothstep(elevation,-12,-4)*(1-T.MathUtils.smoothstep(elevation,-4,8));
    sun.color.setHex(0xfff5e4).lerp(new T.Color(0xff994c),warm);
    hemisphere.color.setHex(0xffffff).lerp(new T.Color(0x91b8ff),1-day);
    hemisphere.intensity=ambient+.23+.55*day;
    interiorFill.intensity=.34-.15*day;
    const power=auto.checked?seasons.lampPower?.(elevation):Number(lamp.checked);
    lamp.checked=power>0;
    interiorLights.forEach(l=>{l.color.setHex(0xffcfa0);l.intensity=power*58000;});
    const background=new T.Color(0x111d35).lerp(new T.Color(sky.value==='sunny'?0xd5e9fa:0xcad2dc),day).lerp(new T.Color(seasons.profiles[name].sky),day*.23)
      .lerp(new T.Color(0x365897),twilight*.84);
    const peach=T.MathUtils.smoothstep(elevation,-3,2)*(1-T.MathUtils.smoothstep(elevation,4,10));
    if(azimuth>180)background.lerp(new T.Color(sky.value==='sunny'?0xf4ad79:0x8799ae),peach*.65);
    const period=elevation<-5?'night':elevation<10?(azimuth<180?'morning':'dusk'):'day';
    if(toon)toon.setDaylightPeriod(period,background,azimuth>180?elevation:undefined);
    else scene.background=background;
    const wet=sky.value==='rain';
    weather.setRain(wet);rain.value=wet?'rain':'sunny';
    $('output').value=(live?'現在 ':'模擬 ')+hhmm;
    $('small').textContent='方位 '+azimuth.toFixed(1)+'°　仰角 '+elevation.toFixed(1)+'°'+(windowSun?'　朝向客廳窗':'　客廳窗無直射');
    $('small+small').textContent=!live?(record?.time?'記錄天候 '+record.time.replace('T',' '):'模擬天候'):reading?.time?'Open-Meteo　'+reading.time.replace('T',' ')+(reading.status==='cached'?'（快取）':'')+'　風速 '+reading.wind+' km/h':'示意天光　暫無即時資料';
    const detail={...light,sky:typeof sky.value==='string'?sky.value:undefined,wet,live,season:name,minute:+time.value};
    nightClock.setSolarClock?.(detail);
    window.dispatchEvent(new CustomEvent('home3d:solar',{detail}));
  }
  function stop(){
    if(!saved)return;
    pause();clearInterval(interval);feed?.dispose?.();feed=null;lastSeason=null;outside.value=saved.season;weather.setSeason?.(saved.season);
    scene.remove(roof);roof.geometry.dispose();roof.material.dispose();
    panes.forEach(m=>m.castShadow=true);panes=[];
    weather.setRain(saved.rain==='rain');rain.value=saved.rain;
    hemisphere.color.setHex(0xffffff);
    interiorLights.forEach(l=>l.color.setHex(0xffc36b));
    daylight.setPeriod(saved.period);

    saved=null;button.setAttribute('aria-pressed','false');panel.hidden=true;
    nightClock.setSolarClock?.(null);
    window.dispatchEvent(new CustomEvent('home3d:solar',{detail:null}));
  }
  function start(){
    if(saved){panel.hidden=!panel.hidden;return}
    saved={season:outside.value,period:daylight.period,rain:rain.value};
    button.setAttribute('aria-pressed','true');panel.hidden=false;
    live=true;record=null;auto.checked=true;lamp.checked=false;
    if(!orientation)loadHomeOrientation().then(data=>{orientation=data;update()}).catch(()=>{});
    // Shadow-only ceiling: close the cutaway to light while preserving the overview.
    roof=new T.Mesh(new T.BoxGeometry(945,4,683),new T.MeshBasicMaterial({colorWrite:false,depthWrite:false}));
    roof.position.set(472.5-cx,M.wallHeight+2,341.5-cy);roof.raycast=()=>{};roof.castShadow=true;roof.name='Solar ceiling';
    scene.add(roof);
    openRoot.traverse(m=>{
      if(m.castShadow&&m.material?.transparent&&m.material.opacity<=.35){panes.push(m);m.castShadow=false}
    });
    update();

    interval=setInterval(()=>{if(live)update()},60000);
  };
  start();panel.hidden=true;
  button.onclick=()=>{
    start();
    if(!panel.hidden&&!feed)feed=createWeatherFeed(value=>{reading=value;if(live)update()});
  };
  // Collapse the sheet like ✕ without resetting the chosen light or season.
  document.querySelector('#bcompare')?.addEventListener('click',()=>{panel.hidden=true});
  let walking=false;
  new MutationObserver(()=>{
    const next=document.body.classList.contains('journey-active');
    if(next||document.body.classList.contains('fpv-active'))panel.hidden=true;
    if(walking===next)return;
    walking=next;
    if(walking)nightClock.setSolarClock?.(null);else update();
  }).observe(document.body,{attributes:true,attributeFilter:['class']});
  $('button').onclick=()=>panel.hidden=true;
  $('[data-solar-stop]').onclick=stop;
  $('[data-solar-now]').onclick=()=>{pause();auto.checked=true;live=true;update();feed?.refresh?.()};
  for(const el of [time,date,sky])el.oninput=()=>{pause();live=false;record=null;update()};
  lamp.onchange=()=>{auto.checked=false;update()};auto.onchange=update;
  document.addEventListener('visibilitychange',()=>{if(live)update()});
  document.querySelector('#daylightToggle').addEventListener('click',stop,true);
  window.addEventListener('home3d:daylight',stop,true);
  rain.addEventListener('change',()=>{if(saved){pause();live=false;record=null;sky.value=rain.value;update()}});
  const command=({kind,minute})=>{
    if(!saved){start();panel.hidden=true;}
    if(kind==='time'){time.value=minute;time.oninput();}
    else {lamp.checked=kind==='on';lamp.onchange();}
  };

  let prior;
  command.replay=function(minute){
    if(minute===null){
      if(!prior)return;
      live=prior.live;time.value=prior.time;auto.checked=prior.auto;lamp.checked=prior.lamp;
      if(prior.enabled)update();else stop();
      prior=null;return;
    }
    if(!prior){
      prior={enabled:!!saved,live,time:time.value,auto:auto.checked,lamp:lamp.checked};
      if(!saved){start();panel.hidden=true;}
      pause();live=false;auto.checked=true;
    }
    time.value=minute;update();
  };
  return command;
}
