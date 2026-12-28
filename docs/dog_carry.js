// 抱起／放下: he kneels, one arm under her chest and one under her rump, rises and holds her against
// him, may walk with her or sit with her on his lap, and puts her down again front paws first.
// Her body rides on his palms (read from the avatar each frame), so the contact holds by construction.
// Plan cm; dog rigs sit at (x-cx, y up, y-cy).
import {PALM_FACE} from './owner_play.js';
import {command} from './command_feedback.js';
import {quietHours} from './jrt_voice.js';

export const IDS=['狗-1','狗-2'],NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};
export const HOLD={high:2,reach:30,half:13,chest:10,stand:32,lick:6.5};
// On his lap she lies across the front of his thighs, clear of his belly (plan cm from the middle of them):
// 'ahead' towards his knees, her head turned a little that way, out past his arm. One hand on her back and one
// at her rump ([to his right, up, ahead] of her). Sitting down and getting up he leans in: she keeps
// 'clear' cm ahead of his trunk, plus 'give' of every cm his head comes further forward than 'free'.
export const LAP={ahead:12,up:-.4,turn:.12,back:[0,20,-3],side:[13,2,-12],clear:24,free:4,give:.7,settle:30};
const TURNS=[0,.8,-.8,1.6,-1.6,2.4,-2.4,Math.PI];
const KNEEL=1.15,RISE=1.4,LOWER=1.3,UP=.9,DROP=.57,FLOOR=15;
const ramp=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
const lerp=(a,b,k)=>a+(b-a)*k;
const yawTo=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);   // fpv yaw: 0 faces -y
const fwd=yaw=>({x:Math.sin(yaw),y:-Math.cos(yaw)});
// What he and she fill from the kneel to the hold, measured on the rig, from his feet:
// [back, front, half width, lowest height]. His knees and feet; her lying across with his hands outside her ends; his face.
const KNEELS=[[-36,12,20,0],[-2,54,40,0],[45,75,12,70]];
export function kneelClear(o,yaw,items=[]){
  const f=fwd(yaw);
  return !items.some(t=>{
    const low=+t.elev||0,top=low+(+t.h||0);
    if(t.category==='dog'||t.hidden===true||t.visible===false||!(t.w>0&&t.d>0)||top<24)return false;
    const c=Math.cos(t.angle||0),s=Math.sin(t.angle||0),w=t.w/2-1,d=t.d/2-1;   // 1 cm of give
    const along=Math.abs(f.x*c+f.y*s),across=Math.abs(f.y*c-f.x*s);
    return KNEELS.some(([back,front,half,h])=>{
      const mid=(back+front)/2,long=(front-back)/2,x=o.x+f.x*mid-t.x,y=o.y+f.y*mid-t.y;
      // Two turned rectangles overlap unless one of their four sides separates them.
      return h<top&&low<h+70&&
        Math.abs(x*c+y*s)<w+long*along+half*across&&Math.abs(y*c-x*s)<d+long*across+half*along&&
        Math.abs(x*f.x+y*f.y)<long+w*along+d*across&&Math.abs(y*f.x-x*f.y)<half+w*across+d*along;
    });
  });
}

// aloft: how high she is off the floor in his arms. Her soft shadow then stays on the floor, fainter and
// wider with height (indoor_light.js); up on a seat of her own it is on the seat.
const lift=(r,y)=>{r.position.y=y;(r.userData??={}).aloft=y;};

