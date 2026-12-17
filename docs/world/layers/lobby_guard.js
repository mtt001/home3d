import {CORE} from '../../building_core.js';
import {modelBuilder} from '../mobility_geometry.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// HOME3D-GUARD-NPC: a seated building 管理員 behind the 管理室 counter. Plan centimetres, same frame as
// the lobby layer (group at planToWorld(0,0), scale .01). Three draw calls: body, head, desk-lamp shade.
// The figure is low-poly and generic (navy uniform shirt, no likeness, no text). It exists only while
// the camera is near the 1F core (layer region) and the viewer is on the ground floor.
export const GUARD=Object.freeze({
  hips:[134,64,-1460],            // x, height above grade, z (chair at south-facing window, +z)
  neck:54,                      // neck pivot above the hips
  window:[112,-1360],            // south-facing service window (plan x, z)
  lamp:[78,-1390],              // desk lamp on the counter (counter top = grade+99)
  nodRadius:300,                // the owner within this plan distance of the window gets a nod
  releaseRadius:420,            // hysteresis: nod re-arms after the owner leaves this radius
  floorTop:400,                 // viewer above grade+this (upper floors, overview) hides the guard
  nodSeconds:1.7,
  footprint:[[40,185],[-1490,-1370]] // x range, z range of everything the figure and its lamp occupy (inside 管理室)
});

// Pure behaviour: idle breathing, glances (monitor <-> window) and the nod. No THREE needed.
export function createGuardBrain(){
  const g=GUARD;
  const s={t:0,yaw:0,pitch:.3,nod:-1,armed:true,breath:0,nods:0};
  const smooth=(a,b,k)=>a+(b-a)*k;
  function step(dt,owner){
    dt=Math.max(0,Math.min(.1,dt));s.t+=dt;
    let near=false,ox=0,oz=0;
    if(owner&&owner.length>=2){
      ox=owner[0];oz=owner[1];
      const d=Math.hypot(ox-g.window[0],oz-g.window[1]);
      near=d<g.nodRadius;
      if(d>g.releaseRadius)s.armed=true;
      if(near&&s.armed&&s.nod<0){s.nod=0;s.armed=false;s.nods++;}
    }
    let yawT=0,pitchT;
    const cycle=s.t%10;
    if(cycle<7){pitchT=.3;yawT=-.35;}           // reading the monitor (off to the side, west end)
    else if(cycle<8.4){pitchT=-.05;yawT=.18;}  // glances up at the window
    else pitchT=.12;
    if(s.nod>=0){
      s.nod+=dt;
      const u=s.nod/g.nodSeconds;
      if(u>=1)s.nod=-1;
      else{
        // look up at the owner, nod twice, relax
        const lead=Math.min(1,u*5),tail=Math.min(1,(1-u)*5),k=Math.min(lead,tail);
        yawT=k*Math.max(-.9,Math.min(.9,Math.atan2(ox-g.hips[0],oz-g.hips[2])));
        pitchT=-.05+(u>.2&&u<.85?.22*Math.sin((u-.2)/.65*Math.PI*2):0);
      }
    }
    const k=1-Math.exp(-dt*(s.nod>=0?14:6));
    s.yaw=smooth(s.yaw,yawT,k);s.pitch=smooth(s.pitch,pitchT,k);
    s.breath=Math.sin(s.t*1.6);
    return s;
  }
  return {state:s,step};
}

