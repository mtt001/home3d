// 抱起／放下: he kneels, one arm under her chest and one under her rump, rises and holds her against
// him, may walk with her or sit with her on his lap, and puts her down again front paws first.
// Her body rides on his palms (read from the avatar each frame), so the contact holds by construction.
// Plan cm; dog rigs sit at (x-cx, y up, y-cy).
import {PALM_FACE} from './owner_play.js';
import {command} from './command_feedback.js';
import {quietHours} from './jrt_voice.js';

export const IDS=['狗-1','狗-2'],NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};
export const HOLD={reach:30,half:13,chest:10,stand:32,lick:6.5};
const KNEEL=1,RISE=1.2,LOWER=1.3,UP=.8,DROP=.65,FLOOR=15,BACK=22;
const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const lerp=(a,b,k)=>a+(b-a)*k;
const yawTo=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);   // fpv yaw: 0 faces -y
const fwd=yaw=>({x:Math.sin(yaw),y:-Math.cos(yaw)});

/** ctx: T, fpv, brain(), groups (id → dog rig), cx, cy, stopPlay(), free(point) → may a dog stand there. */
export function createCarry(ctx){
  const T=ctx.T,{fpv,cx,cy}=ctx;
  let phase='idle',age=0,clock=0,id='狗-1',token=null,other=null,ticket=null,halt=null,goal=null,spot=null,yaw=0;
  let lap=0,dog={x:0,y:0,z:0,heading:0,pitch:0},from=null,sofa=null,view=null,viewAt=null,bones=null,boneRoot=null,drop=null,still=0,last=null,nextLick=HOLD.lick,licking=0,broke=-Infinity,lowerAsked=false,stepped=false;
  const L=new T.Vector3(),R=new T.Vector3(),cl=new T.Vector3(),cr=new T.Vector3(),tmp=new T.Vector3(),mid=new T.Vector3(),sr=new T.Vector3(),sl=new T.Vector3();
  const hipsByRoot=new WeakMap();
  let undo=null;
  function restore(){
    if(!undo)return;
    const {torso,x,y,z,hips,values,applied}=undo;
    const reset=(obj,key,before,after)=>{if(Math.abs(obj[key]-after)<1e-8)obj[key]=before;};
    reset(torso.position,'x',x,applied[0]);reset(torso.position,'y',y,applied[1]);reset(torso.rotation,'z',z,applied[2]);
    hips.forEach((h,i)=>{if(h){const v=values[i],a=applied[3+i];reset(h.position,'y',v[0],a[0]);reset(h.position,'z',v[1],a[1]);reset(h.rotation,'z',v[2],a[2]);}});
    undo=null;
  }
  const left={side:'L',target:L,weight:0,style:'carry'},right={side:'R',target:R,weight:0,style:'carry'};
  const gesture={carrying:true,phase:'',age:0,bend:0,weight:0,hand:0,target:null,normal:null,lean:0,upright:false,reaches:[],look:{x:0,y:0},face:undefined,view:null};
  const b=()=>ctx.brain();
  // With her in his arms his body turns over a few frames (fpv.js asks), so she never swings round him.
  let shownYaw=null;
  gesture.turn=(to,dt)=>{
    const d=shownYaw===null?0:Math.atan2(Math.sin(to-shownYaw),Math.cos(to-shownYaw));
    return shownYaw=shownYaw===null?to:shownYaw+Math.sign(d)*Math.min(Math.abs(d),4*dt);
  };
  const set=p=>{phase=p;age=0;};
  // His bones, found once per avatar.
  function rig(){
    const root=fpv.avatarRoot;
    if(!root)return null;
    if(root===boneRoot&&bones)return bones;
    const got={};
    root.traverse(n=>{if(n.isBone)got[n.name.toLowerCase()]??=n;});
    if(!got.palmr||!got.upperarmr)return null;
    boneRoot=root;return bones=got;
  }
  const at=(bone,out)=>{bone.updateWorldMatrix(true,false);return bone.getWorldPosition(out);};
  // Where he is and which way his shoulders face, in plan cm.
  function body(){
    const s=rig();if(!s)return null;
    at(s.upperarmr,sr);at(s.upperarml,sl);
    let rx=sr.x-sl.x,rz=sr.z-sl.z;const n=Math.hypot(rx,rz)||1;rx/=n;rz/=n;
    at(s.torso,tmp);
    return {x:tmp.x+cx,y:tmp.z+cy,h:tmp.y,f:{x:rz,y:-rx},r:{x:rx,y:rz}};
  }
  const palm=(bone,out)=>{bone.updateWorldMatrix(true,false);return bone.localToWorld(out.set(...PALM_FACE));};

  function start(dogId,options={}){
    if(phase!=='idle'){
      if(dogId!==id)return '一次抱一隻，先把'+NAMES[id]+'放下';
      if(options.ticket&&options.ticket!==ticket)options.ticket.done?.();   // she is in his arms already
      return null;
    }
    settleDrop();
    if(!b())return '狗狗還沒準備好，請稍後再試';
    const owner=fpv.playOwner,d=b().poses.find(p=>p.id===dogId);
    if(!owner||!d||!rig())return '請先進入走動模式';
    if(b().isPlaying?.(dogId)&&b().guiding)return NAMES[dogId]+'正在帶路';
    ctx.stopPlay?.();
    (fpv.releaseOwner??fpv.stopOwner)?.call(fpv);
    id=dogId;shownYaw=null;token={mood:'watch'};other=null;ticket=options.ticket||null;view=viewAt=null;lap=0;sofa=null;
    if(!b().playGo(id,null,[],0,token))return NAMES[id]+'現在不方便';
    b().playPose(token,{state:'stand'});
    Object.assign(dog,{y:0,pitch:0,k:0});
    if(ticket)ticket.stop=()=>cancel();
    if(!aim()){set('getdown');ticket?.progress?.('等'+NAMES[id]+'下來');}
    return null;
  }
  // Where she stands now decides where he kneels. False while she is up on a seat: she gets down first.
  function aim(){
    const d=b().poses.find(p=>p.id===id);
    if(d.sofa||d.elevation>1)return false;
    const stand=standPoint(fpv.playOwner,d);
    spot={x:d.x,y:d.y};goal=stand.at;yaw=stand.yaw;
    Object.assign(dog,{x:d.x,z:d.y,heading:d.heading});
    halt=fpv.walkOwner?.(goal)||null;
    set('walk');ticket?.progress?.('走向'+NAMES[id]);
    return true;
  }
  // A place to kneel from, with her exactly in front of him; the side he is coming from first.
  function standPoint(owner,d){
    const first=Math.hypot(d.x-owner.x,d.y-owner.y)>5?yawTo(owner,d):owner.yaw;
    for(const turn of [0,.8,-.8,1.6,-1.6,2.4,-2.4,Math.PI]){
      const a=first+turn,f=fwd(a),p={x:d.x-f.x*HOLD.stand,y:d.y-f.y*HOLD.stand};
      if(ctx.free(p))return {at:p,yaw:a};
    }
    return {at:{x:d.x,y:d.y},yaw:first};
  }
  /** Put her down, at whatever stage this is. */
  function down(){
    // A new command has just broken the pickup off (「放下」 while he lifts): that is done already.
    if(phase==='idle')return clock-broke<1?null:'沒有抱著狗狗';
    lowerAsked=true;stepped=false;
    if(phase==='getdown'||phase==='walk'||phase==='face')finish('cancel','取消了');
    else if(phase==='kneel'){from={k:gesture.bend};set('abort');}
    return null;
  }
  function sit(){
    if(phase!=='held')return phase==='lap'?null:'先抱起狗狗';
    sofa=ctx.sofa?.();
    if(!sofa||!fpv.sitAt(sofa))return '走不到沙發，請走近一點';
    set('toSofa');return null;
  }
  // Another command takes over: she goes to the floor at once, and he is free.
  function cancel(reason='取消了'){
    if(phase==='idle')return;
    broke=clock;
    if(dog.y>1&&b()?.ownsMove(token)){
      const q={x:dog.x,y:dog.z},p=ctx.free(q)?q:b().playPoint(q)||q;
      drop={age:0,x:dog.x,y:dog.y,z:dog.z,to:p,token,id,heading:dog.heading};
      token=null;
    }
    finish('cancel',reason);
  }
  // A drop still under way (it needs frames, and a paused page has none) ends here before another pickup.
  function settleDrop(){
    if(!drop)return;
    const d=drop;drop=null;
    const r=ctx.groups.get(d.id);
    if(d.token&&b()?.ownsMove(d.token)){
      b().playCarry(d.token,{x:d.to.x,y:d.to.y,heading:d.heading});
      b().playEnd(d.token);
    }
    if(r){r.position.y=0;r.rotation.z=0;}
  }
  function finish(state,reason){
    restore();
    halt?.();halt=null;
    if(token&&b()){
      const r=ctx.groups.get(id);if(r&&dog.y>0){r.position.y=0;}
      if(r)r.rotation.z=0;
      b().playEnd(token);
    }
    if(other&&b())b().playEnd(other.token);
    token=other=null;phase='idle';lowerAsked=false;gesture.reaches.length=0;
    fpv.setPlayActor(null);
    const t=ticket;ticket=null;
    if(t&&t.state!=='done'){if(state==='cancel')t.cancel?.(reason);else t.done?.();}
  }
  function watcher(){
    const o=IDS.find(x=>x!==id),d=b().poses.find(p=>p.id===o);
    if(!d||b().isPlaying?.(o)||d.sofa||d.state==='rest'||quietHours())return;   // asleep or resting: left alone
    const f=fwd(yaw),p=b().playPoint({x:goal.x+f.x*8+f.y*55,y:goal.y+f.y*8-f.x*55});
    const t={};
    if(p&&b().playMove(o,p,80,t))other={id:o,token:t,sat:false};
  }
  function pickView(here){
    // From ahead of him and to one side: behind him she is hidden by his back.
    // Never from behind: furniture in between fades, his back does not. The clearest of the front ones.
    let best=null,most=-1;
    for(const turn of [.75,-.75,.25,-.25,1.25,-1.25]){
      const f=fwd(Math.atan2(here.f.x,-here.f.y)+turn),eye={x:here.x+f.x*165,y:150,z:here.y+f.y*165};
      const clear=[.35,.65,1].filter(k=>ctx.free({x:here.x+f.x*165*k,y:here.y+f.y*165*k})).length;
      if(clear>most){most=clear;best={aim:{x:here.x+here.f.x*22,y:88,z:here.y+here.f.y*22},eye};}
    }
    if(phase==='lap')best.cut=true;
    return best;
  }

  function tick(dt){
    restore();
    dt=Math.min(dt,.1);   // back from 暫停 or another app: he goes on holding her, nothing jumps
    clock+=dt;
    if(drop)fall(dt);
    if(phase==='idle')return;
    if(!b()?.ownsMove(token)){
      if(dog.y>1)drop={age:0,visual:true,id,y:dog.y};
      const r=ctx.groups.get(id);if(r)r.rotation.z=0;
      token=null;b()?.playGround?.(id);return finish('cancel','換了別的指令');
    }
    if(!fpv.active||fpv.ownerActivity||fpv.workoutState||ctx.busy?.())return cancel();
    const here=body(),owner=fpv.playOwner;
    if(!here||!owner)return cancel();
    age+=dt;
    if(other&&!other.sat&&b().ownsMove(other.token)){
      const d=b().poses.find(p=>p.id===other.id);
      if(d.playArrived){other.sat=true;b().playPose(other.token,{state:'sit',heading:Math.atan2(here.y-d.y,here.x-d.x)});}
    }
    if(phase==='getdown'){
      if(!aim()&&age>20)cancel(NAMES[id]+'下不來');
      return;
    }
    if(phase==='walk'){
      const far=Math.hypot(owner.x-goal.x,owner.y-goal.y);
      if(far<6||age>.6&&!fpv.walkPath){
        if(far>45||age>20)return cancel('走不到'+NAMES[id]+'旁邊');
        halt?.();halt=null;
        fpv.placeOwner({x:owner.x,y:owner.y,yaw});
        watcher();set('face');
      }
      return;
    }
    // Her place on the floor in front of him, and lying across him from right hand to left.
    const f=fwd(yaw),front={x:owner.x+f.x*HOLD.reach,y:owner.y+f.y*HOLD.reach};
    const broadside=Math.atan2(-here.r.y,-here.r.x);
    let k=0,bend=0,state='stand',hands=0;
    if(phase==='face'){
      const e=1-Math.exp(-dt*8);
      dog.x+=(front.x-dog.x)*e;dog.z+=(front.y-dog.z)*e;
      dog.heading+=Math.atan2(Math.sin(broadside-dog.heading),Math.cos(broadside-dog.heading))*e;
      if(age>=.6){set('kneel');ticket?.progress?.('蹲下抱'+NAMES[id]);}
    }else if(phase==='kneel'){
      bend=ramp(age/KNEEL);hands=ramp((age-.25)/.6);dog.heading=broadside;
      if(age>=KNEEL+.15){set('rise');from={x:dog.x,z:dog.z};ticket?.progress?.('抱起'+NAMES[id]);}
    }else if(phase==='abort'){
      bend=from.k*(1-ramp(age/UP));hands=bend;
      if(age>=UP)return finish('cancel','取消了');
    }else if(phase==='rise'){
      bend=1-ramp(age/RISE);hands=1;k=ramp(age/RISE);state='down';
      if(age>=RISE){set('held');still=0;nextLick=clock+2;ticket?.done?.();ticket=null;}
    }else if(phase==='held'||phase==='toSofa'){
      hands=1;k=1;state='down';
      // However he came to sit down (the menu, or a tap on a seat), she is on his lap.
      if(fpv.seated){set('lap');view=viewAt=null;}
      else if(phase==='toSofa'&&age>8)set('held');
    }else if(phase==='lap'){
      hands=1;k=1;state='down';lap=Math.min(1,lap+dt/.9);
      if(!fpv.seated&&!lowerAsked)set('standing');   // from his lap up into his arms
    }else if(phase==='standing'){
      hands=1;k=1;state='down';lap=Math.max(0,lap-dt/.6);
      if(!fpv.seated&&!fpv.ownerSettling&&age>.8){set('held');lap=0;}
    }else if(phase==='lower'){
      const u=age/LOWER;
      bend=ramp(u);hands=1;k=1-ramp(u);state=u<.72?'down':'stand';
      dog.pitch=-.3*Math.sin(Math.PI*Math.max(0,Math.min(1,(u-.25)/.75)));
      if(u>=1){dog.y=0;dog.pitch=0;dog.x=front.x;dog.z=front.y;set('release');}
    }else if(phase==='release'){
      bend=1-ramp(age/UP);hands=1-ramp(age/(UP*.6));
      if(age>=UP)return finish('idle');
    }
    if(lowerAsked&&phase==='lap'){fpv.releaseOwner();set('standing');}
    else if(lowerAsked&&phase==='toSofa'){(fpv.releaseOwner??fpv.stopOwner).call(fpv);set('held');}
    else if(lowerAsked&&phase==='held'&&!fpv.seated){
      // Only where the floor in front of him is free; else turn until it is.
      const from0=Math.atan2(here.f.x,-here.f.y);
      const turn=roomAt(owner,from0);
      if(turn!==undefined){
        halt?.();halt=null;fpv.placeOwner({x:owner.x,y:owner.y,yaw:from0+turn});yaw=from0+turn;goal={x:owner.x,y:owner.y};
        lowerAsked=false;set('lower');ticket?.progress?.('放下'+NAMES[id]);
      }else if(!stepped){
        // Hemmed in (just up from the sofa, say): he steps to the nearest place with room, then lowers.
        stepped=true;const to=clearSpot(owner);if(to)halt=fpv.walkOwner?.(to)||null;
      }else if(!fpv.walkPath){lowerAsked=false;ctx.notice?.('這裡放不下，往空地走一步');}
    }

    // His hands: under her belly, chest on his left and rump on his right.
    const carried=phase==='held'||phase==='toSofa'||phase==='standing'||phase==='rise';
    const lapK=ramp(lap);
    gesture.reaches.length=0;
    if(hands>0){
      const high=here.h+10,y=carried&&phase!=='rise'?high:lerp(FLOOR,high,k);
      // Kneeling he reaches to her; held, to a place just before his chest.
      const onFloor=phase==='kneel'||phase==='abort'||phase==='release';
      const c=onFloor?{x:dog.x,y:dog.z}:{x:lerp(front.x,here.x+here.f.x*12,k),y:lerp(front.y,here.y+here.f.y*12,k)};
      L.set(c.x-here.r.x*HOLD.half-cx,y,c.y-here.r.y*HOLD.half-cy);
      R.set(c.x+here.r.x*HOLD.half-cx,y,c.y+here.r.y*HOLD.half-cy);
      const support=ramp(k*4);
      L.addScaledVector(tmp.set(here.f.x,0,here.f.y),2*support);L.y+=11*support;
      R.addScaledVector(tmp.set(here.f.x,0,here.f.y),-2*support);R.y-=2*support;
      if(lapK>0){
        const s=rig(),p=lapPoint(s,mid);
        // lapPoint is in plan cm; the hand targets are scene cm like L and R above.
        L.lerp(tmp.set(p.x-here.r.x*HOLD.half+here.f.x*2-cx,p.y+BACK-4,p.z-here.r.y*HOLD.half+here.f.y*2-cy),lapK);
        R.lerp(tmp.set(p.x+here.r.x*HOLD.half-here.f.x*2-cx,p.y+5,p.z+here.r.y*HOLD.half-here.f.y*2-cy),lapK);
      }
      left.style=lapK>.5?'rest':'carry';left.weight=right.weight=hands;
      gesture.reaches.push(left,right);
    }
    // Her state: looking up at him, now and then a lick.
    if(state!==token.state){b().playPose(token,{state});token.state=state;}
    if(phase==='held'||phase==='lap'){
      if(clock>nextLick&&!licking){licking=clock+1.6;b().playPose(token,{act:'lick'});token.mood=null;}
      if(licking&&clock>licking){licking=0;nextLick=clock+HOLD.lick;b().playPose(token,{act:null});token.mood='watch';}
      b().playGreet?.(id,{x:here.x,y:here.y,height:here.h+38});
    }else if(licking){licking=0;b().playPose(token,{act:null});token.mood='watch';}
    dog.k=k;

    // The picture: close and from the front while he is still, his own follow view while he walks.
    const moved=last?Math.hypot(owner.x-last.x,owner.y-last.y):0;last={x:owner.x,y:owner.y};
    still=moved>.4?0:still+dt;
    if(still<.5||phase==='toSofa'||phase==='walk')view=viewAt=null;
    else if(!viewAt||Math.hypot(viewAt.x-owner.x,viewAt.y-owner.y)>30){view=pickView(here);viewAt={x:owner.x,y:owner.y};}
    gesture.view=view;
    gesture.age+=dt;gesture.bend=bend;gesture.look.x=dog.x;gesture.look.y=dog.z;
    gesture.look.height=dog.y+22;
    gesture.gazeWeight=hands;
    gesture.face=['kneel','abort','lower','release','rise'].includes(phase)?yaw:undefined;
    gesture.upright=false;
    fpv.setPlayActor({gesture});
  }
  // How far he must turn (from a0) for the floor in front of him to be free; undefined if nowhere is.
  function roomAt(o,a0){
    return [0,.8,-.8,1.6,-1.6,2.4,-2.4,Math.PI].find(a=>{const g=fwd(a0+a);return ctx.free({x:o.x+g.x*HOLD.reach,y:o.y+g.y*HOLD.reach});});
  }
  function clearSpot(o){
    for(const r of [30,60,90,130])for(let i=0;i<12;i++){
      const g=fwd(i*Math.PI/6),p={x:o.x+g.x*r,y:o.y+g.y*r};
      if(ctx.free(p)&&roomAt(p,0)!==undefined)return p;
    }
    return null;
  }
  function lapPoint(s,out){
    out.set(0,0,0);
    for(const n of ['upperlegl','upperlegr','lowerlegl','lowerlegr'])out.add(at(s[n],tmp));
    out.multiplyScalar(.25);out.y+=7;
    return {x:out.x+cx,y:out.y,z:out.z+cy};
  }
  /** After his body is posed: her own body goes where his hands are. */
  function render(){
    restore();
    if(drop){
      // Visual only: her new command moves her, this just lets her down.
      if(drop.visual){const r=ctx.groups.get(drop.id),u=ramp(drop.age/DROP);if(r){r.position.y=drop.y*(1-u*u);r.updateMatrixWorld?.(true);}return;}
      place(drop.id,drop.now);return;
    }
    if(phase==='idle'||phase==='getdown'||phase==='walk'||!token)return;
    const s=rig();if(!s)return;
    const k=dog.k||0;
    if(k>0){
      palm(s.palml,cl);palm(s.palmr,cr);
      mid.addVectors(cl,cr).multiplyScalar(.5);
      const here=body(),w=ramp(k*4),hx=mid.x+cx+((here?.f.x||0)+(here?.r.x||0))*w,
        hz=mid.z+cy+((here?.f.y||0)+(here?.r.y||0))*w,
        hy=Math.max(0,mid.y+.3-12*w+.2*Math.sin(clock*1.7)*w);
      // From the floor into his hands over the first part of the lift, and back at the end.
      dog.x=lerp(phase==='rise'?from.x:dog.x,hx,w);dog.z=lerp(phase==='rise'?from.z:dog.z,hz,w);dog.y=hy*w;
      if(here)dog.heading=Math.atan2(-here.r.y,-here.r.x);
    }else dog.y=0;
    b().playCarry?.(token,{x:dog.x,y:dog.z,heading:dog.heading});
    place(id,dog);
    // Tilt the entire articulated body after the gait solver. Keeping the root
    // level lets the next rig update solve its feet in the original frame.
    const torso=ctx.groups.get(id)?.getObjectByName('body');
    if(torso&&k>0){
      const angle=.42*ramp(k*2),pivot=21;
      torso.rotation.z+=angle;
      torso.position.x+=pivot*Math.sin(angle);
      torso.position.y+=pivot*(1-Math.cos(angle));
      const root=ctx.groups.get(id);
      let hips=hipsByRoot.get(root);
      if(!hips){
        hips=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip'].map(n=>root.getObjectByName(n));
        hipsByRoot.set(root,hips);
      }
      undo={torso,x:torso.position.x-pivot*Math.sin(angle),
        y:torso.position.y-pivot*(1-Math.cos(angle)),z:torso.rotation.z-angle,
        hips,values:hips.map(h=>h?[h.position.y,h.position.z,h.rotation.z]:null)};
      // Seat the tops of the sculpted legs within the coat while she is lifted.
      for(const [i,hip] of hips.entries())if(hip){
        const w=ramp(k*2);
        hip.position.y+=1.5*w;
        hip.position.z-=Math.sign(hip.position.z)*1.5*w;
        hip.rotation.z-=(i<2?.7:.15)*w;
      }
      undo.applied=[torso.position.x,torso.position.y,torso.rotation.z,
        ...hips.map(h=>h?[h.position.y,h.position.z,h.rotation.z]:null)];
      torso.updateWorldMatrix(true,true);
    }
    const head=ctx.groups.get(id)?.getObjectByName('head');
    if(head){
      at(head,tmp);
      gesture.look.x=tmp.x+cx;gesture.look.y=tmp.z+cy;gesture.look.height=tmp.y;
    }
  }
  function place(which,p){
    const r=ctx.groups.get(which);if(!r||!p)return;
    r.position.set(p.x-cx,p.y,p.z-cy);r.rotation.y=-p.heading;r.rotation.z=p.pitch||0;
    r.updateMatrixWorld?.(true);
  }
  // Let go of in a hurry: she drops to free floor on her own, front first.
  function fall(dt){
    const d=drop;d.age+=dt;
    if(d.visual){if(d.age>=DROP)drop=null;return;}
    const u=ramp(d.age/DROP);
    d.now={x:lerp(d.x,d.to.x,u),y:d.y*(1-u*u),z:lerp(d.z,d.to.y,u),heading:d.heading,pitch:-.25*Math.sin(Math.PI*u)};
    if(!b()?.ownsMove(d.token)){
      // Her new command moves her; she still comes down over half a second, level again.
      const r=ctx.groups.get(d.id);if(r)r.rotation.z=0;
      drop={visual:true,age:0,id:d.id,y:d.now.y};return;
    }
    b().playCarry?.(d.token,{x:d.now.x,y:d.now.z});
    if(d.age>=DROP){const r=ctx.groups.get(d.id);if(r){r.position.y=0;r.rotation.z=0;}b().playEnd(d.token);drop=null;}
  }
  return {start,down,sit,cancel,settleDrop,tick,render,
    get active(){return phase!=='idle';},get phase(){return phase;},get dog(){return phase==='idle'?null:id;},
    get at(){return dog;},contacts:()=>({left:cl,right:cr})};
}

