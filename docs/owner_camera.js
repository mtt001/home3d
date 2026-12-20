import {createSightline} from './camera_occlusion.js';
// Plan coordinates are centimetres. Keep the overview boom above the cutaway
// even during a flight across rooms. Look at chest height, not the floor.
export function createFlight(camera, controls) {
  const snapshot = () => ({eye:camera.position.clone(), aim:controls.target.clone()});
  let source, elapsed, destination;
  function begin(goal, from=snapshot()) {
    source=from;
    destination=goal;
    elapsed=0;
    controls.autoRotate=false;
  }
  function step(dt) {
    if (!destination) return;
    elapsed=Math.min(1,elapsed+Math.max(0,dt)/.9);
    const t=elapsed*elapsed*(3-2*elapsed), end=destination();
    camera.position.lerpVectors(source.eye,end.eye,t);
    controls.target.lerpVectors(source.aim,end.aim,t);
    if (elapsed===1) destination=null;
  }
  return {begin,step,snapshot,cancel(){destination=null;},get moving(){return !!destination;}};
}

export function installOwnerCamera({T,host,camera,controls,fpv,cx,cy,lean,opening,dogs,roots,available,section,setSection}) {
  const flight=createFlight(camera,controls);
  const tag=document.createElement('span');
  tag.textContent='主人 ▾';
  tag.style.cssText='position:absolute;pointer-events:none;transform:translate(-50%,-100%);color:white;background:#16455cdc;border-radius:12px;padding:3px 9px;font:600 13px system-ui;z-index:3';
  tag.hidden=true;
  host.append(tag);
  let ticket=null;
  let saved=null, mode='', busy=false, last=flight.snapshot(), lastSection=section();
  const feet=new T.Vector3(), ndc=new T.Vector3();
  function subject() {
    const p=fpv.displayPoint;
    return feet.set(p.x-cx,0,p.y-cy);
  }
  function framing() {
    const aim=subject().clone();
    aim.y=91;
    const wide=mode==='wide', windowView=mode==='window';
    if (windowView) {
      // Gradually include the sash and the dogs as the owner reaches the sill.
      const pane=new T.Vector3(opening.x0+138-cx,110,opening.y0-cy);
      const blend=T.MathUtils.smoothstep(320-aim.distanceTo(pane),0,220);
      const center=pane.clone().add(aim).multiplyScalar(.5);
      for (const dog of dogs()||[]) {
        const p=new T.Vector3(dog.x-cx,42,dog.y-cy);
        if (p.distanceTo(pane)<215) center.lerp(p,.18);
      }
      aim.lerp(center,blend);
    }
    const distance=(wide?530:windowView?253:225)/Math.tan(camera.fov*Math.PI/360);
    const rise=Math.max(315-aim.y,distance*(wide?.55:.51));
    const run=Math.sqrt(Math.max(0,distance*distance-rise*rise));
    const bearing=windowView?-.34:.18;
    return {aim,eye:aim.clone().add(new T.Vector3(run*Math.sin(bearing),rise,run*Math.cos(bearing)))};
  }
  function select(next,from) {
    if (!fpv.displayAvatar) {
      document.getElementById('showAvatar').checked=true;
      fpv.setDisplayAvatar(true);
    }
    if (!saved) {
      const start=from||flight.snapshot();
      saved={eye:start.eye.clone(),aim:start.aim.clone(),section:from?lastSection:section()};
    }
    mode=next;
    flight.begin(framing,from);
  }
  function back() {
    if (!saved) return;
    mode='return';
    flight.begin(()=>saved);
  }
  // The shared dock owns pointer and keyboard input. Its camera lane can
  // interrupt a flight without cancelling an unrelated dog or workout command.
  function run(action,command) {
    const follow=action==='follow';
    if (!follow && !saved) return false;
    if (!fpv.active && !available()) return false;
    const next=follow?(mode==='close'?'wide':'close'):'return';
    command('owner-'+action,follow?'主人 → 定位跟隨':'鏡頭 → 返回鳥瞰',t=>{
      if (fpv.active) {
        if (!follow || !fpv.followOwner()) return t.fail('請先返回室內');
        return t.done();
      }
      if (!available() || (!follow && !saved)) return t.fail('目前沒有可返回的視角');
      ticket=t;
      t.stop=()=>{ticket=null;flight.cancel();mode=saved?'manual':'';};
      t.progress(follow?(next==='wide'?'拉遠跟隨':'靠近主人'):'還原鏡頭');
      if (follow) select(next);
      else back();
    },'owner-camera');
    return true;
  }
  const tracking=()=>['wide','close','window'].includes(mode);
  function manual(){ticket?.cancel();flight.cancel();mode=saved?'manual':'';}
  controls.addEventListener('start',manual);
  if (lean) lean.eyeView=false;
  const sight=createSightline(T,camera,o=>{
    for(let p=o;p;p=p.parent) if(!p.visible||p.userData?.isDog) return false;
    return true;
  });
  let refresh=0;
  const meshes=[];
  function fade(dt) {
    if (!roots) return;
    refresh-=dt;
    if (refresh<=0) {
      refresh=.25;
      meshes.length=0;
      for (const root of roots()) {
        root.traverseVisible(o=>{if(o.isMesh) meshes.push(o);});
      }
    }
    const targets=[];
    if (busy) targets.push(new T.Vector3(opening.x0+150-cx,120,opening.y0+14-cy));
    for (const dog of dogs()||[]) {
      const p=new T.Vector3(dog.x-cx,34+(dog.elevation||0),dog.y-cy);
      if (p.distanceTo(feet)<180) targets.push(p);
    }
    sight.update(meshes,feet,{dt,targets});
  }
  function reset(){manual();saved=null;mode='';tag.hidden=true;sight.restore();meshes.length=0;refresh=0;}
  function update(dt) {
    if (!available() || !fpv.displayAvatar) {
      if (ticket && !fpv.displayAvatar) {ticket.fail('無法顯示主人');ticket=null;}
      if (mode || busy || !tag.hidden || meshes.length) reset();
      busy=false;
    } else {
      if (lean?.busy && !busy) {ticket?.cancel();select('window',last);}
      if (busy && !lean?.busy && mode==='window') back();
      busy=!!lean?.busy;
      if (flight.moving) {
        flight.step(dt);
        if (!flight.moving && ticket) {ticket.done();ticket=null;}
        if (!flight.moving && mode==='return') {
          setSection(saved.section); saved=null; mode='';
        }
      } else if (tracking()) {
        const goal=framing(), alpha=1-Math.exp(-10*dt);
        camera.position.lerp(goal.eye,alpha);
        controls.target.lerp(goal.aim,alpha);
      }
    }
  }
  function project(dt) {
    if (!available()) return;
    last.eye.copy(camera.position); last.aim.copy(controls.target); lastSection=section();
    if (!fpv.displayAvatar) return;
    camera.updateMatrixWorld();
    subject(); fade(dt);
    ndc.copy(feet); ndc.y=186; ndc.project(camera);
    const hidden=ndc.z>1 || ndc.z< -1 || Math.abs(ndc.x)>1 || Math.abs(ndc.y)>1;
    if (tag.hidden!==hidden) tag.hidden=hidden;
    if (!tag.hidden) {
      tag.style.left=(50+50*ndc.x)+'%';
      tag.style.top=(50-50*ndc.y)+'%';
    }
  }
  return {run,update,project,reset,restore:sight.restore};
}