function bodyGeometry(T){
  const b=modelBuilder(T),navy=0x1f2d4a,navy2=0x16213a,trou=0x23272e,skin=0xc79571,shoe=0x2b2926,metal=0x5c5c5c;
  b.box(0,24,0,18,48,38,navy);                      // torso
  for(const sd of [-1,1]){
    b.box(0,47,sd*20,12,7,10,navy2);                // shoulder
    b.box(3,30,sd*24,9,28,9,navy);                  // upper arm
    b.box(17,17,sd*24,28,8,8,navy);                 // forearm resting forward
    b.box(33,16,sd*24,9,7,8,skin);                  // hand
    b.box(22,2,sd*10,46,11,13,trou);                // thigh
    b.box(43,-24,sd*10,11,48,11,trou);              // shin
    b.box(49,-47,sd*10,22,6,12,shoe);               // shoe
  }
  b.box(0,53,0,8,7,8,skin);                         // neck
  // Desk lamp base and arm on the counter (offset from the hips; counter top = grade+99).
  const L=GUARD.lamp,lx=L[1]-GUARD.hips[2],ly=99-GUARD.hips[1],lz=GUARD.hips[0]-L[0];
  b.round(lx,ly+1.5,lz,6,7,3,metal);
  b.box(lx,ly+16,lz,1.6,28,1.6,metal);
  b.box(lx-5,ly+30,lz,12,1.6,1.6,metal,0,0,.3);
  return b.finish();
}
function headGeometry(T){
  const b=modelBuilder(T),skin=0xc79571,hair=0x2a2522;
  b.round(0,10,0,9,8,20,skin);                      // head
  b.round(-.5,17,0,9.6,9.6,8,hair);                 // hair top
  b.box(-6,11,0,5,16,19,hair);                      // hair back
  b.box(9,9,0,3,4,3,0xb98562);                      // nose
  for(const sd of [-1,1])b.box(8.4,12,sd*3.6,1.4,1.8,2.2,0x2b2220); // eyes
  return b.finish();
}

export function lobbyGuardLayer({camera,cx=0,cy=0}={}){
  return {
    id:'home-lobby-guard',animated:true,minDist:0,maxDist:22,
    region:({transform:t})=>{
      const a=t.planToWorld(10,-1610),b=t.planToWorld(300,-1360);
      return [{key:'guard',bounds:[a[0],a[1],b[0],b[1]]}];
    },
    build(context){
      const {THREE:T,transform:t}=context,g=GUARD;
      const group=new T.Group(),[x,z]=t.planToWorld(0,0);
      group.name='lobby guard';group.position.set(x,t.altitude-t.gradeCm/100,z);group.scale.setScalar(.01);
      const grade=CORE.entrance.grade,H=g.hips;
      const mat=new T.MeshLambertMaterial({vertexColors:true});
      const geoms=[bodyGeometry(T),headGeometry(T)];
      const body=new T.Mesh(geoms[0],mat),head=new T.Mesh(geoms[1],mat);
      body.name='guard body';head.name='guard head';
      body.position.set(H[0],grade+H[1],H[2]);head.position.set(H[0],grade+H[1]+g.neck,H[2]);
      // Lamp shade: its emissive follows the shared dusk fade (off in the morning).
      const lampMat=new T.MeshLambertMaterial({color:0xefe2c4,emissive:0xffb35c,emissiveIntensity:0});
      const shadeGeo=new T.BoxGeometry(14,6,12);
      const shade=new T.Mesh(shadeGeo,lampMat);shade.name='guard desk lamp';
      shade.position.set(g.lamp[0],grade+99+31,g.lamp[1]-9);shade.rotation.z=-.35;
      duskEmissive(shade,lampMat,0,2.4);
      body.rotation.y=head.rotation.y=-Math.PI/2;
      group.add(body,head,shade);
      const lamps=[planLamp(t,g.lamp[0],grade+128,g.lamp[1]-9,grade+99,1.3)];
      group.userData.unregisterLamps=registerLamps(context,lamps);
      group.userData.lamps=lamps;
      group.userData.parts={body,head,shade};
      group.userData.geoms=[...geoms,shadeGeo];group.userData.mats=[mat,lampMat];
      const brain=createGuardBrain();group.userData.brain=brain;
      const baseY=grade+H[1],headY=baseY+g.neck;
      group.userData.animate=(dt,state={})=>{
        // Viewer = the journey owner when walking, else the camera (first-person / free view), in plan cm.
        let v=state.owner;
        if(!v&&camera)v=[camera.position.x+cx,camera.position.y,camera.position.z+cy];
        const on=!v||v[1]<grade+g.floorTop;
        group.visible=on;
        if(!on)return;
        const o=v?[v[0],v[2]]:null;
        const s=brain.step(dt,o);
        body.scale.y=1+.02*s.breath;
        head.position.y=headY+.5*s.breath;
        head.rotation.set(0,s.yaw-Math.PI/2,-s.pitch);
      };
      return group;
    },
    dispose(group){
      group.userData.unregisterLamps?.();
      group.userData.geoms?.forEach(g=>g.dispose());group.userData.mats?.forEach(m=>m.dispose());
    }
  };
}