export function installCarry({T,host,groups,cx,cy,fpv,play,brain,items,free}){
  const carry=createCarry({T,fpv,brain,groups,cx,cy,free,// Asked to pick her up: whatever game is on, his own or an earlier request, gives way at once.
    stopPlay:()=>{fpv.dropOwnPlay?.();play?.giveWay?.();play?.game?.stop();},busy:()=>!!play?.game?.phase,
    sofa:()=>items?.().find(f=>f.category==='daybed'),notice:text=>host.homeNotice?.(text)});
  function run(what,dog){
    const i=dog===1?1:0,name=NAMES[IDS[i]];
    const label=what==='hold'?'抱起'+name:what==='putdown'?'放下狗狗':'抱著坐沙發';
    return command(what==='hold'?'carry:'+i:'carry-more:'+what,label,t=>{
      if(what==='putdown'){const why=carry.down();return why?t.fail(why):t.done();}
      if(what==='lap'){const why=carry.sit();return why?t.fail(why):t.done();}
      if(!fpv.active)fpv.setActive(true,{avatar:true});
      if(!fpv.active)return t.fail('請先進入走動模式');
      let tries=0;
      const go=()=>{
        if(t.state!=='running')return;
        if((!fpv.playOwner||!brain()||!fpv.avatarRoot||!fpv.playHand)&&tries++<80)return void setTimeout(go,100);
        const why=carry.start(IDS[i],{ticket:t});
        if(why)t.fail(why);else if(dog!==0&&dog!==1)host.homeNotice?.('一次抱一隻，先抱瑪吉');
      };
      go();
    },what==='hold'?'carry':'carry-more');
  }
  return {carry,run,tick:dt=>carry.tick(dt),render:()=>carry.render()};
}
