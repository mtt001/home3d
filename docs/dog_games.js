// 陪狗玩: 握手、等一下、藏零食、合照、收玩具 (Living Home 2.0).
// Each game is one generator, one step per frame. He is dressed in the same way as for care
// (dog_care.js): first puts down what he holds, then kneels; dogs are moved only through the brain.
// Contact rule: the hand goes to what it touches, and a dog's mouth is brought to the treat or toy
// by moving its head a few centimetres after the rig has posed it (the rig rewrites it each frame).
import {command} from './command_feedback.js';
import {createPetRelease} from './pet_stroke.js';
import {TREE} from './christmas_tree.js';

export const IDS=['狗-1','狗-2'];
const NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};
export const GAMES={shake:'握手',wait:'等一下',hide:'藏零食',photo:'合照',toys:'收玩具'};
export const KNEEL={x:850,y:500};             // dining side of the front door, clear floor (plan cm)
// For the picture: living room floor, he looks towards the television so the corner with the
// December tree is behind him, a little to one side.
export const PHOTO={x:775,y:275};
// Where the mouth of a standing dog is when its head is down at the floor, ahead of its middle.
export const MOUTH=21.5,BITE={pitch:-.76,drop:13.2};
export const PLACES=[{x:680,y:250},{x:760,y:220},{x:740,y:320},{x:800,y:270},{x:690,y:140},{x:780,y:120}];
const PINCH=[0,.36,-.03],FACE=[0,.2,-.075];
const clamp01=t=>Math.max(0,Math.min(1,t)),ramp=t=>{t=clamp01(t);return t*t*(3-2*t);};
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const yawTo=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);          // fpv yaw: 0 faces -y
const view=(ax,ay,az,ex,ey,ez)=>({aim:{x:ax,y:ay,z:az},eye:{x:ex,y:ey,z:ez}});
/** Side shot from the dining side of him and the floor in front of him. */
export const sideShot=k=>view(k.x,32,k.y-38, k.x-122,80,k.y-50);
/** Two dogs side by side: from beside and above, so the near one does not hide the far one's treat. */
export const pairShot=k=>view(k.x,30,k.y-40, k.x-122,122,k.y-78);
/** From in front of him (he faces -x for the picture); `dy` centres him with one dog. */
export const photoShot=(k,dy=0)=>view(k.x-5,55,k.y+dy, k.x-140,92,k.y+dy);
/** From ahead of him, so the basket by his right knee is not behind his back. */
export const tidyShot=k=>view(k.x+4,22,k.y-48, k.x-92,142,k.y-178);
// Head down only as far as the basket: the mouth comes to about 7 cm.
const DIP={pitch:-.5,drop:8};
// From the side their noses point to; where he waits is at the right edge.
const HIDE_VIEW=view(775,0,225, 750,190,500);

/**
 * ctx: {T, fpv, brain(), groups, cx, cy, busy(), stopOthers(), resume(), say(text), snap(),
 *       random()}; rig: paw and back positions from dog_care's props; things: meshes (may be null).
 */
