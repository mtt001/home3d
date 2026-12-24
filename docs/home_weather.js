import {createStorm,flashLights} from './thunderstorm.js';
// District centre only. Never ask for geolocation or send a referrer.
const endpoint='https://api.open-meteo.com/v1/forecast?latitude=25.08&longitude=121.60&current=temperature_2m,precipitation,weather_code,cloud_cover';
const key='home3d.neihu.v1', ttl=1800000;
const clear={cloud:0,wet:false,mist:false};
export function observation(c){
  if(!c||![c.temperature_2m,c.precipitation,c.weather_code,c.cloud_cover].every(Number.isFinite)
    ||c.cloud_cover<0||c.cloud_cover>100||c.precipitation<0||Math.abs(c.temperature_2m)>70)return null;
  return {temp:Math.round(c.temperature_2m),cloud:c.cloud_cover/100,
    wet:c.precipitation>0||c.weather_code>=51,mist:[45,48].includes(c.weather_code),
    ...([95,96,99].includes(c.weather_code)?{thunder:true}:{})};
}
export function districtFeed(show){
  let saved,pending=false,timer;
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  async function refresh(){
    if(pending||document.hidden)return;
    clearTimeout(timer);
    const age=Date.now()-saved?.at;
    let reading=age>=0&&age<ttl?observation(saved.current):null;
    if(navigator.onLine===false)reading=null;
    else if(!reading){
      pending=true;
      const request=new AbortController(),limit=setTimeout(()=>request.abort(),6500);
      try{
        const res=await fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:request.signal});
        if(res.ok){
          const {current}=await res.json();
          reading=observation(current);
          if(reading){
            saved={current,at:Date.now()};
            try{localStorage.setItem(key,JSON.stringify(saved))}catch{}
          }
        }
      }catch{}finally{pending=false;clearTimeout(limit)}
    }
    show(navigator.onLine===false?clear:reading||clear);
    timer=setTimeout(refresh,reading?Math.max(1000,saved.at+ttl-Date.now()):300000);
  }
  addEventListener('online',refresh);
  addEventListener('offline',()=>show(clear));
  document.addEventListener('visibilitychange',refresh);
  refresh();
}
// Solar starts automatically. Only an explicitly simulated clock owns precipitation.
export function conditions(mode,reading,simulation){
  const manual=mode==='real'&&simulation?.live===false;
  const storm=mode==='typhoon',asked=mode==='thunder',live=mode==='real'&&!manual;
  const wet=manual?simulation.wet:live?reading.wet:storm||asked||mode==='rain';
  const mist=live?reading.mist:mode==='fog';
  const cloud=manual?0:wet?.94:mist?.78:live?reading.cloud:0;
  const thundery=storm||asked||live&&!!reading.thunder;
  return {storm,thundery,wet,mist,cloud,manual};
}
export function lunarPhase(ms){
  const cycles=(ms-Date.UTC(2000,0,6,18,14))/(29.530588853*86400000);
  return cycles-Math.floor(cycles);
}

