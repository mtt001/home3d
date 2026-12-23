import {createFlight} from './owner_camera.js';
import {createSightline} from './camera_occlusion.js';
import {portrait,tour} from './cinema_camera.js';
import {png,save,recorder} from './cinema_media.js';
import {lens} from './cinema_lens.js';
import {storyAt as scheduled} from './owner_life.js';

export const dayTime=t=>Math.floor((360+t*2)%1440);
export function installCinema({T,camera,controls,renderer,scene,fpv,cx,cy,resize,solar,roots,dogs,reset,available,toast}){
  const canvas=renderer.domElement,host=canvas.parentElement;
  const open=document.createElement('button');
  open.textContent='📷 攝影';
  (host.querySelector('[data-section="camera"]')||host.querySelector('.tools')).append(open);
  const ui=document.createElement('div');
  ui.id='cinema';ui.hidden=true;
  ui.innerHTML=`<style>
    body:has(#stage.cinema){overflow:hidden}
    #stage.cinema{position:fixed!important;inset:0!important;z-index:9999!important;width:100%!important;height:100dvh!important;background:#10181a;display:grid!important;place-items:center;grid-template:1fr / 1fr!important;overflow:hidden}
    #stage.cinema>:not(#view3d,#cinema){visibility:hidden!important;pointer-events:none!important}
    #stage.cinema #view3d{width:var(--film-w)!important;height:var(--film-h)!important;max-height:none!important;border-radius:0}
    #cinema{position:absolute;inset:0;pointer-events:none;color:#fff;font:500 15px system-ui;z-index:100}
    #cinema nav,#cinema output{position:absolute;left:50%;transform:translateX(-50%);background:#122326ed;padding:7px;border-radius:22px;box-shadow:0 5px 22px #0003}
    #cinema nav{bottom:max(14px,env(safe-area-inset-bottom));width:max-content;max-width:95%;display:flex;flex-wrap:wrap;justify-content:center;gap:5px;pointer-events:auto}
    #cinema output{top:14px;padding:9px 18px;text-align:center;white-space:nowrap}
    #cinema :is(button,select){appearance:auto;min-height:44px;min-width:44px;border:0;border-radius:16px;background:#ffffff17;color:white;font:inherit;padding:6px 12px;cursor:pointer}
    #cinema option{color:#111}
    #cinema button.primary{background:#ffe4ae;color:#26342e;font-weight:700}
    #cinema [hidden],#cinema.clean nav,#cinema.clean output,#cinema.busy nav>:not([data-stop]){display:none!important}
    #cinema.busy nav{background:#902f28}
    #cinema i{position:absolute;width:38px;height:38px;transform:translate(-50%,-50%);border:2px solid #ffe4ae;border-radius:50%}
    @media(max-height:650px){
      #cinema nav{flex-wrap:nowrap;justify-content:flex-start;overflow:auto;bottom:4px}
      #cinema nav>*{white-space:nowrap;flex:none}
    }
    #cinema .caption{position:absolute;bottom:14%;width:100%;text-align:center;text-shadow:0 2px 5px black;font-size:21px}
    #cinema .director{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,94vw);max-height:72vh;overflow:auto;padding:16px;background:#122326f5;border:1px solid #ffffff40;border-radius:20px;pointer-events:auto;box-shadow:0 8px 32px #0008}
    #cinema .director h2{margin:0 0 10px;font-size:20px}#cinema .director p{margin:8px 0;color:#e8ece8}
    #cinema .director .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
    #cinema .director ol{padding-left:25px;margin:10px 0}#cinema .director li{padding:5px 0}
    #cinema .director li button{margin-left:8px}
  </style>
  <output></output><i hidden></i><div class="caption"></div>
  <nav aria-label="攝影">
    <select aria-label="畫幅"><option value="4/3">4:3</option><option value="16/9">16:9</option><option value="1/1">1:1</option><option value="9/16">9:16</option></select>
    <select aria-label="色調"><option>原色</option><option>麥田</option><option>青森</option><option>夕櫻</option></select>
    <button data-focus>全清晰</button><button data-family>一家三口</button>
    <button data-photo class="primary">拍照 2×</button><button data-director>導演模式</button><button data-day>一天 120×</button>
    <button data-tour>導覽 45s</button><button data-save hidden>儲存影片</button>
    <button data-hide>淨空</button><button data-exit>離開</button><button data-stop hidden>■ 停止並保留</button>
  </nav>`;
  const panel=document.createElement('section');panel.className='director';panel.hidden=true;
  panel.innerHTML='<h2>導演模式</h2><p>安排活動、鏡位和停留時間，再依序播放。</p><div class="row"><select data-action aria-label="活動"><option value="life">生活模式</option><option value="rest">主人休息</option><option value="tv">看電視</option><option value="workout">健身</option></select><select data-shot aria-label="鏡位"><option value="current">目前鏡位</option><option value="family">一家三口</option></select><select data-dwell aria-label="停留時間"><option value="5">5 秒</option><option value="10" selected>10 秒</option><option value="20">20 秒</option></select><button data-add>加入鏡頭</button></div><ol data-list></ol><div class="row"><button data-play>播放</button><button data-pause>暫停</button><button data-replay>再播一次</button><button data-done>完成</button></div><p data-progress aria-live="polite">尚未安排鏡頭</p>';
  ui.append(panel);
  host.append(ui);
  const q=s=>ui.querySelector(s),[ratio,grade]=ui.querySelectorAll('select');
  const director=q('.director'),sequence=[];let cue=0,cueTime=0,playing=false,started=false;
  const actionNames={life:'生活模式',rest:'主人休息',tv:'看電視',workout:'健身'};
  const shotNames={current:'目前鏡位',family:'一家三口'};
  function list(){const ol=q('[data-list]');ol.replaceChildren();sequence.forEach((item,index)=>{const li=document.createElement('li');li.textContent=`${index+1}. ${actionNames[item.action]}・${shotNames[item.shot]}・${item.dwell} 秒`;
    const del=document.createElement('button');del.textContent='移除';del.setAttribute('aria-label',`移除第 ${index+1} 個鏡頭`);del.onclick=()=>{sequence.splice(index,1);if(cue>=sequence.length)cue=Math.max(0,sequence.length-1);list();};li.append(del);ol.append(li);});q('[data-progress]').textContent=sequence.length?`共 ${sequence.length} 個鏡頭`:'尚未安排鏡頭';}
  q('[data-director]').onclick=()=>{if(film||fpv.active){hint('請先結束目前活動');return;}director.hidden=false;list();};
  q('[data-add]').onclick=()=>{sequence.push({action:q('[data-action]').value,shot:q('[data-shot]').value,dwell:Number(q('[data-dwell]').value)});list();};
  q('[data-done]').onclick=()=>{playing=false;director.hidden=true;};
  function runCue(){const item=sequence[cue];if(!item)return false;if(item.action==='life')fpv.openLife();else{if(!fpv.active)fpv.setActive(true);fpv.runOwnerCommand(item.action);}if(item.shot==='family')family();q('[data-progress]').textContent=`${cue+1} / ${sequence.length}　${actionNames[item.action]}・${shotNames[item.shot]}`;return true;}
  function play(restart=false){if(!sequence.length){q('[data-progress]').textContent='請先加入鏡頭';return;}if(restart){cue=0;cueTime=0;started=false;}if(!started){if(!runCue())return;started=true;}playing=true;}
  q('[data-play]').onclick=()=>play();q('[data-replay]').onclick=()=>play(true);q('[data-pause]').onclick=()=>{playing=false;q('[data-progress]').textContent='已暫停';};
  const faded=new Map();
  const flight=createFlight(camera,controls),sight=createSightline(T,camera,undefined,faded);
  let prior,fx,focus,group,film,ready,start,shot=false,encoding=false,refresh=0,meshes=[];
  const hint=text=>q('output').textContent=text;
  const snapshot=()=>({...flight.snapshot(),fov:camera.fov,near:camera.near,enabled:controls.enabled,auto:controls.autoRotate});
  function restore(p){
    camera.position.copy(p.eye);controls.target.copy(p.aim);camera.lookAt(p.aim);
    camera.fov=p.fov;camera.near=p.near;camera.updateProjectionMatrix();
    controls.enabled=p.enabled;controls.autoRotate=p.auto;
  }
  function layout(){
    if(!prior)return;
    const [a,b]=ratio.value.split('/').map(Number);
    const k=Math.max(1,Math.floor(Math.min(host.clientWidth/a,host.clientHeight/b)));
    host.style.setProperty('--film-w',a*k+'px');host.style.setProperty('--film-h',b*k+'px');
    resize();
  }
  ratio.onchange=()=>{layout();if(group)family();};
  window.addEventListener('resize',layout);
  open.onclick=()=>{
    if(!available()||fpv.playBlocked||fpv.lensDogId){toast('請先結束目前活動');return;}
    reset();
    prior={...snapshot(),avatar:fpv.displayAvatar};
    controls.autoRotate=false;
    host.classList.add('cinema');ui.hidden=false;layout();
    fx=lens(T,renderer);
    grade.disabled=q('[data-focus]').disabled=!fx;
    q('[data-family]').hidden=q('[data-director]').hidden=q('[data-day]').hidden=q('[data-tour]').hidden=fpv.active;
    hint(fx?'拖曳取景　點一下對焦　僅存於本機':'基本相機　此裝置未啟用景深與色調');
  };
  function manual(){
    flight.cancel();group=false;sight.restore();meshes=[];refresh=0;
  }
  controls.addEventListener('start',()=>{if(prior&&!film)manual();});
  function close(){
    if(film){stop();return;}
    if(encoding)return;
    manual();fx?.dispose();fx=null;focus=null;shot=false;ready=null;playing=false;started=false;director.hidden=true;
    q('[data-save]').hidden=true;ui.hidden=true;ui.className='';
    host.classList.remove('cinema');
    if(!fpv.active)restore(prior);
    controls.autoRotate=prior.auto;
    if(fpv.displayAvatar!==prior.avatar)fpv.setDisplayAvatar(prior.avatar);
    prior=null;resize();
  }
  q('[data-exit]').onclick=close;
  q('[data-hide]').onclick=()=>ui.classList.add('clean');
  window.addEventListener('keydown',e=>{
    if(!prior)return;
    if(e.key==='Escape'){e.stopImmediatePropagation();close();}
    else if(film||['f','o','?',' '].includes(e.key.toLowerCase()))e.stopImmediatePropagation();
  },true);
  q('[data-focus]').onclick=()=>{focus=null;hint('已取消景深');};
  canvas.addEventListener('pointerdown',e=>{
    if(prior&&!film)start=e.isPrimary?[e.clientX,e.clientY]:null;
  });
  canvas.addEventListener('pointerup',e=>{
    if(!prior||film||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;
    if(ui.classList.contains('clean')){ui.classList.remove('clean');return;}
    if(!fx)return;
    const r=canvas.getBoundingClientRect(),ray=new T.Raycaster(),visible=[];
    scene.traverseVisible(o=>{if(o.isMesh&&o.material?.visible!==false&&o.material?.colorWrite!==false)visible.push(o);});
    ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},camera);
    const hit=ray.intersectObjects(visible,false)[0];
    if(!hit)return;
    focus=hit.point;hint('已對焦　點「全清晰」取消景深');
    const ring=q('i');ring.hidden=false;ring.style.left=e.clientX+'px';ring.style.top=e.clientY+'px';
    setTimeout(()=>ring.hidden=true,650);
  });
  function subjects(){
    const p=fpv.displayPoint,pack=dogs();
    if(!p||pack?.length!==2)return;
    const feet=new T.Vector3(p.x-cx,0,p.y-cy);
    return [feet.clone().setY(175),feet,...pack.map(d=>new T.Vector3(d.x-cx,32+(d.elevation||0),d.y-cy))];
  }
  function family(){
    const points=subjects();
    if(!points){hint('請先開啟雙犬活動');return;}
    fpv.setDisplayAvatar(true);focus=null;group=true;
    // Prefer an interior eye or a high cutaway over shooting through exterior walls.
    const goal=portrait(T,camera,points,eye=>{
      const x=eye.x+cx,z=eye.z+cy;
      const below=eye.y<300;
      if(below&&(x<80||x>915||z<85||z>650))return 1;
      if(below&&x<610&&points.every(p=>p.x+cx>610))return .85;
      return below?.18:0;
    });
    flight.begin(()=>goal);hint('一家三口　拖曳可微調');
  }
  q('[data-family]').onclick=family;
  q('[data-photo]').onclick=()=>{
    if(group&&(flight.moving||!fpv.avatarRoot?.visible)){hint('等待合照就位，請稍後再拍');return;}
    if(!encoding)shot=true;
  };
  q('[data-save]').onclick=()=>{if(ready)save(ready,'Home3D.'+(ready.type==='application/zip'?'zip':'webm'));};

  function begin(day){
    if(film||encoding||shot)return;
    manual();focus=null;
    const before=snapshot(),duration=day?720:45;
    if(day&&!fpv.setActive(true,{cinema:true})){hint('無法進入生活模式');return;}
    if(!day){camera.fov=68;camera.near=2;camera.updateProjectionMatrix();}
    controls.enabled=false;
    const surface=document.createElement('canvas');
    const scale=Math.min(1,1280/Math.max(canvas.width,canvas.height));
    surface.width=2*Math.round(canvas.width*scale/2);surface.height=2*Math.round(canvas.height*scale/2);
    film={day,before,duration,surface,ctx:surface.getContext('2d'),t:0,route:tour(T,cx,cy),
      writer:recorder(surface,duration,()=>stop(true))};
    ui.classList.add('busy');q('[data-stop]').hidden=false;layout();
  }
  q('[data-day]').onclick=()=>begin(true);
  q('[data-tour]').onclick=()=>begin(false);
  q('[data-stop]').onclick=()=>stop();
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&film)stop();});
  async function stop(early=false){
    if(!film)return;
    const f=film;film=null;encoding=true;
    if(f.day){fpv.replayLife(null);fpv.setActive(false);solar.replay(null);}
    restore(f.before);layout();
    ui.classList.remove('busy');q('[data-stop]').hidden=true;q('.caption').textContent='';
    hint('正在整理本機檔案…');
    try{
      ready=await f.writer.stop();
      q('[data-save]').hidden=!ready;
      q('[data-save]').textContent='儲存 '+f.writer.format;
      hint(ready?(early?'已達容量上限　可儲存片段':'完成　點儲存保留影片，離開即清除'):'未取得影格');
    }catch{hint('編碼失敗，請縮短片段');}
    finally{encoding=false;}
  }
  function tick(dt){
    if(playing){cueTime+=dt;if(cueTime>=sequence[cue].dwell){cueTime=0;cue++;if(cue>=sequence.length){playing=false;started=false;q('[data-progress]').textContent='播放完成';}else runCue();}}
    if(!film)return;
    if(film.day&&!fpv.active){stop(true);return;}
    film.t=Math.min(film.duration,film.t+dt);
    if(film.day){
      const minute=dayTime(Math.min(719.999,film.t));
      if(film.minute!==minute){
        film.minute=minute;
        const ms=(minute-480)*60000;
        solar.replay(minute);fpv.replayLife(ms);
        film.title=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')+'   '+scheduled(ms)[2];
        film.alpha=1;
      }
    }
    const sec=Math.floor(film.t);
    if(film.sec!==sec){film.sec=sec;hint(film.writer.format+'　'+sec+' / '+film.duration+' s');}
  }
  function frame(dt){
    if(film&&!film.day){
      const p=film.route(film.t);
      camera.position.copy(p.eye);camera.lookAt(p.aim);film.title=p.title;film.alpha=p.alpha;
    }
    if(group){
      flight.step(dt);camera.lookAt(controls.target);
      const points=subjects();
      if(!points){manual();return;}
      if((refresh-=dt)<=0){
        meshes=[];refresh=.35;
        for(const root of roots())root.traverseVisible(o=>{if(o.isMesh)meshes.push(o);});
      }
      const targets=points.slice(2).flatMap(p=>[p,p.clone().setY(p.y-21),
        p.clone().addScaledVector(camera.up,10),p.clone().setX(p.x-23),p.clone().setX(p.x+23)]);
      sight.update(meshes,points[1],{targets,dt});
      // Fade the final quarter of each blocker too. Only the helper's temporary copies change.
      for(const {pairs,amount} of faded.values()){
        for(const [copy,original] of pairs)copy.opacity=original.opacity*(1-amount);
      }
    }
  }
  function draw(normal){
    const capture=shot;shot=false;
    const size=renderer.getSize(new T.Vector2()),dpr=renderer.getPixelRatio();
    try{
      if(capture)renderer.setDrawingBufferSize(size.x,size.y,Math.min(2,renderer.capabilities.maxTextureSize/Math.max(size.x,size.y)));
      if(fx&&(focus||grade.selectedIndex)){
        try{fx.draw(scene,camera,focus,grade.selectedIndex);}
        catch{fx.dispose();fx=null;hint('已切換基本相機');normal();}
      }else normal();
      if(capture){
        encoding=true;
        host.dispatchEvent(new CustomEvent("home3d:cinema-shot",{detail:canvas}));
        png(canvas).then(blob=>save(blob,'Home3D.png')).catch(()=>hint('無法儲存照片')).finally(()=>encoding=false);
      }
      if(film){
        const {ctx,surface,title,alpha,t,writer,duration}=film,w=surface.width,h=surface.height;
        ctx.drawImage(canvas,0,0,w,h);
        const label=q('.caption');label.textContent=title;label.style.opacity=alpha;
        ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle='white';ctx.textAlign='center';ctx.shadowBlur=6;ctx.shadowColor='black';
        ctx.font='500 '+Math.min(w/26,h/24)+'px system-ui';ctx.fillText(title,w/2,h*.9,w*.93);ctx.restore();
        writer.tick(t);if(t>=duration)stop();
      }
    }catch(e){hint('裝置無法擷取此畫幅');if(film)stop(true);console.warn('Cinema',e);}
    finally{if(capture)renderer.setDrawingBufferSize(size.x,size.y,dpr);}
  }
  return {get active(){return !!prior;},get posing(){return !!group;},get hour(){return film?.day?Math.floor(film.minute/60):undefined;},tick,frame,draw};
}