/** ctx: T, fpv, brain(), groups (id → dog rig), cx, cy, stopPlay(), free(point) → may a dog stand there, items() → furniture. */
export function createCarry(ctx){
  const T=ctx.T,{fpv,cx,cy}=ctx;
  let phase='idle',age=0,clock=0,id='狗-1',token=null,other=null,ticket=null,halt=null,goal=null,spot=null,yaw=0,asked=false;
  let lap=0,shove=0,slope=0,dog={x:0,y:0,z:0,heading:0,pitch:0},from=null,sofa=null,view=null,viewAt=null,bones=null,boneRoot=null,drop=null,still=0,last=null,nextLick=HOLD.lick,licking=0,broke=-Infinity,drawn=0,lowerAsked=false,standAsked=false,stepped=false,putYaw=null,turned=0,cut=null;
  const L=new T.Vector3(),R=new T.Vector3(),cl=new T.Vector3(),cr=new T.Vector3(),tmp=new T.Vector3(),mid=new T.Vector3(),sr=new T.Vector3(),sl=new T.Vector3();
  const filteredL=new T.Vector3(),filteredR=new T.Vector3(),delta=new T.Vector3();
  let handsPlanted=false;
  const left={side:'L',target:L,weight:0,style:'carry'},right={side:'R',target:R,weight:0,style:'carry'};
  const gesture={carrying:true,phase:'',age:0,bend:0,weight:0,hand:0,target:null,normal:null,lean:0,upright:false,reaches:[],look:{x:0,y:0},face:undefined,view:null};
  // During the stationary pickup, keep the lower sole on the floor.
  // The drawn shoes can otherwise both hover while the heading settles.
  let pickupSoles=null;
  function groundPickupTurn(){
    if(!pickupSoles){
      const mesh=fpv.avatarRoot.getObjectByName('outfit-baked');
      if(!mesh?.skeleton||!mesh.userData.parts)return;
      const soles=['l','r'].map(side=>{
        const foot=mesh.skeleton.bones.find(b=>b.name.toLowerCase()==='foot.'+side||b.name.toLowerCase()==='foot'+side);
        const part=mesh.userData.parts.find(p=>p.name==='outfit-sneaker-sole-'+side);
        if(!foot||!part)return null;
        const inverse=mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(foot)];
        const vertices=Array.from({length:part.vertexCount},(_,i)=>new T.Vector3()
          .fromBufferAttribute(mesh.geometry.attributes.position,part.vertexStart+i)
          .applyMatrix4(mesh.bindMatrix).applyMatrix4(inverse));
        return {foot,vertices};
      });
      if(soles.some(s=>!s))return;
      pickupSoles=soles;
    }
    let low=Infinity;
    for(const {foot,vertices} of pickupSoles){
      foot.updateWorldMatrix(true,false);
      const e=foot.matrixWorld.elements;
      for(const v of vertices)low=Math.min(low,e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13]);
    }
    if(low>.2&&low<2){
      fpv.avatarRoot.position.y-=low-.2;
      fpv.avatarRoot.updateMatrixWorld(true);
    }
  }
  gesture.groundTurn=()=>{if(['face','kneel','rise'].includes(phase))groundPickupTurn();};
  const b=()=>ctx.brain();
  // With her in his arms his body turns over a few frames (fpv.js asks), so she never swings round him.
  let shownYaw=null;
  gesture.turn=(to,dt)=>{
    if(phase==='face')return shownYaw=to;
    const d=shownYaw===null?0:Math.atan2(Math.sin(to-shownYaw),Math.cos(to-shownYaw));
    return shownYaw=shownYaw===null?to:shownYaw+Math.sign(d)*Math.min(Math.abs(d),Math.abs(d)*6*dt,(phase==='lower'||phase==='held'||phase==='standing'||phase==='lap'||phase==='toSofa'?1.6:4)*dt);
  };
  const set=p=>{
    phase=p;age=0;
    gesture.turningToPickup=p==='face';
    if(p==='face')fpv.setPlayActor({gesture});
  };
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
    id=dogId;shownYaw=null;shove=0;slope=0;asked=false;token={mood:'watch'};other=null;ticket=options.ticket||null;view=viewAt=null;lap=0;sofa=null;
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
    // No side of her has room: she comes a few steps to where one does, like a dog coming to him.
    if(stand.blocked&&!asked){
      asked=true;const to=openSpot(fpv.playOwner,d);
      if(to&&b().playMove(id,to,80,token)){set('come');ticket?.progress?.('等'+NAMES[id]+'過來');return true;}
    }
    spot={x:d.x,y:d.y};goal=stand.at;yaw=stand.yaw;
    Object.assign(dog,{x:d.x,z:d.y,heading:d.heading});
    halt=fpv.walkOwner?.(goal)||null;
    set('walk');ticket?.progress?.('走向'+NAMES[id]);
    return true;
  }
  // A place to kneel from, with her exactly in front of him; the side he is coming from first.
  function standPoint(owner,d){
    const first=Math.hypot(d.x-owner.x,d.y-owner.y)>5?yawTo(owner,d):owner.yaw;
    const from=turn=>{const a=first+turn,f=fwd(a);return {at:{x:d.x-f.x*HOLD.stand,y:d.y-f.y*HOLD.stand},yaw:a};};
    const turn=TURNS.find(t=>ctx.free(from(t).at));
    if(turn===undefined)return {at:{x:d.x,y:d.y},yaw:first};
    const usual=from(turn),items=ctx.items?.();
    if(kneelClear(usual.at,usual.yaw,items))return usual;
    // His face or a knee would be in the furniture: the nearest side of her where it is not.
    for(let i=1;i<16;i++){
      const p=from(turn+(i%2?.4:-.4)*Math.ceil(i/2));
      if(ctx.free(p.at)&&roomy(p.at,p.yaw,items))return p;
    }
    return {...usual,blocked:true};
  }
  // The nearest place within a short walk where one side is clear.
  function openSpot(owner,d){
    for(let r=20;r<=100;r+=10)for(let i=0;i<16;i++){
      const g=fwd(i*Math.PI/8),p=b().playPoint({x:d.x+g.x*r,y:d.y+g.y*r});
      if(p&&Math.hypot(p.x-d.x,p.y-d.y)<=100&&!standPoint(owner,p).blocked)return p;
    }
    return null;
  }
  // Clear of furniture, and his head not out over a wall.
  function roomy(o,a,items){const f=fwd(a);return kneelClear(o,a,items)&&ctx.free({x:o.x+f.x*56,y:o.y+f.y*56});}
  // 「放下」 while he lifts arrives as a new command, which has just broken the pickup off. No frame has
  // been drawn since: go on from there, so that he lowers her instead of letting her fall.
  function takeUp(){
    const c=cut;cut=null;
    if(c?.clock!==clock||!b()||!fpv.playOwner)return false;
    const t={mood:'watch'};
    if(!b().playGo(id,null,[],0,t))return false;
    b().playPose(t,{state:'stand'});
    token=t;drop=null;Object.assign(dog,c.dog);from=c.from;phase=c.phase;age=c.age;
    return true;
  }
  /** Put her down, at whatever stage this is. */
  function down(){
    // A new command has just broken the pickup off (「放下」 while he lifts): that is done already.
    if(phase==='idle'&&!takeUp())return clock-broke<1?null:'沒有抱著狗狗';
    lowerAsked=true;standAsked=false;stepped=false;
    if(['getdown','come','walk','face'].includes(phase))finish('cancel','取消了');
    else if(phase==='kneel'){from={k:gesture.bend};set('abort');}
    else if(phase==='rise'){from={x:dog.x,z:dog.z,x0:dog.x,z0:dog.z,k:dog.k,pitch:dog.pitch,u:Math.min(1,age/RISE)};set('lower');lowerAsked=false;}
    return null;
  }
  function sit(){
    if(phase!=='held')return phase==='lap'?null:'先抱起狗狗';
    sofa=ctx.sofa?.();
    if(!sofa||!fpv.sitAt(sofa))return '走不到沙發，請走近一點';
    set('toSofa');return null;
  }
  function stand(){
    if(!['lap','toSofa','standing'].includes(phase))return false;
    // Let the seated pose settle before reversing it. Otherwise the first
    // seated frame can release the chair before either shoe has planted.
    if(phase==='lap'&&lap<1){standAsked=true;lowerAsked=false;return true;}
    fpv.releaseOwner?.();
    if(phase!=='standing')set('standing');
    lowerAsked=false;
    return true;
  }
  // Another command takes over: she goes to the floor at once, and he is free.
  function cancel(reason='取消了'){
    if(phase==='idle')return;
    broke=clock;cut=phase==='kneel'||phase==='rise'?{clock,phase,age,from,dog:{...dog}}:null;
    if(dog.y>1&&b()?.ownsMove(token)){
      const q={x:dog.x,y:dog.z},p=ctx.free(q)?q:b().playPoint(q)||q;
      drop={age:0,x:dog.x,y:dog.y,z:dog.z,to:p,token,id,heading:dog.heading,now:{x:dog.x,y:dog.y,z:dog.z,heading:dog.heading,pitch:0}};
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
    if(r){lift(r,0);r.rotation.z=0;}
  }
  function finish(state,reason){
    halt?.();halt=null;
    if(token&&b()){
      const r=ctx.groups.get(id);if(r&&dog.y>0)lift(r,0);
      if(r)r.rotation.z=0;
      b().playEnd(token);
    }
    if(other&&b())b().playEnd(other.token);
    token=other=null;phase='idle';lowerAsked=false;standAsked=false;gesture.reaches.length=0;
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
    // A suspended tab can resume with the avatar in a newly evaluated pose.
    // Reacquire the palms rather than following stale world-space targets.
    if(dt>.05){handsPlanted=false;dt=1/30;}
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
    if(!lowerAsked||phase!=='held'||fpv.walkPath)putYaw=null;
    if(other&&!other.sat&&b().ownsMove(other.token)){
      const d=b().poses.find(p=>p.id===other.id);
      if(d.playArrived){other.sat=true;b().playPose(other.token,{state:'sit',heading:Math.atan2(here.y-d.y,here.x-d.x)});}
    }
    if(phase==='getdown'){
      if(!aim()&&age>20)cancel(NAMES[id]+'下不來');
      return;
    }
    if(phase==='come'){
      const d=b().poses.find(p=>p.id===id);
      if(age>.2&&d.playArrived||age>4){b().playCarry(token,{x:d.x,y:d.y});b().playPose(token,{state:'stand'});aim();}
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
      const drawn=Number.isFinite(fpv.drawnHeading)?fpv.drawnHeading:owner.yaw;
      if(age>=.6&&(Math.abs(Math.atan2(Math.sin(yaw-drawn),Math.cos(yaw-drawn)))<=5*Math.PI/180||age>=2)){set('kneel');ticket?.progress?.('蹲下抱'+NAMES[id]);}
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
      // Run the same lift clock backwards from the actual point of interruption.
      // Ease out of the upward motion before the hand starts down.
      const elapsed=age-.1*(1-Math.exp(-age/.1));
      const speed=Math.min(1,.4+.6*(from.u??1));
      const u=Math.max(0,(from.u??1)-elapsed*speed/RISE);
      const raised=ramp(u),progress=1-raised/Math.max(.0001,from.k??1);
      // Half lifted she is not in front of him yet: she gets there on the way down, not when he lets go.
      from.x=lerp(from.x0??front.x,front.x,progress);from.z=lerp(from.z0??front.y,front.y,progress);
      bend=1-raised;hands=1;k=raised;state='down';
      const pitch=-.3*Math.sin(Math.PI*Math.max(0,Math.min(1,(.75-u)/.75)));
      dog.pitch=lerp(from.pitch??0,pitch,ramp(age/.3));
      if(u<=0){dog.y=0;dog.pitch=0;dog.x=front.x;dog.z=front.y;set('release');}
    }else if(phase==='release'){
      bend=1-ramp(age/UP);hands=1-ramp(age/(UP*.6));
      if(age>=UP)return finish('idle');
    }
    if(phase==='lap'&&lap>=1&&(lowerAsked||standAsked)){
      standAsked=false;fpv.releaseOwner();set('standing');
    }
    else if(lowerAsked&&phase==='toSofa'){(fpv.releaseOwner??fpv.stopOwner).call(fpv);set('held');}
    else if(lowerAsked&&phase==='held'&&!fpv.seated&&putYaw!==null&&!fpv.walkPath){
      // He turns with her in his arms first, and kneels once the free floor is in front of him.
      const off=putYaw-Math.atan2(here.f.x,-here.f.y);
      if(Math.abs(Math.atan2(Math.sin(off),Math.cos(off)))<.3||(turned+=dt)>5){
        yaw=putYaw;putYaw=null;goal={x:owner.x,y:owner.y};
        from={x:owner.x+here.f.x*HOLD.reach,z:owner.y+here.f.y*HOLD.reach,k:1,u:1};lowerAsked=false;set('lower');ticket?.progress?.('放下'+NAMES[id]);
      }
    }
    else if(lowerAsked&&phase==='held'&&!fpv.seated){
      // Only where the floor in front of him is free; else turn until it is.
      const from0=Math.atan2(here.f.x,-here.f.y);
      const turn=roomAt(owner,from0,stepped&&!fpv.walkPath);
      if(turn!==undefined){
        halt?.();halt=null;putYaw=from0+turn;turned=0;fpv.placeOwner({x:owner.x,y:owner.y,yaw:putYaw});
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
      // Against his chest, his forearms level under her; lower on the way to his lap.
      const high=here.h+HOLD.high-12*lapK,y=carried&&phase!=='rise'?high:lerp(FLOOR,high,k);
      // Kneeling he reaches to her; held, to a place just before his chest.
      const onFloor=phase==='kneel'||phase==='abort'||phase==='release';
      const c=onFloor?{x:dog.x,y:dog.z}:{x:lerp(front.x,here.x+here.f.x*18.5,k),y:lerp(front.y,here.y+here.f.y*18.5,k)};
      // A small shared sway while standing with her, eased in after the lift.
      const sway=phase==='held'?.8*Math.sin(clock*1.7)*ramp(still/1.5):0;
      L.set(c.x+here.r.x*(sway-HOLD.half)-cx,y,c.y+here.r.y*(sway-HOLD.half)-cy);
      R.set(c.x+here.r.x*(sway+HOLD.half)-cx,y,c.y+here.r.y*(sway+HOLD.half)-cy);
      if(lapK>0){
        const p=lapSpot(rig(),here);
        // lapSpot is in plan cm; the hand targets are scene cm like L and R above.
        const hand=([side,up,ahead])=>tmp.set(p.x+here.r.x*side+here.f.x*ahead-cx,p.y+up,p.z+here.r.y*side+here.f.y*ahead-cy);
        L.lerp(hand(LAP.back),lapK);
        R.lerp(hand(LAP.side),lapK);
      }
      // Moved on ahead of his leaning trunk (render), and his hands with her.
      for(const q of [L,R]){q.x+=here.f.x*shove;q.z+=here.f.y*shove;}
      // A seat transition can change the target frame in one tick. Keep the
      // targets continuous through that change and after a paused frame.
      if(!handsPlanted){
        const s=rig();
        if(s){palm(s.palml,filteredL);palm(s.palmr,filteredR);}
        else {filteredL.copy(L);filteredR.copy(R);}
        handsPlanted=true;
      }
      const follow=(last,want)=>{
        delta.subVectors(want,last);
        const limit=Math.min(7,300*dt);
        if(delta.length()>limit)delta.setLength(limit);
        last.add(delta);want.copy(last);
      };
      follow(filteredL,L);follow(filteredR,R);
      left.style=lapK>.5?'rest':'carry';left.weight=right.weight=hands;
      gesture.reaches.push(left,right);
    }else handsPlanted=false;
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
    gesture.look.height=dog.y+16;
    // Check on her face occasionally; between glances he looks where he is going.
    const glance=(phase==='held'?age:clock)%4.2;
    gesture.gazeWeight=phase==='held'||phase==='toSofa'||phase==='lap'||phase==='standing'?
      hands*(1-.82*ramp((glance-1.1)/.6)*ramp((3.7-glance)/.6)):hands;
    gesture.face=['kneel','abort','lower','release','rise'].includes(phase)?yaw:undefined;
    gesture.upright=false;
    fpv.setPlayActor({gesture});
  }
  // How far he must turn (from a0) for the floor in front of him to be free; undefined if nowhere is.
  function roomAt(o,a0,any){
    const open=TURNS.filter(a=>{const g=fwd(a0+a);return ctx.free({x:o.x+g.x*HOLD.reach,y:o.y+g.y*HOLD.reach});}),items=ctx.items?.();
    return open.find((a,i)=>i?roomy(o,a0+a,items):kneelClear(o,a0+a,items))??(any?open[0]:undefined);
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
  function lapSpot(s,here){
    const p=lapPoint(s,mid);
    return {x:p.x+here.f.x*LAP.ahead,y:p.y+LAP.up+slope,z:p.z+here.f.y*LAP.ahead};
  }
  // On a low seat his knees stand higher than his hips: she lies that much higher up the slope.
  function climb(s,here,dt){
    at(s.upperlegl,mid);at(s.lowerlegl,tmp);
    const run=(tmp.x-mid.x)*here.f.x+(tmp.z-mid.z)*here.f.y;
    const want=LAP.ahead*Math.max(0,Math.min(1,(tmp.y-mid.y)/Math.max(8,run)));
    slope+=Math.max(-LAP.settle*dt,Math.min(LAP.settle*dt,want-slope));
  }
  // How far ahead she must move, this frame, to stay out of him while he sits down and gets up.
  function giveRoom(s,here,dt){
    let want=0;
    if(phase==='lap'||phase==='standing'){
      at(s.torso,tmp);at(s.head,mid);
      const lean=(mid.x-tmp.x)*here.f.x+(mid.z-tmp.z)*here.f.y;
      const along=(dog.x-tmp.x-cx)*here.f.x+(dog.z-tmp.z-cy)*here.f.y;
      want=Math.max(0,LAP.clear+Math.max(0,lean-LAP.free)*LAP.give-along);
    }
    // Once he stands she comes back in over a few frames.
    shove=Math.max(want,shove-LAP.settle*dt);
    return shove;
  }
  /** After his body is posed: her own body goes where his hands are. */
  function render(){
    const dt=clock-drawn;drawn=clock;
    if(drop){
      // Visual only: her new command moves her, this just lets her down.
      if(drop.visual){const r=ctx.groups.get(drop.id),u=ramp(drop.age/DROP);if(r){lift(r,drop.y*(1-u*u));r.updateMatrixWorld?.(true);}return;}
      place(drop.id,drop.now);return;
    }
    if(['idle','getdown','come','walk'].includes(phase)||!token)return;
    const s=rig();if(!s)return;
    const k=dog.k||0;
    if(k>0){
      palm(s.palml,cl);palm(s.palmr,cr);
      mid.addVectors(cl,cr).multiplyScalar(.5);
      const hx=mid.x+cx,hz=mid.z+cy,hy=Math.max(0,mid.y+.3);
      // From the floor into his hands over the first part of the lift, and back at the end.
      const w=ramp(k*4);
      dog.x=lerp(phase==='rise'||phase==='lower'?from.x:dog.x,hx,w);dog.z=lerp(phase==='rise'||phase==='lower'?from.z:dog.z,hz,w);dog.y=hy*w;
      const here=body();
      if(here)dog.heading=Math.atan2(-here.r.y,-here.r.x);
      if(lap>0){
        climb(s,here,dt);
        const p=lapSpot(s,here),q=ramp(lap);
        dog.x=lerp(dog.x,p.x,q);dog.y=lerp(dog.y,p.y,q);dog.z=lerp(dog.z,p.z,q);
        dog.heading=Math.atan2(-here.r.y+here.f.y*LAP.turn*q,-here.r.x+here.f.x*LAP.turn*q);
      }
      if(here&&['held','toSofa','lap','standing','lower'].includes(phase)){
        const push=giveRoom(s,here,dt);
        dog.x+=here.f.x*push;dog.z+=here.f.y*push;
      }else shove=0;
    }else dog.y=0;
    b().playCarry?.(token,{x:dog.x,y:dog.z,heading:dog.heading});
    place(id,dog);
  }
  function place(which,p){
    const r=ctx.groups.get(which);if(!r||!p)return;
    r.position.set(p.x-cx,p.y,p.z-cy);lift(r,p.y);r.rotation.y=-p.heading;r.rotation.z=p.pitch||0;
    r.updateMatrixWorld?.(true);
  }
  // Let go of in a hurry: she drops to free floor on her own, front first.
  function fall(dt){
    const d=drop;d.age+=dt;
    if(d.visual){if(d.age>=DROP){const r=ctx.groups.get(d.id);if(r)lift(r,0);drop=null;}return;}
    const u=ramp(d.age/DROP);
    d.now={x:lerp(d.x,d.to.x,u),y:d.y*(1-u*u),z:lerp(d.z,d.to.y,u),heading:d.heading,pitch:-.25*Math.sin(Math.PI*u)};
    if(!b()?.ownsMove(d.token)){
      // Her new command moves her; she still comes down over half a second, level again.
      const r=ctx.groups.get(d.id);if(r)r.rotation.z=0;
      drop={visual:true,age:0,id:d.id,y:d.now.y};return;
    }
    b().playCarry?.(d.token,{x:d.now.x,y:d.now.z});
    if(d.age>=DROP){const r=ctx.groups.get(d.id);if(r){lift(r,0);r.rotation.z=0;}b().playEnd(d.token);drop=null;}
  }
  return {start,down,sit,stand,cancel,settleDrop,tick,render,
    get active(){return phase!=='idle';},get phase(){return phase;},get dog(){return phase==='idle'?null:id;},
    get at(){return dog;},contacts:()=>({left:cl,right:cr})};
}

export function installCarry({T,host,groups,cx,cy,fpv,play,brain,items,free}){
  const carry=createCarry({T,fpv,brain,groups,cx,cy,free,items,// Asked to pick her up: whatever game is on, his own or an earlier request, gives way at once.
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
      // Leave the TV seat as soon as the request arrives, even while the
      // avatar and its hand targets are still loading.
      if(fpv.seated||fpv.ownerActivity)fpv.releaseOwner?.();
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
