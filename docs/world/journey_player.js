import {createJourney} from './journey.js';
import {createAvatar} from '../avatar_rig.js';
import {makeDogRig} from '../dog_rig.js';
import {createWorldLeashes,worldDogTip} from '../avatar_leashes.js';
export function installJourney({THREE:T,scene,camera,controls,world,model,cx,cy,core}){
  const bar=document.createElement('div');
  bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px;background:#e6f0e8;color:#173c32';
  bar.innerHTML='<select aria-label="散步路線"></select><select aria-label="下樓方式"><option value="lift">電梯</option><option value="stairs">樓梯</option></select><button>出發</button>';
  document.querySelector('.hikeBar').after(bar);
  const [routes,access]=bar.querySelectorAll('select'),start=bar.querySelector('button');
  const hud=document.createElement('div');
  hud.style.cssText='position:fixed;bottom:20px;left:12px;right:12px;z-index:45;background:#e6f0e8;color:#173c32;padding:10px;border-radius:12px';
  hud.hidden=true;
  hud.innerHTML='<button>暫停</button> <select aria-label="速度"><option value="1">1×</option><option value="5">5×</option><option value="20">20×</option></select> <select aria-label="鏡頭"><option value="follow">跟隨</option><option value="first">第一人稱</option><option value="wide">遠景</option></select> <input aria-label="旅程進度" type="range" min="0" max="1000" value="0" style="width:35%"> <span></span> <button>結束</button>';
  document.body.append(hud);
  const [pause,stop]=hud.querySelectorAll('button'),[speed,mode]=hud.querySelectorAll('select'),slider=hud.querySelector('input'),label=hud.querySelector('span');
  let data,journey,party,avatar,rigs,leashes,active=false,previous=null;
  fetch('./walk3d/world.json').then(r=>r.json()).then(w=>{
    data=w.routes.slice(0,2);
    data.forEach((r,i)=>routes.add(new Option(r.name,String(i))));
  }).catch(()=>{start.disabled=true;});
  function stopJourney(){
    active=false;hud.hidden=true;controls.enabled=true;
    if(party)party.visible=false;
    leashes?.hide();core?.userData.setLiftState({height:0,floor:3,open:0,moving:false});
    core?.userData.setGateOpen(1);
    if(previous){camera.position.copy(previous.p);controls.target.copy(previous.t);controls.update();}
  }
  start.onclick=async()=>{
    if(!data)return;
    await world.setEnabled(true);
    const w=world.world;if(!w)return;
    const tr=w.context.transform;
    const toScene=(x,y,z)=>tr.worldToScene(x,y,z,cx,cy);
    journey=createJourney({route:data[Number(routes.value)],access:access.value,toScene:(x,y,z)=>toScene(x,y,z),ground:w.context.ground});
    if(!party){
      party=new T.Group();scene.add(party);
      avatar=createAvatar({THREE:T,scene:party,M:model});avatar.load().catch(console.error);
      rigs=['狗-1','狗-2'].map(id=>{
        const item=model.furniture?.find(x=>x.id===id)??{id};
        const rig=makeDogRig(T,item);party.add(rig.root);return rig;
      });
      leashes=createWorldLeashes({THREE:T,scene:party});
    }
    previous={p:camera.position.clone(),t:controls.target.clone()};
    controls.enabled=false;active=true;party.visible=true;hud.hidden=false;
    document.getElementById('hikeClose').click();journey.play();pause.textContent='暫停';
  };
  pause.onclick=()=>{if(journey.playing)journey.pause();else journey.play();pause.textContent=journey.playing?'暫停':'繼續';};
  stop.onclick=stopJourney;
  slider.oninput=()=>journey?.seek(Number(slider.value)/1000*journey.total);
  speed.onchange=()=>journey?.setSpeed(speed.value);
  return {update(dt){
    if(!active)return;
    const s=journey.update(dt),[x,y,z]=s.position;
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const px=x-cx,pz=z-cy;
    avatar.update({x:px,z:pz,yaw:heading+Math.PI/2,walking:s.playing,visible:true,dt});
    avatar.root.position.y=y;
    const tips=[];
    rigs.forEach((rig,i)=>{
      const back=65+i*45,side=i?22:-22;
      rig.root.position.set(px-Math.cos(heading)*back-Math.sin(heading)*side,y,pz-Math.sin(heading)*back+Math.cos(heading)*side);
      rig.root.rotation.y=-heading;rig.update(dt,{heading,walking:s.playing});
      tips.push(worldDogTip(T,rig.root));
    });
    const hands=[-1,1].map(k=>new T.Vector3(px+Math.sin(heading)*k*22,y+100,pz-Math.cos(heading)*k*22));
    leashes.update({hands,tips});
    core?.userData.setLiftState({height:s.type==='lift'?y:0,floor:s.type==='lift'?-1:3,open:s.type==='lift-open'?1:0,moving:s.type==='lift'});
    core?.userData.setGateOpen(s.type==='gate'?Math.sin(Math.PI*s.t):1);
    const target=new T.Vector3(px,y+110,pz),dir=new T.Vector3(Math.cos(heading),0,Math.sin(heading));
    camera.position.copy(target).addScaledVector(dir,mode.value==='first'?8:mode.value==='wide'?-650:-330);
    if(mode.value!=='first')camera.position.y+=mode.value==='wide'?350:90;
    controls.target.copy(mode.value==='first'?target.clone().addScaledVector(dir,100):target);camera.lookAt(controls.target);
    slider.value=String(1000*s.time/s.total);label.textContent=s.type;
    if(!s.playing)pause.textContent='繼續';
  }};
}