// The normal is reconstructed on the visible lunar hemisphere. Waxing lights the right limb.
function nightMap(T,phase){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  const g=canvas.getContext('2d'),pixels=g.createImageData(192,192);
  const angle=phase*Math.PI*2;
  for(let i=0;i<192*192;i++){
    const x=(i%192-96)/55,y=(Math.floor(i/192)-96)/55,r=x*x+y*y;
    const light=x*Math.sin(angle)-Math.sqrt(Math.max(0,1-r))*Math.cos(angle);
    const k=r>1?1:.12+.88*Math.min(1,Math.max(0,light*22+.5));
    pixels.data.set([255*k,245*k,215*k+25,r<=1?255:40*Math.exp(-2*(r-1))],i*4);
  }
  g.putImageData(pixels,0,0);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;return map;
}
function nightScene(T,scene,cx,cy){
  const group=new T.Group();scene.add(group);
  const moon=new T.Sprite(new T.SpriteMaterial({map:nightMap(T,lunarPhase(Date.now())),depthWrite:false,fog:false}));
  moon.scale.setScalar(1160);group.add(moon);
  // Low-detail fallback for the apartment-only view. The streamed world owns its own buildings and traffic.
  const band=new T.Group();group.add(band);
  const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=320;
  const g=canvas.getContext('2d');
  let seed=52;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let row=0;row<2;row++)for(let x=0;x<1536;){
    const width=48+Math.floor(rand()*78),top=32+row*68+Math.floor(rand()*118);
    g.fillStyle=row?'#111d30':'#22324b';g.fillRect(x,top,width,320);
    for(let u=7;u<width-6;u+=12)for(let v=top+7;v<316;v+=15){
      g.fillStyle=rand()<.62?'#172337':rand()<.7?'#ffd598':'#acd4f1';
      g.fillRect(x+u,v,6,7);
    }
    x+=width+3;
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const city=new T.Mesh(new T.PlaneGeometry(9600,1800),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  city.position.set(780-cx,-210,-3700-cy);band.add(city);
  const lamps=new T.MeshBasicMaterial({color:0xffedbc,transparent:true,depthWrite:false});
  const halo=document.createElement('canvas');halo.width=halo.height=64;
  const brush=halo.getContext('2d'),gradient=brush.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#fff1c8');gradient.addColorStop(1,'#fff1c800');
  brush.fillStyle=gradient;brush.fillRect(0,0,64,64);
  const beam=new T.CanvasTexture(halo);
  const cars=[-1,1].map(dir=>{
    const car=new T.Group();band.add(car);
    for(const offset of [-61,61]){
      const lamp=new T.Mesh(new T.SphereGeometry(14,6,4),lamps);
      lamp.position.z=offset;car.add(lamp);
    }
    const pool=new T.Mesh(new T.PlaneGeometry(420,195),new T.MeshBasicMaterial({
      map:beam,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    pool.rotation.x=-Math.PI/2;pool.position.set(-dir*210,-82,0);car.add(pool);
    car.position.set(0,-920,-1560-cy+dir*258);
    return car;
  });
  let hour=Math.floor(Date.now()/3600000);
  return (camera,alpha,time,world,cloud)=>{
    group.visible=alpha>.002;if(!group.visible)return;
    const next=Math.floor(Date.now()/3600000);
    if(next!==hour){hour=next;moon.material.map.dispose();moon.material.map=nightMap(T,lunarPhase(Date.now()))}
    moon.position.copy(camera.position);moon.position.x+=1850;moon.position.y+=2850;moon.position.z-=14000;
    moon.material.opacity=alpha*(1-cloud*.85);
    band.visible=!world;
    lamps.opacity=city.material.opacity=alpha;
    for(const car of cars)car.children[2].material.opacity=alpha*.48;
    cars[0].position.x=(time*440%12000)-6000;
    cars[1].position.x=6000-((time*365+3400)%12000);
  };
}

// Local pane coordinates keep streaks clipped to individual moving sashes.
function glassRain(T,slider){
  const uniforms={seconds:{value:0},wet:{value:0},wind:{value:0}};
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,
    vertexShader:`varying vec2 p;
    void main(){vec4 w=modelMatrix*vec4(position,1.);p=position.xy+vec2(modelMatrix[3].y,0.);
      gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`varying vec2 p; uniform float seconds,wet,wind;
      float hash(vec2 q){return fract(sin(dot(q,vec2(41.31,19.7)))*1537.6);}
      void main(){
        vec2 q=vec2(p.x+p.y*(.08+wind*.68),p.y+seconds*155.)/vec2(5.,34.);
        vec2 line=fract(q)-.5;
        line.x+=(hash(floor(q))-.5)*.8;
        float streak=(1.-smoothstep(.0,.043,abs(line.x)))*(1.-smoothstep(.03,.31,abs(line.y)));
        float lane=floor(p.x/5.),seed=hash(vec2(lane,2.));
        float t=seconds*(1.+seed*5.)+seed*60.;
        float y=p.y+t+.8*sin(t);
        vec2 d=vec2(mod(p.x,5.)-1.-seed*3.+.16*sin(p.y*.6),mod(y+3.,26.)-3.);
        float bead=1.-smoothstep(.22,.42,length(d*vec2(1.,.64)));
        float trail=(1.-smoothstep(.01,.14,abs(d.x)))*step(0.,d.y)*(1.-smoothstep(0.,8.,d.y));
        gl_FragColor=vec4(.77,.89,1.,wet*(.28*streak+.66*bead+.21*trail));
      }`});
  const panes=[];
  for(const m of slider?.meshes||[]){
    if(!m.material.transparent||m.material.opacity>.4)continue;
    const {width,height,depth}=m.geometry.parameters;
    const sheet=new T.Mesh(new T.PlaneGeometry(width,height),mat);
    sheet.position.z=depth/2+.04;sheet.renderOrder=3;sheet.visible=false;
    m.add(sheet);panes.push(sheet);
  }
  return (time,wet,wind)=>{
    uniforms.seconds.value=time;uniforms.wet.value=wet;uniforms.wind.value=wind;
    for(const pane of panes)pane.visible=wet>.002;
  };
}
export function installHomeWeather({T,scene,camera,cx,cy,slider,balcony,weather,daylight,sun,hemisphere,openings}){
  const glass=glassRain(T,slider),night=nightScene(T,scene,cx,cy);
  const dry=balcony?.color.clone(),rough=balcony?.roughness;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const menu=document.createElement('details');
  menu.id='homeWeather';
  menu.innerHTML=`<summary aria-label="天氣 Weather"></summary>
    <div><strong>內湖天氣 Weather</strong>
    <select aria-label="天氣預覽"><option value="real">即時</option><option value="clear">晴天</option>
    <option value="rain">下雨</option><option value="thunder">雷雨</option><option value="typhoon">颱風強風</option><option value="fog">濃霧</option></select>
    <label><input type="checkbox"> 雨聲與雷聲</label>
    <small></small><a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></div>`;
  document.querySelector('header h1').after(menu);
  const select=menu.querySelector('select'),sound=menu.querySelector('input'),hud=menu.querySelector('summary');
  const old=document.getElementById('weatherRain'),solar=document.getElementById('solarToggle');
  let reading=clear,wet=false,cloud=0,mist=false,storm=false,thundery=false,simulation=null;
  function apply(){
    const mode=select.value,live=mode==='real';
    const state=conditions(mode,reading,simulation);
    ({storm,thundery,wet,mist,cloud}=state);
    if(old.dataset)old.dataset.cloud=cloud; // the walk keeps its clear-morning light for clear skies only
    if(!state.manual){
      old.value=wet?'rain':'sunny';weather.setRain(wet);
    }
    const icon=thundery?'⚡':wet?'☂':mist?'≋':cloud>.55?'☁':daylight.period==='night'?'☾':'☀';
    hud.textContent=icon+' '+(reading.temp??'—')+'°C';
    menu.querySelector('small').textContent=(live?(state.manual?'日照模擬':reading.temp==null?'無資料，晴天備援':'即時'):select.selectedOptions[0].textContent+'預覽')+'，氣溫為實況';
  }
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.open=false});
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.open=false;hud.focus()}});
  select.onchange=apply;
  old.addEventListener('change',()=>{select.value=old.value==='rain'?'rain':'clear';apply()});
  addEventListener('home3d:solar',e=>{simulation=e.detail;apply()});
  apply();districtFeed(v=>{reading=v;apply()});
  let period=daylight.period;
  let time=0,rain=0,wind=0,shade=0,fog=0,dark=0,sounds=null;
  const lightning=createStorm({reduced:()=>motion.matches,audible:()=>sound.checked&&!document.hidden,rumble:()=>sounds?.rumble?.()});
  const flash=flashLights({T,scene,openings,cx,cy});
  // 「打雷」 and 「雷停了」 (companion.js).
  addEventListener('home3d:thunder',e=>{
    select.value=e.detail?.on?'thunder':reading.thunder?'rain':'real';
    apply();if(e.detail?.on)lightning.soon();
  });
  const haze=new T.Fog(0xbac8d1,240,1900),sky=new T.Color(),grey=new T.Color(0xbac8d1),white=new T.Color(0xdde6ff);
  let priorFog,background,solarActive;
  return {
    get raining(){return wet},get audible(){return sound.checked},get thunder(){return lightning.count},
    tick(dt,audio){
      if(daylight.period!==period){period=daylight.period;apply()}
      if(!motion.matches)time+=dt;
      const k=1-Math.exp(-dt*2);
      rain+=(Number(wet)-rain)*k;wind+=(Number(storm)-wind)*k;
      shade+=(cloud-shade)*k;fog+=(Number(mist)-fog)*k;
      solarActive=solar.getAttribute('aria-pressed')==='true';
      dark+=(Number(solarActive?simulation?.elevation < -5:daylight.period==='night')-dark)*k;
      sounds=audio;lightning.tick(dt,thundery);
    },
    begin(active,world,restore){
      glass(time,active?rain:0,wind*(.84+.16*Math.sin(time*1.9)));
      night(camera,active?dark:0,time,world,shade);
      if(balcony){
        balcony.color.copy(dry).multiplyScalar(1-.48*rain);
        balcony.roughness=rough+(.19-rough)*rain;
      }
      priorFog=scene.fog;background=scene.background;
      flash(active?lightning.level:0);
      // The indoor rig lifts a rainy day a little; it needs the eased cloud cover.
      if(hemisphere.userData)hemisphere.userData.overcast=active?shade:0;
      if(!active)return;
      if(shade>.001){
        restore.push([sun,sun.intensity],[hemisphere,hemisphere.intensity]);
        sun.intensity*=1-.82*shade;hemisphere.intensity*=1-.21*shade;
      }
      if(background?.isColor&&shade>.001)
        scene.background=sky.copy(background).lerp(grey,shade*.45*(1-dark));
      if(fog>.002){
        haze.far=1900/fog;scene.fog=haze;
        if(background?.isColor)scene.background=sky.copy(background).lerp(grey,fog);
      }
      if(lightning.level>.01&&background?.isColor)
        scene.background=sky.copy(scene.background).lerp(white,.35*lightning.level);
    },
    end(){scene.fog=priorFog;scene.background=background}
  };
}
