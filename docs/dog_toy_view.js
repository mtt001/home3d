import {BALL_RADIUS} from './dog_jaw.js';
import * as ToyCamera from './dog_toy_camera.js';
import * as Toys from './dog_toys.js';

// World coordinates differ from the floor plan by the centre offset and Y/Z swap.
export function install({T,host,scene,groups,cx,cy,fpv,context}){
  const director=ToyCamera.createView?.();
  const ui=document.createElement('div');
  ui.hidden=true;
  ui.style.cssText='position:absolute;left:max(12px,env(safe-area-inset-left));top:46%;transform:translateY(-50%);z-index:48;color:white;max-width:45%;font:600 14px system-ui';
  ui.innerHTML='<button>🐾 玩具</button><div hidden><button>🎾 拋球</button> <button>🪢 拔河</button><div role="status"></div></div>';
  const [toggle,ballBtn,ropeBtn]=ui.querySelectorAll('button'),panel=toggle.nextElementSibling;
  for(const b of [toggle,ballBtn,ropeBtn])b.style.cssText='border:1px solid #ffe0b890;border-radius:18px;background:#30231de3;color:white;min-height:46px;padding:0 13px;touch-action:none;font:600 16px system-ui;margin-bottom:4px';
  const hint=panel.lastElementChild;
  hint.style.cssText='padding:6px 10px;background:#271d17de;border-radius:9px;width:fit-content';
  host.append(ui);
  const v=new T.Vector3(),up=new T.Vector3(0,1,0),delta=new T.Vector3();
  let game,brain,model,palm,drag,pull=0,miss=false;
  const target=new T.Vector3(),look={x:0,y:0,z:0,playing:true};
  const cue=(id,action)=>window.dispatchEvent(new CustomEvent('home3d:dog-cue',{detail:{id,action}}));
  function build(){
    const group=new T.Group(),rope=new T.Group(),lime=new T.MeshStandardMaterial({color:0xc9e934});
    const ball=new T.Mesh(new T.SphereGeometry(BALL_RADIUS,16,12),lime);
    const seam=new T.Mesh(new T.TorusGeometry(BALL_RADIUS-.01,.11,5,32),new T.MeshBasicMaterial({color:0xfffee8}));
    seam.rotation.x=.7;ball.add(seam);
    const bands=[0xe76142,0xffdda4].map(color=>new T.MeshStandardMaterial({color}));
    const cord=new T.CylinderGeometry(1.35,1.35,1,8),knot=new T.SphereGeometry(3.7,10,8);
    for(let i=0;i<14;i++)rope.add(new T.Mesh(i<12?cord:knot,bands[i%2]));
    group.add(ball,rope);scene.add(group);
    return {group,rope,ball};
  }
  const plan=o=>{
    if(!o)return null;
    o.getWorldPosition(v);
    return {x:v.x+cx,y:v.z+cy,h:v.y};
  };
  const mouth=(id,kind)=>plan(kind==='ball'?groups.get(id)?.userData.ballSocket:groups.get(id)?.userData.fetchSocket);
  function hand(p,ball=false){
    if(fpv.toyReady&&fpv.playHand){
      // Same finger contact as the directed fetch in dog_play. The palm
      // bone origin itself lies back at the wrist.
      fpv.playHand.localToWorld(v.set(0,.24,0));
      return {x:v.x+cx,y:v.z+cy,h:v.y+(ball?BALL_RADIUS+1.2:0)};
    }
    const root=fpv.avatarRoot;
    if(root?.visible){
      if(!palm)root.traverse(o=>{if(o.isBone&&/^palm\.?r$/i.test(o.name))palm=o;});
      if(palm)return plan(palm);
    }
    return {x:p.x+24*Math.cos(p.yaw)+27*Math.sin(p.yaw),y:p.y+24*Math.sin(p.yaw)-27*Math.cos(p.yaw),h:95};
  }
  function close(){
    delete host.dataset.dogToys;
    fpv.setToyPose?.(null,null);
    game?.stop();game=null;drag=null;pull=0;panel.hidden=true;
    toggle.textContent='🐾 玩具';
    if(model)model.group.visible=false;
  }
  const switchPanel=()=>{
    if(!panel.hidden){close();return;}
    model??=build();model.group.visible=false;
    miss=false;game=Toys.game?.(brain,Math.random,cue);
    host.dataset.dogToys='open';
    panel.hidden=false;toggle.textContent='✕ 收玩具';
  };
  let touchAt=-Infinity;
  toggle.onpointerup=e=>{
    if(e.pointerType==='touch'){e.preventDefault();touchAt=performance.now();switchPanel();}
  };
  toggle.onclick=e=>{if(!e.detail||performance.now()-touchAt>600)switchPanel();};
  function launch(kind,x=0,y=0){
    if(!game||!fpv.playOwner)return;
    if(game.phase==='windup'||game.phase==='receive')return;
    const len=Math.hypot(x,y);
    const grip=fpv.toyReady?hand(fpv.playOwner,kind==='ball'):null;
    miss=!game?.start(kind,fpv.playOwner,len<7?0:Math.atan2(x,-y),len<7?.48:Math.min(1,len/155),grip);
  }
  for(const name of ['pointerdown','pointermove','pointerup','pointercancel','click'])ui.addEventListener(name,e=>e.stopPropagation());
  ballBtn.onpointerdown=e=>{
    if(drag)return;
    ballBtn.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  ballBtn.onpointermove=e=>{
    if(drag?.id===e.pointerId)hint.textContent='力道 '+Math.min(100,Math.round(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)/1.55))+'%';
  };
  ballBtn.onpointerup=e=>{
    if(drag?.id===e.pointerId){launch('ball',e.clientX-drag.x,e.clientY-drag.y);drag=null;}
    e.preventDefault?.();   // done here: no click for the first tap on faded controls (indoor_ui.js)
  };
  ballBtn.onlostpointercapture=()=>{drag=null;};
  ballBtn.onclick=e=>{if(e.detail===0)launch('ball');};
  ropeBtn.onpointerdown=e=>{
    ropeBtn.setPointerCapture(e.pointerId);pull=1;
    if(!['invite','tug'].includes(game?.phase))launch('rope');
  };
  ropeBtn.onpointercancel=ropeBtn.onlostpointercapture=()=>{pull=0;};
  ropeBtn.onpointerup=e=>{pull=0;e?.preventDefault?.();};
  ropeBtn.onclick=e=>{if(e.detail===0)launch('rope');};
  const labels={windup:'準備拋球',receive:'伸手接球',race:'追球',keep:'不給你！',return:'叼回來',drop:'鬆口',invite:'來拔河',tug:'按住拔河'};
  function tick(dt){
    const player=fpv.playOwner,current=player&&context();
    const visible=!!current&&!fpv.playBlocked&&!fpv.workoutState&&!host.dataset.fpvWorkout;
    if(ui.hidden===visible)ui.hidden=!visible;
    if(!visible||current!==brain){if(game)close();brain=current;}
    if(!game)return;
    if(game.motion&&!fpv.toyReady&&['windup','receive'].includes(game.phase))game.stop();
    const grip=hand(player,game.toy?.kind==='ball');
    game.tick(Math.min(dt,.1),player,grip,mouth,pull);
    const {phase,carrier,toy,force}=game;
    if(game.missed)miss=true;
    const motion=game.motion;
    const gesture=fpv.toyReady?Toys.gesture?.(motion,player,toy):null;
    if(gesture?.reach){
      const p=gesture.reach;
      target.set(p.x-cx,p.h,p.y-cy);
      if(gesture.phase==='give')gesture.target=target;
      else gesture.reaches=[{side:'R',target,style:'grip',weight:gesture.weight}];
    }
    // The arm solver takes world space, while avatar gaze and throw
    // direction use the floor plan. Look downrange before the release.
    if(toy){
      if(phase==='windup'){
        const yaw=player.yaw+motion.turn;
        look.x=player.x+150*Math.sin(yaw);look.y=90;look.z=player.y-150*Math.cos(yaw);
      }else{look.x=toy.x;look.y=toy.h;look.z=toy.y;}
    }
    fpv.setToyPose?.(gesture,toy?look:null,motion?.face,director);
    if(!drag){
      const text=(carrier?(carrier.endsWith('2')?'莎拉 ':'瑪吉 '):'')+
        (motion?.reach?.taken?'接回來了':labels[phase]??(miss?'前方太窄，請轉向空地':'點擊向前拋，拖曳瞄準蓄力'))+(phase==='tug'?' '+Math.round(force/26*100)+'%':'');
      if(hint.textContent!==text)hint.textContent=text;
    }
    const {ball,group,rope}=model;
    group.visible=!!toy;
    if(!toy)return;

    ball.visible=toy.kind==='ball';rope.visible=!ball.visible;
    const fade=game.visibility;
    if(ball.visible){
      ball.scale.setScalar(fade);
      ball.position.set(toy.x-cx,toy.h,toy.y-cy);
      if(!carrier){ball.rotation.z-=toy.vx*dt/BALL_RADIUS;ball.rotation.x+=toy.vy*dt/BALL_RADIUS;}
      return;
    }
    const start=game.looseEnd??grip;
    const at=(t,out)=>{
      Toys.ropePoint(start,toy,force,t,out);
      out.x-=cx;out.z-=cy;return out;
    };
    for(let i=0;i<12;i++){
      const m=rope.children[i];
      at(i/12,v);at((i+1)/12,delta).sub(v);
      m.position.copy(v).addScaledVector(delta,.5);m.scale.set(fade,delta.length()+.08,fade);
      m.quaternion.setFromUnitVectors(up,delta.normalize());
    }
    for(let i=12;i<14;i++)rope.children[i].scale.setScalar(fade);
    at(0,rope.children[12].position);at(1,rope.children[13].position);
  }
  return {tick,pose:id=>game?.carrier!==id?null:game.phase==='tug'?{tug:.45+game.force/48}:
    game.ballGrip?{ballGrip:1}:null};
}