export function createGames(ctx,rig,things=null){
  const T=ctx.T,cx=ctx.cx??0,cy=ctx.cy??0,random=ctx.random??Math.random;
  let run=null,kind='',dogs=[],ticket=null,age=0,total=0,kneel=0,face=0,lookAt=null,shot=null,freeze=0;
  let gazeAt=null,gazeW=0,drawn=null;
  const turned=[];
  const holds=new Set(),after=[],poses=new Map(),released=createPetRelease();
  const right={side:'R',target:T?new T.Vector3():{},weight:0,style:'clip'},left={side:'L',target:T?new T.Vector3():{},weight:0,style:'cup'};
  const low={side:'R',target:T?new T.Vector3():{},weight:.001,style:'clip'};
  const out={phase:'',age:0,bend:0,weight:0,target:null,normal:null,face:0,look:{x:0,y:0},reaches:[],view:null,lean:0};
  const gaps=[];                                    // contacts claimed this frame, for render() to measure
  const worst={};
  const pose=id=>ctx.brain()?.poses.find(p=>p.id===id);
  const active=()=>!!run;
  const world=(p,h=0)=>new T.Vector3(p.x-cx,h,p.y-cy);
  const rigOf=id=>ctx.groups.get(id);
  const mouth=id=>{const g=rigOf(id),s=g?.userData.fetchSocket;if(!s)return null;s.updateWorldMatrix(true,false);return s.getWorldPosition(new T.Vector3());};
  /** Bring its mouth to `point` (world) by at most `max` cm of head movement. */
  function meet(id,point,weight=1,max=9){
    const g=rigOf(id),head=g?.getObjectByName('head'),s=g?.userData.fetchSocket;if(!head||!s||!point)return;
    s.updateWorldMatrix(true,false);
    const d=head.parent.worldToLocal(point.clone()).sub(head.parent.worldToLocal(s.getWorldPosition(new T.Vector3())));
    head.position.add(d.clampLength(0,max).multiplyScalar(weight));
    head.updateWorldMatrix(false,true);
  }

  let halt=null;            // stops his walk, while one is under way
  function end(state,reason){
    if(!run)return;
    const b=ctx.brain();
    run=null;halt?.();halt=null;freeze=0;gazeAt=null;things?.light?.(null);after.length=0;poses.clear();gaps.length=0;things?.reset();ctx.say?.('');
    for(const token of holds)b?.playEnd(token);holds.clear();
    const t=ticket;ticket=null;
    if(t&&t.state==='running'){t.stop=()=>{};if(state==='done')t.done();else if(state==='cancel')t.cancel();else t.fail(reason);}
    if(state==='done')ctx.resume?.();
  }
  const fail=reason=>{end('fail',reason);return false;};

  // --- dogs ---------------------------------------------------------------------------------
  function move(id,point,heading,state='sit',speed=92){
    const b=ctx.brain(),p=pose(id);if(!b||!p)return null;
    const spot=b.playPoint(point);if(!spot)return null;
    const token={game:id,spot,facing:heading,pose:state,arrived:false};
    if(dist(p,spot)<7){
      if(!b.playMove(id,spot,speed,token))return null;
      token.arrived=true;b.playHold(id,heading,state,false,token);
    }else if(!b.playMove(id,spot,speed,token))return null;
    for(const old of holds)if(old.game===id)holds.delete(old);
    holds.add(token);return token;
  }
  function hold(id,state,heading){
    const token=[...holds].find(t=>t.game===id),p=pose(id);
    const h=heading??token?.facing??p.heading??0;
    if(!ctx.brain().playHold(id,h,state,false,token))return;
    if(token){token.pose=state;token.facing=h;token.arrived=true;}
  }
  function settle(){
    const b=ctx.brain();
    for(const token of holds){
      if(token.arrived||!b.ownsMove(token))continue;
      const p=pose(token.game);
      if(p?.playArrived){token.arrived=true;b.playHold(token.game,token.facing,token.pose,false,token);}
    }
  }
  /** Send one dog and wait until it is there. A sleeping or sitting-up dog needs a moment first. */
  function* go(id,point,heading,state='sit',speed=92,meanwhile=null){
    let token=null;
    for(let t=0;t<14;){
      const why=!token&&ctx.brain().refusal?.(id);
      if(why){fail(why);yield;return;}
      token??=move(id,point,heading,state,speed);
      if(token?.arrived)return token;
      meanwhile?.(t);
      t+=yield;
    }
    fail(NAMES[id]+'走不過來，請清出通道');
    yield;
  }
  // --- him ----------------------------------------------------------------------------------
  function* walk(goal){
    const owner=()=>ctx.fpv.playOwner;
    if(dist(owner(),goal)<9)return;
    halt=ctx.fpv.walkOwner?.(goal);   // end() stops it, however the game ends
    if(!halt){fail('主人走不到那裡，請先移開通道上的東西');yield;return;}
    for(let t=0;t<45;){              // from the far end of the flat
      t+=yield;
      if(dist(owner(),goal)<9&&!ctx.fpv.walkPath)return;
      if(t>1&&!ctx.fpv.walkPath){if(dist(owner(),goal)<40)return;break;}
    }
    halt();fail('主人走不到那裡，請先移開通道上的東西');yield;
  }
  /** Run `each(t, seconds)` for `seconds`. */
  function* during(seconds,each=null){
    for(let t=0;;){
      each?.(t,seconds);
      t+=yield;
      // Its last frame is its own: the next part must not move the same hand in it.
      if(t>=seconds){each?.(seconds,seconds);yield;return;}
    }
  }
  const down=()=>during(.9,t=>{kneel=ramp(t/.9);});
  const up=()=>during(.8,t=>{kneel=1-ramp(t/.8);});
  let natural=false;
  // His free hand rests on the raised knee (from where the leg was last drawn), not stretched behind him.
  const knee={side:'L',target:T?new T.Vector3():{},weight:0,style:'rest'};
  function kneePoint(){
    let root=drawn;while(root?.parent&&root.name!=='avatar-rig')root=root.parent;
    const a=root?.getObjectByName('LowerLegL'),b=root?.getObjectByName('LowerLegR');
    if(!a||!b)return null;
    const l=a.getWorldPosition(new T.Vector3()),r=b.getWorldPosition(new T.Vector3());
    knee.target.copy(l.y>r.y?l:r);knee.target.y+=6;return knee.target;
  }
  const reachTo=(hand,point,w,style)=>{
    if(style)hand.style=style;hand.target.copy(point);hand.weight=w;out.reaches.push(hand);
    // Down at the floor he bends right over, or the fingers stop short of it.
    // A natural reach bends at the knees and the small of the back, with only a little from the waist.
    if(kneel>.5&&point.y<12)out.lean=Math.max(out.lean,(natural?1:1.05)*w*(1-point.y/24));
  };
  const envelope=(t,d,i=.5,o=.4)=>ramp(t/i)*ramp((d-t)/o);
  const touch=(name,a,b,w)=>{if(w>.98)gaps.push({name,a,b:b.clone()});};

  // Where the dogs sit in front of him: one straight ahead, two side by side.
  const front=(id,far,gap=32)=>({x:KNEEL.x+(dogs.length>1?(id===IDS[0]?-gap:gap):0),y:KNEEL.y-far});
  const toHim=spot=>aim(spot,KNEEL);
  function* gather(far,gap){
    for(const id of dogs)move(id,front(id,far,gap),toHim(front(id,far,gap)));
    yield* walk(KNEEL);
    face=0;lookAt={x:KNEEL.x,y:KNEEL.y-far};
    for(const id of dogs)yield* go(id,front(id,far,gap),toHim(front(id,far,gap)));
  }

  // --- 握手 ---------------------------------------------------------------------------------
  function* shake(){
    // One dog at a time, before his free hand and far enough out that he keeps his face up and does
    // not fold over it; the other waits well back, out of the camera's line.
    const near={x:KNEEL.x-14,y:KNEEL.y-62},park=id=>({x:KNEEL.x+(id===IDS[0]?-42:30),y:KNEEL.y-130});
    for(const id of dogs){const at=id===dogs[0]?near:park(id);move(id,at,toHim(at));}
    // Asked of one dog, the other sits back there too, not wandering in behind her.
    const other=dogs.length<2&&IDS.find(id=>id!==dogs[0]&&pose(id));
    if(other)move(other,park(other),toHim(park(other)));
    yield* walk(KNEEL);
    face=0;lookAt=near;
    for(const id of dogs){const at=id===dogs[0]?near:park(id);yield* go(id,at,toHim(at));}
    shot=sideShot(KNEEL);
    yield* down();
    for(const id of dogs){
      if(id!==dogs[0]){
        yield* go(dogs[0],park(dogs[0]),toHim(park(dogs[0])));
        yield* go(id,near,toHim(near));
      }
      const g=rigOf(id),paw=new T.Vector3(),under=new T.Vector3();
      // The paw on his left side of the picture: the left hand takes it without crossing her chest.
      const x=n=>rig.pawWorld(g,n,paw)?.x??0;
      const leg=['front-near-hip','front-far-hip'].sort((a,b)=>x(a)-x(b))[0];
      lookAt=pose(id);
      ticket?.progress(NAMES[id]+'，握手');ctx.say?.(NAMES[id]+'，握手');
      // He bows to it, as when wiping a paw (dog_care.js), or the arm stops short.
      const offer=amount=>{
        out.lean=.62*ramp(amount);out.upright=true;
        rig.liftPaw(g,leg,amount*1.45);   // high enough to meet his hand
        rig.pawWorld(g,leg,paw);
        under.copy(paw);under.y-=1.6;
      };
      const lift=id===IDS[0]?.55:.9;               // 瑪吉 offers it at once, 莎拉 thinks first
      yield* during(lift+.5,t=>{
        const a=ramp((t-lift+.4)/.6);offer(a);
        reachTo(left,under,ramp(t/(lift+.3)),'cup');
      });
      yield* during(2,t=>{
        offer(1+.045*Math.sin(t*9)*envelope(t,2,.3,.4));
        reachTo(left,under,1);touch('paw',left,under,1);
      });
      ctx.say?.('好乖！');
      yield* during(.8,t=>{
        offer(1-ramp(t/.7));
        reachTo(left,under,1-ramp((t-.35)/.45));
      });
      yield* treatFromHand(id);
    }
    ctx.say?.('');
    yield* up();
  }
  /** A small treat from his fingers to its mouth. */
  function* treatFromHand(id){
    const at=new T.Vector3();
    ticket?.progress('給'+NAMES[id]+'小點心');
    things?.treat(0,'hand');
    yield* during(2.1,(t,d)=>{
      const m=mouth(id),k=KNEEL;if(!m)return;
      // Offered a little towards him, so she reaches for it.
      const to=world(k,m.y+1).sub(m);to.y=0;to.setLength(3.5);
      if(!t)at.copy(m).add(to);
      at.lerp(m.clone().add(to),.3);
      const w=ramp(t/.6)*ramp((d-t)/.35);
      out.lean=.45*w;out.upright=true;reachTo(right,at,w,'clip');
      meet(id,at,ramp((t-.3)/.45)*ramp((d-t)/.4));
      if(t>1.15){things?.treat(0,null);poses.set(id,{activity:'lick',actionTime:((t-1.15)%.8)});}
      else if(t>.8)touch('treat-mouth',right,at,w);
    });
    things?.treat(0,null);poses.delete(id);
  }

  // --- 等一下 -------------------------------------------------------------------------------
  function* wait(){
    yield* gather(64);
    shot=dogs.length>1?pairShot(KNEEL):sideShot(KNEEL);
    yield* down();
    const spots=[];
    for(const [i,id] of dogs.entries()){
      // On the floor where its mouth will come down when it stands up and bends to it.
      const g=rigOf(id);g.updateWorldMatrix(true,false);
      const at=g.localToWorld(new T.Vector3(MOUTH,1.6,0));at.y=1.6;spots[i]=at;
      lookAt={x:at.x+cx,y:at.z+cy};
      ctx.say?.(NAMES[id]+'，等一下');ticket?.progress('放下點心');
      things?.treat(i,'hand');
      const over=at.clone();over.y=2.6;
      yield* during(1.9,(t,d)=>{
        const w=ramp(t/.9)*ramp((d-t)/.55);
        reachTo(right,over,w,'clip');
        if(t>1.1)things?.treat(i,at);else touch('treat-floor',right,over,w);
        waiting(t);
      });
      things?.treat(i,at);
    }
    function waiting(t){
      for(const [i,id] of dogs.entries()){
        const at=spots[i];if(!at)continue;
        const g=rigOf(id),head=g.getObjectByName('head');
        const look={viewTarget:{x:at.x,y:2,z:at.z}};
        if(id===IDS[0]){
          // 瑪吉 can hardly bear it: shifts from paw to paw, licks her lips, stretches towards it.
          const beat=(total+.3)%1.6;
          Object.assign(look,{activity:beat<.8?'lick':undefined,actionTime:beat,excitement:1});
          for(const [j,n] of ['front-near-hip','front-far-hip'].entries()){
            const hip=g.getObjectByName(n);if(hip)hip.rotation.z+=.22*Math.max(0,Math.sin(total*5.5+j*Math.PI));
          }
          if(head){const lean=Math.max(0,Math.sin(total*1.9));head.position.x+=3.2*lean;head.position.y-=2.6*lean;}
        }else look.excitement=.15;
        poses.set(id,look);
      }
    }
    lookAt={x:KNEEL.x,y:KNEEL.y-72};
    ticket?.progress('等一下…');
    yield* during(3.6,waiting);
    ctx.say?.('好！');ticket?.progress('好！');
    for(const id of dogs){
      poses.set(id,{mealBite:BITE});
      hold(id,'eat');
    }
    yield* during(2.6,t=>{
      for(const [i,id] of dogs.entries()){
        const delay=id===IDS[0]?0:.45;           // 莎拉 takes it politely, a moment later
        meet(id,spots[i],ramp((t-.35-delay)/.45));
        if(t>1.05+delay){
          things?.treat(i,null);
        }else if(t>.82+delay)touch('mouth-treat',{mouth:id},spots[i],1);
      }
    });
    for(const id of dogs){poses.delete(id);hold(id,'sit');}
    ctx.say?.('好乖！');
    yield* during(.9);
    ctx.say?.('');
    yield* up();
  }

  // --- 藏零食 -------------------------------------------------------------------------------
  function* hide(){
    const b=ctx.brain();
    const waitAt=id=>({x:dogs.length>1&&id===IDS[1]?815:755,y:370});   // clear of the tree
    for(const id of dogs)move(id,waitAt(id),Math.PI/2,'sit');
    // A few places, one for each dog, out of the ones a dog and his hand can both reach.
    const free=[...PLACES].sort(()=>random()-.5),chosen=[];
    for(const p of free){
      if(chosen.length===dogs.length)break;
      const stand=b.playPoint(p);
      if(!stand||dist(stand,p)>30||chosen.some(c=>dist(c.stand,stand)<80))continue;
      // It will stand here nose towards the camera, and the treat lies by its mouth.
      const heading=aim(stand,{x:760,y:480}),treat={x:stand.x+Math.cos(heading)*MOUTH,y:stand.y+Math.sin(heading)*MOUTH};
      // He kneels on the room side of it.
      const back=aim(treat,{x:780,y:250}),him=b.playPoint({x:treat.x+Math.cos(back)*30,y:treat.y+Math.sin(back)*30});
      if(!him||dist(him,treat)>40||dist(him,treat)<24)continue;
      chosen.push({stand,heading,treat,him,place:p});
    }
    if(chosen.length<dogs.length){fail('找不到可以藏零食的地方，請清出客廳');yield;return;}
    for(const id of dogs){ctx.say?.(NAMES[id]+'，等我一下');yield* go(id,waitAt(id),Math.PI/2,'sit');}
    for(const [i,c] of chosen.entries()){
      ticket?.progress('藏零食');
      shot=HIDE_VIEW;                          // one wide view while he crosses the room
      yield* walk(c.him);
      face=yawTo(ctx.fpv.playOwner,c.treat);lookAt=c.treat;
      shot=sideOf(ctx.fpv.playOwner,c.treat);
      const at=world(c.treat,1.6),over=world(c.treat,2.6);
      things?.treat(i,'hand');
      yield* down();
      natural=true;                            // knees and a rounded back, not a flat lean
      yield* during(1.9,(t,d)=>{
        const w=ramp(t/1)*ramp((d-t)/.55);reachTo(right,over,w,'clip');
        if(t>1.25)things?.treat(i,at);else touch('treat-floor',right,over,w);
      });
      natural=false;
      things?.treat(i,at);c.at=at;
      yield* up();
    }
    shot=HIDE_VIEW;
    yield* walk({x:850,y:310});
    face=yawTo(ctx.fpv.playOwner,{x:780,y:220});lookAt={x:780,y:220};
    ctx.say?.('去找！');ticket?.progress('去找！');
    // Nose down, place to place. 瑪吉 rushes about and tries two wrong ones; 莎拉 watches, then goes.
    const hunts=dogs.map((id,i)=>{
      const maji=id===IDS[0],goal=chosen[i];
      const wrong=PLACES.filter(p=>chosen.every(c=>dist(c.place,p)>60)).map(p=>b.playPoint(p)).filter(Boolean)
        .sort(()=>random()-.5).slice(0,maji?2:1);
      const stops=[...wrong.map(p=>({spot:p,heading:aim(p,{x:760,y:480}),sniff:maji?.7:1.5})),
        {spot:goal.stand,heading:goal.heading,sniff:maji?.5:1.1,goal}];
      return {id,i,stops,n:0,token:null,sniffed:0,wait:maji?0:1.8,eat:-1,speed:maji?125:78};
    });
    for(let t=0;t<40;){
      const dt=yield;t+=dt;
      for(const h of hunts){
        const s=h.stops[h.n];
        if(h.wait>0){h.wait-=dt;continue;}
        if(h.eat>=0){
          h.eat+=dt;
          const at=h.stops.at(-1).goal.at;
          meet(h.id,at,ramp(h.eat/.45),12);
          if(h.eat>.95)things?.treat(h.i,null);
          else if(h.eat>.6)touch('mouth-found',{mouth:h.id},at,1);
          if(h.eat>1.9&&!h.done){h.done=true;poses.delete(h.id);hold(h.id,'sit',aim(pose(h.id),ctx.fpv.playOwner));}
          continue;
        }
        h.token??=move(h.id,s.spot,s.heading,'sniff',h.speed);
        if(!h.token?.arrived)continue;
        h.sniffed+=dt;lookAt=pose(h.id);
        if(h.sniffed<s.sniff)continue;
        if(s.goal){h.eat=0;poses.set(h.id,{mealBite:BITE});hold(h.id,'eat');ctx.say?.(NAMES[h.id]+'找到了！');}
        else{h.n++;h.token=null;h.sniffed=0;}
      }
      if(hunts.every(h=>h.done))break;
    }
    if(!hunts.every(h=>h.done)){fail('狗狗走不到藏零食的地方，請清出客廳');yield;return;}
    ctx.say?.('好棒！');
    yield* during(1.6);
    ctx.say?.('');
  }
  const sideOf=(owner,at)=>{
    const mx=(owner.x+at.x)/2,my=(owner.y+at.y)/2,a=aim(owner,at);
    // Beside the two of them, on the side towards the middle of the room.
    let nx=-Math.sin(a),ny=Math.cos(a);if(nx*(780-mx)+ny*(230-my)<0){nx=-nx;ny=-ny;}
    // Not through the Christmas tree: take the other side if it stands in the line of sight.
    const u=clamp01(((TREE.x-mx)*nx+(TREE.y-my)*ny)/170);
    if(Math.hypot(TREE.x-mx-nx*170*u,TREE.y-my-ny*170*u)<60){nx=-nx;ny=-ny;}
    return view(mx,30,my, mx+nx*170,135,my+ny*170);
  };

  // --- 合照 ---------------------------------------------------------------------------------
  function* photo(){
    const k=PHOTO,GAP=34;
    // Outside both knees, rumps towards him and noses a little outwards, so his hands find their backs.
    const side=id=>dogs.length>1&&id===IDS[1]?1:-1;
    const beside=id=>({x:k.x-11,y:k.y-side(id)*(GAP+(side(id)<0?10:1))});
    const heading=id=>Math.PI+side(id)*.55;
    for(const id of dogs)move(id,beside(id),heading(id));
    shot=null;
    yield* walk(k);
    face=-Math.PI/2;shot=photoShot(k,dogs.length>1?0:18);
    lookAt={x:k.x-400,y:k.y};                  // far off, so the rig does not drop his chin to it
    things?.light(world({x:shot.eye.x,y:shot.eye.z+60},150),world(k,60));
    for(const id of dogs)yield* go(id,beside(id),heading(id));
    const camera=world({x:shot.eye.x,y:shot.eye.z},shot.eye.y);
    const look=w=>{gazeAt=camera;gazeW=ramp(w);for(const id of dogs)poses.set(id,{viewTarget:camera,excitement:.6});};
    yield* during(.9,t=>{kneel=ramp(t/.9);look(t/.9);});
    const hands=dogs.map(id=>({id,hand:pose(id).y>ctx.fpv.playOwner.y?left:right,at:new T.Vector3()}));
    const normal=new T.Vector3();
    const rest=w=>{out.lean=.14*w;for(const h of hands){
      // On the side of its shoulders that is towards him, not on top of its head.
      rig.backPoint(rigOf(h.id),.45,h.at,normal);h.at.y-=3;h.at.z-=(pose(h.id).y>k.y?1:-1)*6;
      reachTo(h.hand,h.at,w,'rest');touch('hand-back',h.hand,h.at,w);
    }};
    ctx.say?.('看鏡頭～');ticket?.progress('看鏡頭～');
    yield* during(2,t=>{look(1);rest(ramp(t/1.1));});
    ctx.say?.('');ctx.snap?.();ticket?.progress('喀擦');
    freeze=1.8;
    yield* during(.1,()=>{look(1);rest(1);});
    yield* during(1,()=>{look(1);rest(1);});
    yield* during(.5,t=>{look(1-t/.5);rest(1-ramp(t/.5));});
    poses.clear();gazeAt=null;gazeW=0;
    // Back off before he stands, or his head leaves the picture.
    shot=view(k.x-5,82,k.y+(dogs.length>1?0:18), k.x-250,140,k.y+(dogs.length>1?0:18));
    yield* during(.7,()=>rest(0));
    yield* up();
    things?.light(null);
  }

  // --- 收玩具 -------------------------------------------------------------------------------
  function* toys(){
    const k=KNEEL,maji=dogs.includes(IDS[0]),sara=dogs.includes(IDS[1]);
    const restAt={[IDS[0]]:{x:k.x-55,y:k.y-105},[IDS[1]]:{x:k.x+55,y:k.y-105}};
    const basket={x:k.x+38,y:k.y-20};
    // Toys left lying about after a game: three within his reach, one further off.
    const spots=[{x:k.x-10,y:k.y-43},{x:k.x+9,y:k.y-46},{x:k.x+27,y:k.y-43}];
    const far=ctx.brain().playPoint({x:k.x-30,y:k.y-150});
    things?.basket(basket);
    spots.forEach((p,i)=>things?.toy(i,world(p,4)));
    const farToy=far&&{x:far.x,y:far.y+MOUTH};
    if(farToy)things?.toy(3,world(farToy,4));
    for(const id of dogs)move(id,restAt[id],aim(restAt[id],k),'down');
    yield* walk(k);
    face=0;shot=tidyShot(k);
    ticket?.progress('收玩具');ctx.say?.('收玩具囉');
    yield* down();
    ctx.say?.('');
    const rim=world(basket,17);
    const inside=i=>world({x:basket.x+(i%2?3:-3),y:basket.y+(i>1?3:-3)},6+i);
    // Hand to the toy, carry it over the rim, let go.
    function* putAway(i,from){
      const toy=from.clone(),hand=from.clone();
      yield* during(.8,t=>{const w=ramp(t/.75);reachTo(right,toy,w,'clip');if(w>.99)touch('hand-toy',right,toy,w);});
      yield* during(.9,t=>{
        const u=ramp(t/.85);hand.lerpVectors(toy,rim,u);hand.y+=14*Math.sin(Math.PI*u);
        reachTo(right,hand,1);things?.toy(i,hand);
      });
      const drop=rim.clone(),to=inside(i),held=new T.Vector3();
      yield* during(.5,t=>{
        reachTo(right,drop,1-ramp(t/.5));
        held.lerpVectors(rim,to,ramp(t/.3));things?.toy(i,held);
      });
    }
    yield* putAway(0,world(spots[0],4));
    yield* putAway(1,world(spots[1],4));
    if(maji){
      // 瑪吉 wants one back: up to the basket, takes it, off with it.
      const id=IDS[0],taken=inside(0),side={x:taken.x+cx+15.2,y:taken.z+cy-15.2};  // at a slant from beyond the basket, clear of his shin
      ticket?.progress('瑪吉偷玩具');
      yield* go(id,side,Math.PI*.75,'stand',110);
      poses.set(id,{mealBite:DIP});hold(id,'eat');
      yield* during(1,t=>{meet(id,taken,ramp((t-.3)/.5));if(t>=.85)touch('mouth-toy',{mouth:id},taken,1);});
      poses.delete(id);
      const carried=()=>{const m=mouth(id);if(m)things?.toy(0,m);};
      ctx.say?.('瑪吉～');
      lookAt={x:restAt[id].x,y:restAt[id].y};
      yield* go(id,restAt[id],aim(restAt[id],k),'sit',120,carried);
      yield* during(1.4,()=>{carried();poses.set(id,{excitement:1});});
      // Asked for it, she brings it back to the basket after all.
      ctx.say?.('還給我');
      yield* go(id,side,Math.PI*.75,'stand',80,carried);
      const held=new T.Vector3(),to=inside(0),from=new T.Vector3();
      poses.set(id,{mealBite:DIP});hold(id,'eat');
      yield* during(.6,t=>{const m=mouth(id);things?.toy(0,m);from.copy(m);});
      yield* during(.45,t=>{held.lerpVectors(from,to,ramp(t/.4));things?.toy(0,held);});
      poses.delete(id);ctx.say?.('好乖！');
      move(id,restAt[id],aim(restAt[id],k),'down');
    }
    lookAt=spots[2];
    yield* putAway(2,world(spots[2],4));
    ctx.say?.('');
    if(farToy){
      if(sara){
        // 莎拉 fetches the one he cannot reach and hands it to him.
        const id=IDS[1],at=world(farToy,4),give={x:k.x,y:k.y-64};
        ticket?.progress('莎拉撿玩具');lookAt=farToy;
        yield* go(id,far,Math.PI/2,'stand',80);
        poses.set(id,{mealBite:BITE});hold(id,'eat');
        yield* during(1,t=>{meet(id,at,ramp((t-.2)/.6),12);if(t>=.85)touch('mouth-toy',{mouth:id},at,1);});
        poses.delete(id);
        const carried=()=>{const m=mouth(id);if(m){things?.toy(3,m);lookAt=pose(id);}};
        yield* go(id,give,Math.PI/2,'stand',75,carried);
        yield* during(.4,carried);
        const m=mouth(id);
        yield* during(.8,t=>{const w=ramp(t/.75);reachTo(right,m,w,'clip');carried();if(w>.99)touch('hand-mouth',right,m,w);});
        ctx.say?.('謝謝莎拉');
        const hand=m.clone(),to=inside(3);
        yield* during(.9,t=>{const u=ramp(t/.85);hand.lerpVectors(m,rim,u);hand.y+=10*Math.sin(Math.PI*u);reachTo(right,hand,1);things?.toy(3,hand);});
        const held=new T.Vector3();
        yield* during(.5,t=>{reachTo(right,rim,1-ramp(t/.5));held.lerpVectors(rim,to,ramp(t/.3));things?.toy(3,held);});
        hold(id,'sit');
      }else{
        // Without 莎拉 he goes for it himself.
        const at=world(farToy,4);
        yield* up();
        yield* walk({x:farToy.x,y:farToy.y+52});
        face=0;lookAt=farToy;shot=view(farToy.x,30,farToy.y+25, farToy.x-175,135,farToy.y+5);
        yield* down();
        yield* during(.9,t=>{const w=ramp(t/.8);reachTo(right,at,w,'clip');if(w>.99)touch('hand-toy',right,at,w);});
        const held=at.clone();
        yield* during(.6,t=>{held.y=4+40*ramp(t/.55);reachTo(right,held,1);things?.toy(3,held);});
        yield* up();
        yield* walk(k);
        face=0;shot=tidyShot(k);
        yield* down();
        const hand=rim.clone();
        yield* during(.8,t=>{reachTo(right,hand,ramp(t/.6));});
        const drop=new T.Vector3(),to=inside(3);
        yield* during(.5,t=>{reachTo(right,rim,1-ramp(t/.5));drop.lerpVectors(rim,to,ramp(t/.3));things?.toy(3,drop);});
      }
    }
    ctx.say?.('收好了！');
    yield* during(1.2);
    ctx.say?.('');
    yield* up();
  }

  const SCRIPTS={shake,wait,hide,photo,toys};

  function start(what,options={}){
    const b=ctx.brain(),fpv=ctx.fpv,list=(options.dogs??IDS);
    if(!SCRIPTS[what])return '沒有這個遊戲';
    if(!fpv.playOwner||!b?.playMove||b.guiding)return '請先回到室內';
    const here=list.filter(id=>pose(id)&&rigOf(id)?.visible!==false);
    if(here.length<list.length||!here.length)return '狗狗目前不在場';
    const why=here.map(id=>b.refusal?.(id)).find(Boolean);if(why)return why;
    end('cancel');ctx.stopOthers?.();(fpv.releaseOwner??fpv.stopOwner)?.call(fpv);
    kind=what;dogs=here;age=total=kneel=0;face=fpv.playOwner.yaw??0;lookAt=shot=null;
    for(const k in worst)delete worst[k];
    ticket=options.ticket??null;
    if(ticket)ticket.stop=()=>{ticket=null;cancel();};
    started=false;           // a game broken off inside tick() left it set, and ready() may still be waiting
    run=ready();run.next();
    return '';
  }
  // He finishes what he holds first; what he does meanwhile is not a reason to give up.
  function* ready(){
    ticket?.progress('先放下手上的事');
    for(let t=0;;){
      const holding=ctx.fpv.workoutState?'運動收操':ctx.fpv.ownerSettling||ctx.busy?.();
      if(!holding)break;
      if(t>25){fail('主人還在忙，請稍後再試');yield;return;}
      t+=yield;
    }
    started=true;
    ticket?.progress(GAMES[kind]);
    yield* SCRIPTS[kind]();
  }
  let started=false;
  function cancel(){started=false;end('cancel');}

  // One frame, after the dogs have been posed and before his body is.
  function tick(dt){
    unturn();
    if(!run){
      const g=released.release(dt);
      if(g)ctx.fpv.setPlayActor({gesture:g});
      return;
    }
    const b=ctx.brain(),owner=ctx.fpv.playOwner;
    if(!owner||!b||b.guiding)return void fail('目前不在室內活動');
    total+=dt;
    if(started){
      if(total>150)return void fail('花太久了，先到這裡');
      if(ctx.fpv.workoutState)return void fail('主人去運動了');
      if(ctx.busy?.())return void fail('主人去做別的事了');
      if(kneel>.3&&ctx.fpv.walkPath)return void fail('主人走開了');
      for(const token of holds)if(!b.ownsMove(token)&&!b.isPlaying(token.game))return void fail(NAMES[token.game]+'跑開了');
      settle();
    }
    out.reaches.length=0;gaps.length=0;out.lean=0;out.upright=false;
    if(kind!=='hide')natural=false;
    const now=run;
    if(now.next(dt).done){started=false;return end('done');}
    if(run!==now){started=false;return;}
    const walking=!!ctx.fpv.walkPath&&kneel<=0;
    out.age=total;out.bend=kneel;out.face=walking?null:face;out.view=shot;
    const at=lookAt??{x:owner.x+Math.sin(face)*60,y:owner.y-Math.cos(face)*60};
    out.look.x=at.x;out.look.y=at.y;
    // Kneeling, a hand with nothing to do rests (left on the raised knee, right low in front of him)
    // instead of trailing behind; a reach starts from there, so the arm does not flick back first.
    if(kneel>0){
      const w=ramp((kneel-.3)/.7)*.9,point=kind!=='photo'&&w>0?kneePoint():null;
      const front=low.target.set?.(owner.x-cx+Math.sin(face)*32,24,owner.y-cy-Math.cos(face)*32);
      const working=out.reaches.length>0;      // another hand has a job: resting ones must not move him
      const settleHand=(side,at,spare)=>{
        const hand=out.reaches.find(h=>h.side===side);
        if(!hand){spare.idle=working;return void out.reaches.push(spare);}
        if(hand.weight<w&&kind!=='photo'){hand.target.lerp(at,1-hand.weight/w);hand.weight=w;}
      };
      if(front){low.weight=Math.max(.001,kind==='photo'?0:w);if(!out.reaches.length||kind!=='photo')settleHand('R',front,low);}
      if(point){knee.weight=w;settleHand('L',point,knee);}
    }
    released.keep(out,total);
    if(started)ctx.fpv.setPlayActor({gesture:out});
  }
  // After his body is posed: how far apart are the things that should be touching (cm).
  const tip=T?new T.Vector3():null,palms={};
  function unturn(){for(const [bone,q] of turned)bone.quaternion.copy(q);turned.length=0;}
  /** Turn his neck and head so the face points at `gazeAt`. */
  function gaze(hand){
    let root=hand;while(root?.parent&&root.name!=='avatar-rig')root=root.parent;
    const head=root?.getObjectByName('Head'),neck=root?.getObjectByName('Neck');
    if(!head||!neck)return;
    // The scanned head is fitted so that its own +z is the way the face looks (owner_portrait.js).
    const fit=root.getObjectByName('head-fit');
    if(!gazeAt||!fit)return;
    root.updateWorldMatrix(true,true);
    const q=()=>new T.Quaternion();
    const facing=new T.Vector3(0,0,1).applyQuaternion(fit.getWorldQuaternion(q())).applyQuaternion(head.getWorldQuaternion(q()).invert());
    for(const [bone,part] of [[neck,.3],[head,1]]){
      const now=facing.clone().applyQuaternion(head.getWorldQuaternion(q()));
      const want=gazeAt.clone().sub(head.getWorldPosition(new T.Vector3())).normalize();
      const turn=q().slerp(q().setFromUnitVectors(now,want),part*gazeW);
      const world=turn.multiply(bone.getWorldQuaternion(q()));
      turned.push([bone,bone.quaternion.clone()]);
      bone.quaternion.copy(bone.parent.getWorldQuaternion(q()).invert().multiply(world));
      bone.updateWorldMatrix(false,true);
    }
  }
  function measure(hand){
    if(run&&kind==='photo')gaze(hand);
    drawn=hand;
    for(const g of gaps){
      let from=null;
      if(g.a.mouth)from=mouth(g.a.mouth);
      else{
        const palm=g.a.side==='R'?hand:(palms.L??=leftPalm(hand));
        if(palm){palm.updateWorldMatrix(true,false);from=palm.localToWorld(tip.set(...(g.a.style==='clip'?PINCH:FACE)));}
      }
      if(from){const d=from.distanceTo(g.b);worst[g.name]=Math.max(worst[g.name]??0,d);}
    }
  }
  function leftPalm(hand){
    let root=hand;while(root?.parent)root=root.parent;
    const name=hand?.name.replace(/R(?=$|_)/,'L');
    return name&&name!==hand.name?root.getObjectByName(name):null;
  }

  return {
    start,cancel,tick,measure,
    pose:id=>run?poses.get(id):undefined,
    /** Seconds the picture is held after 喀擦; counts down here because nothing else moves then. */
    frozen(dt){if(freeze<=0)return false;freeze-=dt;return true;},
    get active(){return active();},
    get kind(){return active()?kind:'';},
    get dogs(){return dogs;},
    get elapsed(){return total;},
    /** Largest distance seen at each contact in the last game, cm. */
    get contacts(){return worst;},
  };
}

