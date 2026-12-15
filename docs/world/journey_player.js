import {createJourney} from './journey.js';
import {createJourneyMap} from './journey_map.js';
import {createAvatar} from '../avatar_rig.js';
import {makeDogRig} from '../dog_rig.js';
import {createWorldLeashes,worldDogTip} from '../avatar_leashes.js';
export function installJourney({THREE:T,scene,camera,controls,world,model,cx,cy,core,entry}){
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
  const map=createJourneyMap({model,cx,cy});
  let data,journey,party,avatar,rigs,leashes,active=false,previous=null,transform,route;
  fetch('./walk3d/world.json').then(r=>r.json()).then(w=>{
    data=w.routes.slice(0,2);
    data.forEach((r,i)=>routes.add(new Option(r.name,String(i))));
  }).catch(()=>{start.disabled=true;});
  function stopJourney(){
    active=false;hud.hidden=true;map.show(false);controls.enabled=true;
    if(party)party.visible=false;
    leashes?.hide();entry?.(0);core?.userData.setLobbyOpen(1);core?.userData.setLiftState({height:0,floor:3,open:0,moving:false});
    core?.userData.setGateOpen(1);
    if(previous){camera.position.copy(previous.p);controls.target.copy(previous.t);controls.update();}
  }
  start.onclick=async()=>{
    if(!data)return;
    await world.setEnabled(true);
    const w=world.world;if(!w)return;
    const tr=w.context.transform;transform=tr;route=data[Number(routes.value)];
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
    document.getElementById('hikeClose').click();map.show(true);journey.play();pause.textContent='暫停';
  };
  pause.onclick=()=>{if(journey.playing)journey.pause();else journey.play();pause.textContent=journey.playing?'暫停':'繼續';};
  stop.onclick=stopJourney;
  slider.oninput=()=>journey?.seek(Number(slider.value)/1000*journey.total);
  speed.onchange=()=>journey?.setSpeed(speed.value);
  return {update(dt){
    if(!active)return;
    const s=journey.update(dt),[x,y,z]=s.position;
    map.update(s,route,transform);
    const heading=Math.atan2(s.direction[2],s.direction[0])||0;
    const px=x-cx,pz=z-cy;
    const firstPerson=mode.value==='first';
    avatar.update({x:px,z:pz,yaw:heading+Math.PI/2,walking:s.playing,visible:!firstPerson,dt});
    avatar.root.position.y=y;
    const tips=[],dogPositions=[];
    rigs.forEach((rig,i)=>{
      let [dx,dy,dz]=journey.trail(55+i*48);
      // Carry the whole party with the cabin during its vertical travel.
      if(s.type==='lift'||(Math.abs(dy-y)>100&&x>1050&&Math.abs(z-297)<130)){
        dx=1200+i*65;dz=275+i*42;dy=y;
      }
      const prev=journey.trail(65+i*48);
      const angle=Math.atan2(dz-prev[2],dx-prev[0]);
      rig.root.position.set(dx-cx,dy,dz-cy);
      rig.update(dt,{heading:Number.isFinite(angle)&&Math.hypot(dz-prev[2],dx-prev[0])>.01?angle:heading,
        state:s.playing&&s.type!=='lift'?'walk':'stand',speed:56});
      tips.push(worldDogTip(T,rig.root));dogPositions.push([dx,dy,dz]);
    });
    avatar.root.updateMatrixWorld(true);
    const palms=[];
    avatar.root.traverse(o=>{if(o.isBone&&/^palm[._]?[lr]$/i.test(o.name))palms.push(o.localToWorld(new T.Vector3(0,.18,0)));});
    const hands=palms.length===2?palms:[-1,1].map(k=>new T.Vector3(px+Math.sin(heading)*k*22,y+100,pz-Math.cos(heading)*k*22));
    leashes.update({hands,tips});
    const smooth=(d,r)=>{const t=Math.max(0,Math.min(1,1-d/r));return t*t*(3-2*t);};
    const partyPositions=[s.position,...dogPositions];
    const proximity=(tx,ty,tz,r)=>Math.max(...partyPositions.map(([a,b,c])=>smooth(Math.hypot(a-tx,b-ty,c-tz),r)));
    entry?.(proximity(953,0,602,155));
    core?.userData.setLobbyOpen(proximity(1100,-1020,-340,180));
    core?.userData.setGateOpen(proximity(-94,-1065,-1115,320));
    const lift=journey.segments.find(seg=>seg.type==='lift');
    const descending=lift&&s.time>=lift.start&&s.time<lift.start+lift.duration;
    const bottom=lift&&s.time>=lift.start+lift.duration;
    const floor=bottom?0:3;
    const height=descending?y:bottom?-1020:0;
    const open=descending?0:Math.min(1,proximity(1157,height,297,125)*4);
    core?.userData.setLiftState({height,floor,open,moving:!!descending});
    const target=new T.Vector3(px,y+110,pz),dir=new T.Vector3(Math.cos(heading),0,Math.sin(heading));
    camera.position.copy(target).addScaledVector(dir,mode.value==='first'?8:mode.value==='wide'?-650:s.type==='outdoor-route'?-330:-145);
    if(mode.value!=='first')camera.position.y+=mode.value==='wide'?350:65;
    if(mode.value==='follow'&&(s.type==='lift'||s.type==='lift-open')&&x>1157){
      camera.position.set(1184-cx,y+160,322-cy);
    }
    controls.target.copy(mode.value==='first'?target.clone().addScaledVector(dir,100):target);camera.lookAt(controls.target);
    slider.value=String(1000*s.time/s.total);label.textContent=s.type;
    if(!s.playing)pause.textContent='繼續';
  }};
}