/** 「等一下」 with no name asks both dogs when they are by him and nothing else is going on; else
 * null, and the words mean what they meant before (nothing runs, nothing is stopped). */
export function bareWait(text,{fpv,brain:b,groups,busy}){
  if(!/^(?:等(?:一下下?|等)?|等待|wait)$/i.test(String(text).normalize('NFKC').trim().replace(/[?!。.,~]+$/,'')))return null;
  const him=fpv.playOwner;
  if(busy||!him||!b?.poses||b.guiding||fpv.ownerActivity||fpv.workoutState||fpv.walkPath)return null;
  if(!IDS.every(id=>{const d=b.poses.find(p=>p.id===id);return d&&groups.get(id)?.visible!==false&&dist(d,him)<260;}))return null;
  return {steps:[{kind:'wait',dog:2,label:'兩隻狗 → 等一下'}]};
}

// --- the page: treats, toys, basket, words on screen ------------------------------------------
export function createThings(T,scene,cx,cy){
  const root=new T.Group();root.name='dog-game-things';root.userData.excludeFromAR=true;scene.add(root);
  const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.8});
  const mesh=(geo,m,parent=root)=>{const o=new T.Mesh(geo,m);o.castShadow=true;o.raycast=()=>{};parent.add(o);return o;};
  const biscuit=mat(0xa9662f);
  const treats=[0,1].map(()=>{const o=mesh(new T.SphereGeometry(1.7,10,8),biscuit);o.scale.set(1,.7,1);o.visible=false;return o;});
  const held=new Set();
  const toyGroup=()=>{const g=new T.Group();g.visible=false;root.add(g);return g;};
  const toys=[0,1,2,3].map(toyGroup);
  mesh(new T.SphereGeometry(4,16,12),mat(0x3b8f5a),toys[0]);
  mesh(new T.CylinderGeometry(1.4,1.4,11,8),mat(0xd9d2c0),toys[1]).rotation.z=Math.PI/2;
  for(const x of [-6,6])mesh(new T.SphereGeometry(2.4,10,8),mat(0xd9d2c0),toys[1]).position.x=x;
  mesh(new T.TorusGeometry(4.2,1.4,8,18),mat(0xd06a3a),toys[2]).rotation.x=Math.PI/2;
  mesh(new T.SphereGeometry(3.6,12,10),mat(0x6d7fc4),toys[3]).scale.set(1.5,.9,1);
  const lamp=new T.DirectionalLight(0xfff0e0,1.1);lamp.visible=false;root.add(lamp,lamp.target);
  const basket=new T.Group();basket.visible=false;root.add(basket);
  const wicker=mat(0xc9a26a);
  mesh(new T.CylinderGeometry(13,11,13,20,1,true),wicker,basket).position.y=6.5;
  wicker.side=T.DoubleSide;
  mesh(new T.CylinderGeometry(11,11,1,20),wicker,basket).position.y=.5;
  const rim=mesh(new T.TorusGeometry(13,1,6,24),mat(0x9a6b42),basket);rim.rotation.x=Math.PI/2;rim.position.y=13;
  return {
    /** at: a world point, 'hand' (his right fingers), or null to put away. */
    treat(i,at){
      const o=treats[i];o.visible=!!at;
      if(at==='hand')held.add(o);else{held.delete(o);if(at)o.position.copy(at);}
    },
    toy(i,at){toys[i].visible=!!at;if(at)toys[i].position.copy(at);},
    /** A soft lamp from beside the lens, only for the picture, or his face stays in shadow. */
    light(from,to){
      lamp.visible=!!from;
      if(from){lamp.position.copy(from);lamp.target.position.copy(to);lamp.target.updateMatrixWorld();}
    },
    basket(p){basket.visible=!!p;if(p)basket.position.set(p.x-cx,0,p.y-cy);},
    follow(hand){
      if(!held.size||!hand)return;
      hand.updateWorldMatrix(true,false);
      for(const o of held)hand.localToWorld(o.position.set(...PINCH));
    },
    reset(){held.clear();for(const o of [...treats,...toys])o.visible=false;basket.visible=false;},
    root,
  };
}

export function installGames({T,host,scene,groups,cx,cy,fpv,play,care,brain}){
  const things=createThings(T,scene,cx,cy);
  const doc=globalThis.document;
  const words=doc.createElement('output');words.setAttribute('aria-live','polite');words.hidden=true;
  words.style.cssText='position:absolute;left:50%;top:84px;transform:translateX(-50%);z-index:44;pointer-events:none;background:#fffaf2f2;color:#49361f;border-radius:22px;padding:8px 22px;font:700 22px system-ui;box-shadow:0 4px 16px #33200730;white-space:nowrap';
  const flash=doc.createElement('div');
  flash.style.cssText='position:absolute;inset:0;z-index:60;pointer-events:none;display:none;align-items:flex-end;justify-content:center';
  flash.innerHTML='<b style="margin-bottom:120px;background:#fffaf2;color:#49361f;border-radius:20px;padding:8px 24px;font:700 28px system-ui">喀擦！</b>';
  host.append(words,flash);
  let shutter=null,unflash=null;
  const snap=()=>{
    flash.style.display='flex';
    shutter=flash.animate?.([{background:'#ffffffee',boxShadow:'inset 0 0 0 0 #fff'},{background:'#ffffff00',boxShadow:'inset 0 0 0 14px #fff'}],{duration:350,fill:'forwards'});
    clearTimeout(unflash);unflash=setTimeout(()=>{flash.style.display='none';shutter?.cancel();},1800);
  };
  const games=createGames({T,fpv,brain,groups,cx,cy,
    // His own ball game (the one the page opens with) just ends, with no failure note.
    stopOthers:()=>{if(fpv.openingGame)play?.giveWay?.();else play?.dropOwn?.();play?.game?.stop();care?.care.cancel();},
    busy:()=>play?.game?.phase?'陪狗玩':care?.care.active?'照護':fpv.ownerActivity?'生活':'',
    resume:()=>{},
    say:text=>{words.textContent=text;words.hidden=!text;},
    snap},care.props,things);
  function run(what,dogs){
    const label=(dogs.length>1?'兩隻狗':NAMES[dogs[0]])+' → '+GAMES[what];
    return command('game:'+what+':'+dogs.join(),label,t=>{
      if(!fpv.active)fpv.setActive(true,{avatar:true});
      if(!fpv.active)return t.fail('請先進入走動模式');
      let tries=0;
      const go=()=>{
        if(t.state!=='running')return;
        if((!fpv.playOwner||!brain()||!fpv.playHand)&&tries++<80)return void setTimeout(go,100);
        // He is to be seen: from the overview the walk comes back in first person, with no body and no hands.
        if(fpv.cameraBlock?.()?.includes('第一人稱'))fpv.followOwner?.();
        const why=games.start(what,{dogs,ticket:t});
        if(why)t.fail(why);
      };
      go();
    },'game');
  }
  return {
    games,run,
    command:(kind,dog)=>run(kind,dog===0||dog===1?[IDS[dog]]:IDS),
    bare:text=>bareWait(text,{fpv,brain:brain(),groups,busy:games.active||!!play?.game?.phase||!!care?.care.active}),
    get active(){return games.active;},
    pose:id=>games.pose(id),
    frozen:dt=>games.frozen(dt),
    tick:dt=>games.tick(dt),
    render(){
      if(!games.active){words.hidden=true;return;}
      things.follow(fpv.playHand);games.measure(fpv.playHand);
    },
  };
}
