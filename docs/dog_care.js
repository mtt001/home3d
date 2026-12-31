// 回家照護: after a walk he hangs up the leashes, kneels, wipes the dogs' paws (and their backs after rain),
// puts the towel back and sends them to drink. 梳毛 and 擦腳 are the same kneel on their own.
// It borrows the petting kneel (avatar phase 'pet') and the dogs' play holds; nothing else is new.
import {command} from './command_feedback.js';
import {createPetRelease} from './pet_stroke.js';
import {outfitChoice} from './outfit_choice.js';
import {installBath,quietHour} from './dog_bath.js';
import {installCarry} from './dog_carry.js';
const send=command;

export const IDS=['狗-1','狗-2'];
const NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};
export const ROOM=60;                        // cm between two dogs, middle to middle
export const REACH=64;                       // cm from his knees to the middle of the dog
// Wiping a paw he bends further over (owner_play's lean) and she raises the leg well up: with these
// both palms come to the paw with the arms not locked straight.
const LEAP=14;                                // cm off the floor, 瑪吉's welcome
const BOW=.5,LIFT={front:1.4,hind:-1.4};
export const KNEEL={x:850,y:505};            // dining side of the front door, clear floor (plan cm)
export const HOOKS={x:944,y:506},AT_HOOKS={x:908,y:506};
// Two waiting places: the second dog waits at BEYOND, the first then steps out to ASIDE without crossing her.
// Both are inside the care shot and far enough off its line that neither dog hides the other.
const BEYOND={x:10,y:-145},ASIDE={x:-70,y:-140},BASKET={dx:40,dy:-14};
// One steady shot from the dining side, plan cm from his knees (y is height, z is the plan's y).
const VIEW={aim:{dx:15,y:50,dy:-75},eye:{dx:-185,y:148,dy:-75}};
// Over the bowls from the room's side, near enough to see both faces and what is in the bowls.
const BOWLS={aim:{x:492,y:20,z:474},eye:{x:578,y:88,z:432}};
const shot=at=>({aim:{x:at.x+VIEW.aim.dx,y:VIEW.aim.y,z:at.y+VIEW.aim.dy},eye:{x:at.x+VIEW.eye.dx,y:VIEW.eye.y,z:at.y+VIEW.eye.dy}});
// The welcome is framed wide from its first moment (fpv.js cuts to it once).
const WELCOME={...shot(KNEEL),cut:true};
const WAIT={x:KNEEL.x+BEYOND.x,y:KNEEL.y+BEYOND.y};
const clamp01=t=>Math.max(0,Math.min(1,t)),ramp=t=>{t=clamp01(t);return t*t*(3-2*t);};
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const yawTo=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);          // fpv yaw: 0 faces -y

/** Seconds per part. Wet means after rain: longer, and the back is towelled. */
export function timings(wet){
  return wet?{front:1.8,hind:1.1,back:3}:{front:1.2,hind:.8,back:0};
}

/** 迎接: both run to him, the first one (瑪吉) jumps round, then he bends and pets one after the other.
 * `together`: they walked home with him, so instead they shake off and look up at him. */
export function greeting([first,second],together=false){
  const steps=[{id:'greetAt',dog:first,mate:second,lag:together?0:.8},together?{id:'shake',dog:first,dur:2.6}:{id:'hop',dog:first,dur:3},
    {id:'stoop',dur:.9},{id:'greetPet',dog:first,dur:3.2}];
  if(second)steps.push({id:'seat',dog:second,back:true},{id:'greetPet',dog:second,dur:3.2});
  steps.push({id:'rise',dur:.8});
  return steps;
}

/** The parts of a care scene in order. Pure, so the order can be tested without a page. */
export function plan(kind,dogs,wet){
  if(kind==='greet')return greeting(dogs);
  const t=timings(wet),steps=[];
  if(kind==='home')steps.push({id:'arrive'},{id:'hang',dur:1.8});
  steps.push({id:'kneelAt'},{id:'take',dur:1.1});
  for(const dog of dogs){
    steps.push({id:'seat',dog,back:kind==='brush'});
    if(kind==='brush')steps.push({id:'brush',dog,dur:7});
    else{
      for(const paw of ['frontL','frontR'])steps.push({id:'paw',dog,paw,dur:t.front});
      steps.push({id:'turn',dog});
      for(const paw of ['hindL','hindR'])steps.push({id:'paw',dog,paw,dur:t.hind});
      if(t.back)steps.push({id:'seat',dog,back:true},{id:'towelBack',dog,dur:t.back});
    }
  }
  steps.push({id:'put',dur:1.1},{id:'rise',dur:.8});
  if(kind==='home')steps.push({id:'drink',dur:2});
  return steps;
}


function homeSteps(kind,dogs,wet,greet){
  const steps=plan(kind,dogs,wet);
  if(greet&&kind==='home'){
    steps.splice(steps.findIndex(s=>s.id==='kneelAt'),0,...greeting(dogs,true));
    steps.splice(steps.findIndex(s=>s.id==='drink'),0,{id:'feed',dur:8});
  }
  return steps;
}

/** The controller. `ctx`: fpv, brain(), groups, cx, cy, resume() (normal life), stopPlay(). `props` may be null. */
export function createCare(ctx,props=null){
  ctx.cx??=0;ctx.cy??=0;
  let steps=[],index=-1,age=0,total=0,ticket=null,kind='',wet=false,dogs=[],knelt=null,face=0,holds=new Set();
  let optionsGreet=false,drinking=null,greeted=false,kneel=0,gesture=null,lift=null,lifted=0,lastLift=null,walking=null,halt=null,afterLife=false;
  const released=createPetRelease();
  const T=ctx.T,target=T?new T.Vector3():{},other=T?new T.Vector3():{},normal=T?new T.Vector3(0,1,0):null;
  const out={phase:'pet',age:0,bend:0,weight:0,hand:0,target:null,normal:null,face:0,look:{x:0,y:0},reaches:[]};
  const holdReach={side:'L',target:other,weight:0,style:'cup'},hookReach={side:'R',target,weight:0,style:'clip'};
  const step=()=>steps[index];
  const pose=id=>ctx.brain()?.poses.find(p=>p.id===id);
  const active=()=>index>=0;
  const quiet=()=>!!ctx.hour&&quietHour(ctx.hour());

  function end(state,reason){
    if(!active())return;
    const b=ctx.brain();
    index=-1;steps=[];lift=null;outfitChoice.cameIn(false);gesture=null;halt?.();halt=null;walking=null;
    for(const token of holds)b?.playEnd(token);holds.clear();
    if(greeted)for(const id of dogs)b?.playRelease?.(id);greeted=false;
    props?.reset();
    const t=ticket;ticket=null;
    if(t&&t.state==='running'){t.stop=()=>{};if(state==='done')t.done();else if(state==='cancel')t.cancel();else t.fail(reason);}
    if(state==='done'&&afterLife)ctx.resume?.();
  }
  // Dogs are only ever moved through the brain, each with a token so 停止 lets go of them.
  function move(id,point,heading,state='sit',speed=92){
    const b=ctx.brain(),p=pose(id);if(!b||!p)return null;
    const spot=point.entry?point:b.playPoint(point);if(!spot)return null;   // a bowl dock is exact (dog_brain.js bowlFor)
    // Not `heading`: the brain would turn her to it while she is still walking, and she would never get there.
    const token={care:id,spot,facing:heading,pose:state,arrived:false};
    if(dist(p,spot)<7){token.arrived=true;b.playHold(id,heading,state,false,token);}
    else if(!b.playMove(id,spot,speed,token))return null;
    holds.add(token);return token;
  }
  function settle(){
    const b=ctx.brain();
    for(const token of holds){
      if(token.arrived||!b.ownsMove(token))continue;
      const p=pose(token.care);
      if(p?.playArrived){token.arrived=true;b.playHold(token.care,token.facing,token.pose,false,token);}
    }
  }
  const spotFor=()=>({x:knelt.x,y:knelt.y-REACH});
  const at=side=>({x:knelt.x+side.x,y:knelt.y+side.y});

  function walk(goal){
    if(ctx.fpv.playOwner&&dist(ctx.fpv.playOwner,goal)<9){walking={goal,done:true};return true;}
    halt=ctx.fpv.walkOwner?.(goal)||null;
    if(!halt)return false;
    walking={goal};return true;
  }
  function come(s){
    if(!(s.token=move(s.dog,spotFor(),s.back?0:Math.PI/2,s.back?'stand':'sit',greeted?130:92)))end('fail','狗狗走不過來，請清出通道');
  }
  // To the bowls as soon as nothing more is wanted of them, while he is still putting the towel back.
  function toBowls(state='drink'){
    const b=ctx.brain();
    return IDS.filter(id=>pose(id)).map(id=>{const bowl=b?.bowlFor(id);return bowl&&move(id,bowl.point,bowl.heading,state);}).filter(Boolean);
  }
  function enter(s){
    age=0;lift=null;
    const owner=ctx.fpv.playOwner;
    switch(s.id){
      case 'greetAt':{
        greeted=true;ctx.door?.();out.view=kind==='greet'?WELCOME:shot(KNEEL);
        if(!walk(KNEEL))return end('fail','主人走不到玄關，請先移開通道上的東西');
        // They run; 瑪吉 sets off at once, 莎拉 a moment later.
        if(!(s.token=move(s.dog,{x:KNEEL.x,y:KNEEL.y-REACH},0,'stand',170)))return end('fail',NAMES[s.dog]+'走不過來，請清出通道');
        break;
      }
      case 'hop':case 'shake':knelt={x:owner.x,y:owner.y};face=0;break;
      case 'put':if(kind==='home')drinking=toBowls(steps.some(v=>v.id==='feed')?'eat':'drink');break;
      case 'arrive':{
        if(!walk(AT_HOOKS))return end('fail','主人走不到玄關，請先移開通道上的東西');
        // The dogs make their own way to where they will be looked after. Coming in one behind the
        // other, the one ahead goes first and farther, and the other sets off once there is room.
        const [a,b]=dogs.map(pose),close=a&&b&&dist(a,b)<ROOM;
        if(close&&dist(b,KNEEL)<dist(a,KNEEL)){dogs=[dogs[1],dogs[0]];steps=[...steps.slice(0,index),...homeSteps(kind,dogs,wet,optionsGreet)];}
        move(dogs[0],{x:KNEEL.x,y:KNEEL.y-REACH-20},Math.PI/2);
        if(close)step().follow=dogs[1];
        else if(dogs[1])move(dogs[1],WAIT,aim(WAIT,KNEEL));
        break;
      }
      case 'hang':face=yawTo(owner,HOOKS);out.view=shot(KNEEL);props?.hang(false);break;
      case 'kneelAt':
        if(!walk(KNEEL))return end('fail','主人走不到那裡，請先移開通道上的東西');
        break;
      case 'take':knelt={x:owner.x,y:owner.y};face=0;out.view=shot(knelt);props?.place(knelt,BASKET);break;
      case 'seat':{
        // The one in front of him moves aside first; only then does the next one walk in, never through her.
        const mine=spotFor(),mate=pose(IDS.find(id=>id!==s.dog)),me=pose(s.dog);
        s.mate=null;s.token=null;
        if(mate&&me&&dist(mate,knelt)<260){
          // She goes to the waiting place the next one is not coming from.
          const side=dist(me,at(ASIDE))<=dist(me,at(BEYOND))?BEYOND:ASIDE,spot=at(side),rest=greeted?'stand':'down';
          if(dist(mate,mine)<48)s.mate=move(mate.id,spot,aim(spot,knelt),rest);
          else if(!ctx.brain().isPlaying(mate.id))move(mate.id,spot,aim(spot,knelt),rest);
        }
        if(!s.mate)come(s);
        break;
      }
      case 'turn':
        // Her rear to him, so he can reach both hind paws.
        if(!(s.token=move(s.dog,spotFor(),-Math.PI/2,'stand')))return end('fail','狗狗走不過來，請清出通道');
        break;
      case 'feed':s.tokens=drinking??toBowls('eat');break;
      case 'drink':
        s.tokens=drinking??toBowls();
        for(const token of s.tokens)if(token.arrived&&ctx.brain().ownsMove(token)){
          token.pose='drink';ctx.brain().playHold(token.care,token.facing,'drink',false,token);
        }
        break;
    }
  }
  function next(){
    index++;
    if(index>=steps.length)return end('done');
    const s=step();
    if(ticket)ticket.progress(label(s));
    enter(s);
  }
  function label(s){
    const who=NAMES[s.dog]||'';
    return {greetAt:'瑪吉和莎拉跑到門口',hop:who+'繞著跳',shake:'抖抖毛，抬頭看你',stoop:'彎下身',greetPet:'摸摸'+who,ready:'先放下手上的事',arrive:'回到玄關',hang:'掛好牽繩和胸背',kneelAt:'走到門邊',take:kind==='brush'?'拿梳子':'拿小毛巾',seat:who+'過來',turn:who+'轉個身',
      paw:'幫'+who+'擦腳',brush:'幫'+who+'梳毛',towelBack:'幫'+who+'擦背',put:kind==='brush'?'梳子放回去':'毛巾放回去',rise:'起身',feed:'吃飯',drink:'喝水'}[s.id];
  }

  function start(what,options={}){
    const b=ctx.brain(),fpv=ctx.fpv,list=options.dogs??IDS;
    if(!fpv.playOwner||!b?.playMove||b.guiding)return '請先回到室內';
    const here=list.filter(id=>pose(id));
    if(!here.length)return '狗狗目前不在場';
    end('cancel');ctx.stopPlay?.();(fpv.releaseOwner??fpv.stopOwner)?.call(fpv);drinking=null;
    kind=what;optionsGreet=!!options.greet;wet=!!options.wet;dogs=here;knelt={x:fpv.playOwner.x,y:fpv.playOwner.y};kneel=0;total=0;
    afterLife=options.resume??true;out.view=null;
    steps=[{id:'ready'},...homeSteps(kind,dogs,wet,options.greet)];
    outfitChoice.cameIn(kind==='home');
    ticket=options.ticket??null;
    if(ticket)ticket.stop=()=>{ticket=null;cancel();};
    next();
    return '';
  }
  // Broken off half way: the hands come away and he straightens, as when a petting is broken off.
  function cancel(){
    if(!active())return;
    end('cancel');
  }
  function skip(){
    if(!active())return;
    afterLife=true;end('done');
  }

  const pawName=(rig,paw)=>{
    // Which of her legs is on his left or right now: ask where they are, not which way she faces.
    const front=paw.startsWith('front'),names=['near','far'].map(s=>(front?'front-':'rear-')+s+'-hip');
    const x=name=>props.pawWorld(rig,name,other)?.x??0;
    const [a,b]=names.sort((p,q)=>x(p)-x(q));
    return paw.endsWith('L')?a:b;
  };

  // One frame. Called after the dogs have been posed and before his body is.
  function tick(dt){
    if(!active()){
      const g=released.release(dt);
      if(g){ctx.fpv.setPlayActor({gesture:g});}
      return;
    }
    const s=step(),owner=ctx.fpv.playOwner,b=ctx.brain();
    age+=dt;
    if(!owner||!b||b.guiding)return end('fail','目前不在室內活動');
    const holding=ctx.fpv.workoutState?'運動收操':ctx.fpv.ownerSettling||(ctx.busy?.()?'收好手上的東西':null);
    if(s.id==='ready'){
      // He finishes what he holds first; what he does meanwhile is not a reason to give up.
      const g=released.release(dt);
      if(g)ctx.fpv.setPlayActor({gesture:g});
      // The welcome is framed wide from its first moment: one cut, and his own choice of view still wins.
      else if(kind==='greet'){
        Object.assign(out,{view:WELCOME,phase:'',bend:0,weight:0,hand:0,target:null,normal:null});out.reaches.length=0;
        out.look.x=KNEEL.x;out.look.y=KNEEL.y;out.face=owner.yaw;
        ctx.fpv.setPlayActor({gesture:out});
      }
      if(!holding)next();
      else if(age>25)end('fail','主人還在'+holding+'，請稍後再試');
      return;
    }
    total+=dt;
    if(total>120)return end('fail','花太久了，先到這裡');
    // Someone else took him or a dog: give way at once.
    const walkingStep=s.id==='arrive'||s.id==='kneelAt'||s.id==='greetAt'||s.id==='drink'||s.id==='feed',upright=walkingStep||s.id==='hang';
    if(!upright&&(dist(owner,knelt)>3||ctx.fpv.walkPath))return end('fail','主人走開了');
    if(ctx.fpv.workoutState)return end('fail','主人去運動了');
    if(ctx.busy?.())return end('fail','主人去做別的事了');
    for(const token of holds)if(!b.ownsMove(token)&&!b.isPlaying(token.care))holds.delete(token);
    settle();
    if(s.id==='feed'){
      props?.hideFood?.();
      for(const token of s.tokens)if(token.arrived&&b.ownsMove(token)&&dist(pose(token.care),token.spot)<12){
        token.ate=(token.ate||0)+dt;   // each empties its own bowl, whether or not the other has come
        props?.food?.(token.care,token.spot,token.facing,Math.max(0,1-token.ate/s.dur));
      }
    }else props?.hideFood?.();
    // Tail going and eyes up at him for as long as the welcome lasts.
    if(greeted&&s.id!=='shake')for(const id of dogs)b.playGreet?.(id,{x:owner.x,y:owner.y,height:150});
    if(s.dog&&!b.isPlaying(s.dog)&&(s.token||s.id!=='seat'))return end('fail',NAMES[s.dog]+'跑開了');
    gesture=null;lift=null;out.reaches.length=0;out.target=null;out.normal=null;out.hand=0;out.weight=0;
    out.bend=kneel;out.age=total;out.face=face;out.phase='pet';out.lean=0;
    let done=false;
    switch(s.id){
      case 'arrive':case 'kneelAt':
        if(walking?.done||dist(owner,walking.goal)<9&&!ctx.fpv.walkPath||age>20){
          if(age>20&&dist(owner,walking.goal)>40)return end('fail','主人走不到那裡，請先移開通道上的東西');
          halt=null;done=true;
        }
        if(s.follow&&(done||age>3||dist(pose(dogs[0]),pose(s.follow))>=ROOM)){move(s.follow,WAIT,aim(WAIT,KNEEL));s.follow=null;}
        break;
      case 'greetAt':{
        const second=s.mate;
        if(second&&!s.sent&&age>=s.lag){s.sent=true;move(second,{x:KNEEL.x-55,y:KNEEL.y-105},aim({x:KNEEL.x-55,y:KNEEL.y-105},KNEEL),'stand',140);}
        const there=(walking?.done||dist(owner,walking.goal)<9&&!ctx.fpv.walkPath)&&s.token.arrived;
        if(there||age>14){
          if(age>14&&dist(owner,walking.goal)>40)return end('fail','主人走不到玄關，請先移開通道上的東西');
          halt=null;done=true;
        }
        out.look.x=pose(s.dog).x;out.look.y=pose(s.dog).y;out.face=face;gesture=out;out.phase='';out.bend=0;break;
      }
      case 'hop':{
        // Two high turns in the air, crouching before and after. From 21:00 to 06:00 she only wags.
        const d=pose(s.dog);
        if(!quiet()&&!s.leapt){s.leapt=true;b.playTrick?.(s.dog,'spin',{leap:LEAP});}
        out.phase='';out.bend=0;out.look.x=d.x;out.look.y=d.y;face=out.face=yawTo(owner,d);gesture=out;
        done=age>=(quiet()?1.2:s.dur);break;
      }
      case 'shake':{
        // Coats first, then both sit back and look up at him.
        for(const id of dogs)b.playGreet?.(id,{x:owner.x,y:owner.y,height:150},age<1.4?'shake':'gaze');
        const d=pose(s.dog);
        out.phase='';out.bend=0;out.look.x=d.x;out.look.y=d.y;face=out.face=yawTo(owner,d);gesture=out;done=age>=s.dur;break;
      }
      case 'stoop':
        kneel=ramp(age/s.dur);out.bend=kneel;out.look.x=knelt.x;out.look.y=knelt.y-REACH;gesture=out;done=age>=s.dur;break;
      case 'hang':{
        // Reach up to the rail, hang them, and the hand comes back.
        const w=ramp(age/.6)*ramp((s.dur-age)/.6);
        if(props){props.hookPoint(target);hookReach.weight=w;out.reaches.push(hookReach);}
        out.phase='';out.weight=w;out.normal=null;gesture=out;
        if(age>1.1)props?.hang(true);
        out.look.x=HOOKS.x;out.look.y=HOOKS.y;
        done=age>=s.dur;break;
      }
      case 'take':case 'put':{
        kneel=s.id==='take'?ramp(age/.9):1;
        const w=ramp(age/.45)*ramp((s.dur-age)/.45);
        out.bend=kneel;out.look.x=knelt.x;out.look.y=knelt.y-REACH;
        if(props){
          props.basketPoint(target);normal.set(0,1,0);out.target=target;out.normal=normal;out.weight=out.hand=w;
        }
        props?.tool(kind==='brush'?'brush':'towel',s.id==='take'?age>.55:age<.55);
        gesture=out;done=age>=s.dur;break;
      }
      case 'seat':case 'turn':{
        if(!s.token){
          if(dist(pose(s.mate.care),spotFor())>48||age>4)come(s);
          if(!active())return;
        }
        const d=pose(s.dog);
        out.look.x=d.x;out.look.y=d.y;out.face=yawTo(owner,d);gesture=out;
        done=!!s.token?.arrived&&age>(s.id==='turn'?.9:.5)||age>9;
        if(age>9&&(!s.token||dist(d,s.token.spot)>30))return end('fail','狗狗走不過來，請清出通道');
        break;
      }
      case 'paw':case 'brush':case 'towelBack':case 'greetPet':{
        const d=pose(s.dog),rig=ctx.groups.get(s.dog),w=ramp(age/.35)*ramp((s.dur-age)/.25);
        out.look.x=d.x;out.look.y=d.y;
        if(props&&rig){
          if(s.id==='paw'){
            s.leg??=pawName(rig,s.paw);
            lift={id:s.dog,leg:s.leg,amount:ramp(age/.45)*ramp((s.dur-age)/.3)};
            out.lean=BOW*lift.amount;
            props.liftPaw(rig,s.leg,lift.amount);
            props.pawWorld(rig,s.leg,other);
            // His left hand under her paw, the towel over it in his right, rubbing.
            target.copy(other);target.y+=2.4;target.x+=Math.sin(age*9)*1.8*w;target.z+=Math.cos(age*9)*1.2*w;
            other.y-=1.6;holdReach.weight=w;out.reaches.push(holdReach);
            normal.set(.25,1,0).normalize();
          }else{
            // Long strokes from her shoulders to her rump, lifted on the way back.
            out.lean=BOW*w;
            const n=s.id==='brush'?5:s.id==='greetPet'?4:3,u=(age/s.dur*n)%1,along=u<.72?u/.72:1-(u-.72)/.28;
            props.backPoint(rig,ramp(along),target,normal);
            if(u>=.72)target.y+=5*Math.sin(Math.PI*(u-.72)/.28);
          }
          out.target=target;out.normal=normal;out.hand=out.weight=w;
        }
        gesture=out;done=age>=s.dur;break;
      }
      case 'rise':
        kneel=1-ramp(age/s.dur);out.bend=kneel;out.phase='pet';
        out.look.x=knelt.x;out.look.y=knelt.y-REACH;gesture=out;done=age>=s.dur;break;
      case 'feed':case 'drink':
        // Time at the bowl counts from when they get there.
        if(s.tokens.every(t=>t.arrived))s.there=(s.there||0)+dt;
        out.view=BOWLS;out.phase='';out.bend=0;out.look.x=BOWLS.aim.x;out.look.y=BOWLS.aim.z;gesture=out;
        done=s.there>=s.dur||age>14;break;
    }
    if(gesture){
      // Empty hands still need a low point in front of him, or he would half stand up between parts.
      if(!gesture.target&&gesture.bend>0){
        target.set?.(owner.x-ctx.cx+Math.sin(face)*30,22,owner.y-ctx.cy-Math.cos(face)*30);
        normal?.set(0,1,0);gesture.target=target;gesture.normal=normal;
      }
      released.keep(gesture,gesture.age);
    }
    // Walking about he is left to the walk; otherwise the gesture carries his face, look and hands.
    // (Walking, the body ignores it; only the camera reads it.)
    ctx.fpv.setPlayActor(gesture&&(!walkingStep||s.id==='drink'||s.id==='feed'||s.id==='greetAt')?{gesture}:null);
    if(done)next();
  }
  return {
    start,cancel,skip,tick,
    get active(){return active();},
    get stepId(){return active()?step().id:'';},
    get dog(){return active()?step().dog??null:null;},
    get wet(){return wet;},
    get lift(){return lift;},
    get elapsed(){return total;},
    /** Contact test and pictures: where the hands should be. */
    contacts:()=>({target,other}),
  };
}

// --- the page: props, paws, the walk home and the voice command -----------------------------------
// The meshes right under `group` become one per material; groups in `keep` move on their own.
function merged(T,group,keep=[]){
  const sets=new Map();
  for(const child of [...group.children]){
    if(keep.includes(child)||!child.isMesh)continue;
    child.updateMatrix();
    const part=child.geometry.index?child.geometry.toNonIndexed():child.geometry.clone();
    part.applyMatrix4(child.matrix);
    let set=sets.get(child.material);
    if(!set)sets.set(child.material,set={position:[],normal:[]});
    for(const name of ['position','normal'])for(const v of part.attributes[name].array)set[name].push(v);
    part.dispose();child.geometry.dispose();group.remove(child);
  }
  for(const [material,set] of sets){
    const geometry=new T.BufferGeometry();
    for(const name of ['position','normal'])geometry.setAttribute(name,new T.Float32BufferAttribute(set[name],3));
    const mesh=new T.Mesh(geometry,material);mesh.castShadow=true;mesh.raycast=()=>{};group.add(mesh);
  }
  return group;
}
export function createProps(T,scene,cx,cy){
  const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.85});
  const wood=mat(0x9a6b42),towelMat=mat(0x9fc3d6),stripe=mat(0xf2ede2),rope=mat(0xb8433a),pink=mat(0x3f7f93),wicker=mat(0xc9a26a),dark=mat(0x3c2f26);
  const add=(parent,geo,m,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=true;o.raycast=()=>{};parent.add(o);return o;};
  const root=new T.Group();root.name='dog-care-props';root.userData.excludeFromAR=true;scene.add(root);
  // A short rail by the door with both leashes and harnesses on it.
  const rail=new T.Group();rail.position.set(HOOKS.x-cx,0,HOOKS.y-cy);root.add(rail);
  add(rail,new T.BoxGeometry(2,5,46),wood,0,112,0);
  for(const z of [-16,16])add(rail,new T.CylinderGeometry(.9,.9,6,8),dark,-3,111,z).rotation.z=Math.PI/2;
  const hung=new T.Group();hung.name='dog-care-hung-leads';rail.add(hung);
  // A lead looped over its peg, a metal swivel clip, and the harness hanging from it.
  const loop=(m,pts,radius,x)=>add(hung,new T.TubeGeometry(new T.CatmullRomCurve3(
    pts.map(([py,pz,px=0])=>new T.Vector3(x+px,py,pz)),true),48,radius,5,true),m);
  [[-16,rope,1],[16,pink,-1]].forEach(([z,m,s])=>{
    loop(m,[[112,z],[104,z-3.4],[90,z-2.2,.6],[76,z-.6],[68,z+1.2*s],[76,z+1],[91,z+3.4,-.6],[105,z+2.6]],.75,-4);
    loop(m,[[108,z+.4],[96,z+4.6*s],[82,z+5.4*s],[79,z+3.6*s],[93,z+1.6*s]],.6,-3.4);
    add(hung,new T.CylinderGeometry(.9,.9,4.6,8),dark,-4,66.5,z+1.2*s);
    add(hung,new T.TorusGeometry(1.4,.4,5,10),dark,-4,63.4,z+1.2*s).rotation.y=Math.PI/2;
    loop(m,[[63,z+1.2*s],[58,z-5],[50,z-6.4],[46,z-1],[52,z+1.2],[46,z+4],[51,z+7],[59,z+5]],1.25,-4.2);
    add(hung,new T.BoxGeometry(1,5.5,6.5),m,-4.4,52,z+.6);
  });
  const foodMat=mat(0x996037),foodGeo=new T.CylinderGeometry(1,1,1,16);
  const food=[0,1].map(()=>{const m=add(root,foodGeo,foodMat);m.visible=false;return m;});
  function showFood(id,point,heading,amount){
    const m=food[IDS.indexOf(id)];if(!m)return;
    m.visible=!!point&&amount>0;
    if(!m.visible)return;
    m.position.set(point.x+Math.cos(heading)*Math.sqrt(29**2-6**2)-cx,15.6+amount*.65,
      point.y+Math.sin(heading)*Math.sqrt(29**2-6**2)-cy);
    m.rotation.y=-heading+Math.PI/2;m.scale.set(9,amount*1.3,5);
  }
  function hideFood(){for(const m of food)m.visible=false;}
  // A low basket beside his right knee keeps the towel and the brush.
  const basket=new T.Group();root.add(basket);
  add(basket,new T.CylinderGeometry(11,9,11,20,1,true),wicker,0,5.5,0).material.side=T.DoubleSide;
  add(basket,new T.CylinderGeometry(9,9,1,20),wicker,0,.5,0);
  add(basket,new T.TorusGeometry(11,.9,6,24),wood,0,11,0).rotation.x=Math.PI/2;
  const towel=()=>{const g=new T.Group();add(g,new T.BoxGeometry(15,2.2,11),towelMat);add(g,new T.BoxGeometry(11,1.8,9),towelMat,1,1.8,0);add(g,new T.BoxGeometry(15.2,.5,1.4),stripe,0,1.2,3.6);add(g,new T.BoxGeometry(14,8,1.4),towelMat,0,-3.2,-5.6);add(g,new T.BoxGeometry(14,6,1.4),towelMat,0,-2.2,5.6);return g;};
  const brush=()=>{const g=new T.Group();add(g,new T.BoxGeometry(10,2.6,5),wood,0,1.4,0);add(g,new T.BoxGeometry(8.6,2,4),dark,0,-.8,0);add(g,new T.BoxGeometry(6,1.6,2.2),wood,-7.5,1.6,0);return g;};
  const spare={towel:merged(T,towel()),brush:merged(T,brush())},held={towel:merged(T,towel()),brush:merged(T,brush())};
  spare.towel.position.set(-2,9,-1);spare.brush.position.set(3,12.5,3);spare.brush.rotation.y=.7;
  basket.add(spare.towel,spare.brush);
  for(const o of Object.values(held)){o.visible=false;root.add(o);}
  // One draw call per colour, not one per part.
  merged(T,hung);merged(T,basket,[spare.towel,spare.brush]);merged(T,rail,[hung]);
  const home={x:KNEEL.x+BASKET.dx,y:KNEEL.y+BASKET.dy};
  const place=(at)=>basket.position.set(at.x-cx,0,at.y-cy);
  place(home);
  let holding='';

  // The lowest points of a leg, kept in the hip's own frame: that is her paw.
  const paws=new WeakMap(),v=new T.Vector3(),inv=new T.Matrix4(),rel=new T.Matrix4();
  function pawLocal(hip){
    let p=paws.get(hip);if(p)return p;
    hip.updateWorldMatrix(true,true);inv.copy(hip.matrixWorld).invert();
    const pts=[];
    hip.traverse(o=>{
      if(!o.isMesh||o.isInstancedMesh)return;
      rel.multiplyMatrices(inv,o.matrixWorld);
      const a=o.geometry.attributes.position;
      for(let i=0;i<a.count;i++)pts.push(v.fromBufferAttribute(a,i).applyMatrix4(rel).clone());
    });
    p=new T.Vector3();
    if(pts.length){
      const low=Math.min(...pts.map(q=>q.y)),sole=pts.filter(q=>q.y<low+3);
      for(const q of sole)p.add(q);p.divideScalar(sole.length);
    }
    paws.set(hip,p);return p;
  }
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),from=new T.Vector3(),hits=[],skins=new WeakMap();
  function back(rig){
    let list=skins.get(rig);
    if(!list){list=[];rig.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&!/fins|whisk|harness|leg|tail|head|ear/i.test(o.name))list.push(o);});skins.set(rig,list);}
    return list;
  }
  const api={
    root,
    food:showFood,hideFood,
    hang(on){hung.visible=on;},
    place(owner,offset){place({x:owner.x+offset.dx,y:owner.y+offset.dy});},
    hookPoint(out){return out.set(HOOKS.x-cx-5,106,HOOKS.y-cy);},
    basketPoint(out){return out.set(basket.position.x,14,basket.position.z);},
    tool(name,inHand){holding=inHand?name:'';for(const k in held){held[k].visible=k===holding;spare[k].visible=k!==holding;}},
    reset(){hideFood();api.tool('',false);place(home);hung.visible=true;},
    pawWorld(rig,leg,out){const hip=rig.getObjectByName(leg);if(!hip)return null;hip.updateWorldMatrix(true,false);return hip.localToWorld(out.copy(pawLocal(hip)));},
    // The rig sets its legs afresh every frame, so this is added on top and leaves nothing behind.
    liftPaw(rig,leg,amount){
      const hip=rig.getObjectByName(leg);if(!hip)return;
      pawLocal(hip);
      const front=leg.startsWith('front');
      hip.rotation.z+=(front?LIFT.front:LIFT.hind)*amount;hip.scale.y*=1-(front?.14:.1)*amount;
      hip.updateWorldMatrix(false,true);
    },
    // t 0..1 from her shoulders to her rump, on top of the coat.
    backPoint(rig,t,out,normal){
      rig.updateWorldMatrix(true,true);
      const x=13-27*t;
      rig.localToWorld(from.set(x,90,0));
      ray.set(from,down);hits.length=0;ray.intersectObjects(back(rig),false,hits);
      if(hits.length)out.copy(hits[0].point);else rig.localToWorld(out.set(x,34,0));
      out.y+=1.2;normal.set(0,1,0);
      return out;
    },
    // The towel or brush rides in the palm of his right hand.
    follow(hand){
      if(!holding||!hand)return;
      const o=held[holding];
      hand.updateWorldMatrix(true,false);
      hand.localToWorld(o.position.set(0,.2,-.11));
      hand.getWorldQuaternion(o.quaternion);o.rotateX(-Math.PI/2);
    },
  };
  return api;
}

const SEEN='home3d-last-seen',AWAY=4*3600e3;   // this long away and coming back is coming home

export function restoreRailOnStop(props,care,target=globalThis){
  const restore=()=>{if(!care.active)props.hang(true);};
  target.addEventListener?.('home3d:walk-stopped',restore);
  return ()=>target.removeEventListener?.('home3d:walk-stopped',restore);
}

export function installCare({T,host,scene,groups,cx,cy,fpv,play,brain,wetNow,door,cameHome,elsewhere,items,M,clock=()=>new Date()}){
  const props=createProps(T,scene,cx,cy);
  const resume=()=>{
    const stage=host;
    if(stage.dataset.fpvLife!=='1')stage.querySelector('.quick [data-action="life"]')?.click();
  };
  const care=createCare({T,fpv,brain,groups,cx,cy,resume,door,stopPlay:()=>play?.game?.stop(),
    busy:()=>!!play?.game?.phase||!!fpv.ownerActivity,hour:()=>wash.hour()},props);
  // A stopped walk restores the room before the next render tick.
  restoreRailOnStop(props,care);
  const wash=installBath({T,host,scene,groups,cx,cy,fpv,play,brain});
  const hold=installCarry({T,host,groups,cx,cy,fpv,play,brain,items,free:p=>{const q=brain()?.playPoint(p);return !!q&&Math.hypot(q.x-p.x,q.y-p.y)<22;}});
  // 換水 (dog_water.js), fetched once the care is in: from then on the bowl stands there.
  let water=null;
  const loading=M&&import('./dog_water.js').then(m=>water=m.createWater({T,scene,fpv,brain,cx,cy,M,items,hour:()=>wash.hour(),stopPlay:()=>play?.game?.stop()})).catch(e=>console.warn('dog water',e));
  function freshWater(){
    care.cancel();wash.bath.cancel();hold.carry.cancel();
    return command('care','狗狗 → 換水',t=>{
      if(!fpv.active)fpv.setActive(true,{avatar:true});
      if(!fpv.active)return t.fail('請先進入走動模式');
      let tries=0;
      const go=()=>{
        if(t.state!=='running')return;
        if((!water||!fpv.playOwner||!brain()||!fpv.playHand)&&tries++<80)return void setTimeout(go,100);
        const why=water?water.start(t):'這裡還不能換水';
        if(why)t.fail(why);
      };
      loading?loading.then(go):go();
    },'care');
  }
  // One thing at a time, and the page asks only whether any care is going on.
  // coming: the walk is over and the welcome has not started yet; a running list waits for it.
  let coming=false;
  const any=Object.create(care,{active:{get:()=>care.active||wash.bath.active||!!water?.active},coming:{get:()=>coming},waterWay:{get:()=>water?.way??null}});
  const button=globalThis.document?.createElement('button');
  if(button){
    button.type='button';button.textContent='略過照護 ▸▸';button.hidden=true;button.className='care-skip';
    const style=document.createElement('style');
    // On touch screens the round mic button is taller: sit above it, not on it.
    style.textContent='.care-skip{position:absolute;right:14px;bottom:96px;z-index:43;min-height:44px;padding:0 16px;border-radius:14px;border:1px solid #a46e4030;background:#fffaf2f0;color:#49361f;font:600 15px system-ui}'+
      '.care-skip[hidden]{display:none}html.as-touch .care-skip{bottom:116px}@media(any-pointer:coarse){.care-skip{bottom:116px}}';
    host.append(style);
    button.onclick=()=>{care.skip();wash.bath.skip();};
    button.addEventListener?.('click',()=>water?.cancel());host.append(button);
  }
  function run(what,dogs,options={}){
    // Another kind or another dog is another request, not the one already running shown again.
    const command=(key,...rest)=>send(key+':'+what+':'+dogs.join(),...rest);
    wash.bath.cancel();hold.carry.cancel();water?.cancel();
    const label=(dogs.length>1?'兩隻狗':NAMES[dogs[0]])+' → '+({brush:'梳毛',wipe:'擦腳',home:'回家照護',greet:'歡迎回家'})[what];
    return command('care',label,t=>{
      if(!fpv.active)fpv.setActive(true,{avatar:true});
      if(!fpv.active)return t.fail('請先進入走動模式');
      // The first frames indoors have no owner yet.
      let tries=0;
      const go=()=>{
        if(t.state!=='running')return;
        if((!fpv.playOwner||!brain()||!fpv.playHand)&&tries++<80)return void setTimeout(go,100);
        const why=care.start(what,{dogs,ticket:t,wet:options.wet??!!wetNow?.(),resume:true,greet:options.greet});
        if(why)t.fail(why);
      };
      go();
    },'care');
  }
  // 吃飯, 整理客廳 and 吸地板 in the menu (and 今天的安排) start the scene itself, with no home3d:order.
  let scenes=0;
  const startScene=fpv.startScene;
  if(startScene)fpv.startScene=function(...args){scenes++;return startScene.apply(this,args);};
  // Nobody is welcomed over a walk, a street view, the building view or AR, nor at night: the dogs sleep then.
  const atHome=()=>{
    const hour=(clock().getUTCHours()+8)%24;
    return hour>=6&&hour<21&&!elsewhere?.()&&!globalThis.document?.body?.matches?.('.journey-active,.street-mode,.tower-mode');
  };
  // He comes in at the door: the dogs run to him. After a finished walk the care follows.
  function comeIn(what,options){
    // Nothing he was told is broken off: no welcome while a list, exercise, game or care runs, or once
    // anything has been asked for while it was loading. (After a walk the list itself waits for it.)
    let ordered=false;const before=scenes;
    const asked=e=>{if(e?.moves!==false)ordered=true;};   // 開燈 does not need him or the dogs
    globalThis.addEventListener?.('home3d:order',asked);
    const busy=()=>ordered||scenes!==before||!!fpv.workoutState||!!play?.game?.phase&&!fpv.openingGame||care.active||wash.bath.active||
      what==='greet'&&(!!host.dataset?.homeList||!atHome());
    const leave=()=>{coming=false;globalThis.removeEventListener?.('home3d:order',asked);};
    if(busy())return leave();
    coming=what==='home';
    setTimeout(()=>{
      if(busy())return leave();
      if(!fpv.active)fpv.openLife?.();
      if(!fpv.active)return leave();
      let tries=0;
      const go=()=>{
        if(busy())return leave();
        // Just opened: nobody is welcomed before the room is on screen, or it all happens unseen.
        const shown=globalThis.document?.documentElement?.dataset;
        if(shown&&!shown.home3dDrawn&&tries++<300)return void setTimeout(go,100);
        // From the walk's own page the dogs are still on their way in: wait for them.
        if((!fpv.playOwner||!brain()||brain().guiding||!fpv.playHand)&&tries++<300)return void setTimeout(go,100);
        // Coming back through the door he is to be seen: third person, once the walk has let go of the camera.
        if(what==='home'&&fpv.followOwner?.()===false&&tries++<300)return void setTimeout(go,100);
        if(fpv.openingGame)play?.giveWay?.();   // the page had just opened with a game
        fpv.placeOwner?.({x:905,y:560,yaw:-Math.PI/2});
        leave();
        run(what,IDS,options);
      };
      go();
    },300);
  }
  const walked=wet=>comeIn('home',{wet,greet:true});
  globalThis.addEventListener?.('home3d:walk-end',e=>{if(e.detail?.finished)walked(e.detail.wet);});
  // Back after a long time away, or back through the door from the walk's own page.
  const store=globalThis.localStorage,page=globalThis.document;
  const stamp=()=>{try{store?.setItem(SEEN,String(Date.now()));}catch{}};
  const longAway=()=>{const last=Number(store?.getItem(SEEN));return !!last&&Date.now()-last>=AWAY;};
  if(store&&page){
    if(cameHome)walked();else if(longAway())comeIn('greet');
    stamp();
    page.addEventListener('visibilitychange',()=>{if(page.hidden)return stamp();if(longAway())comeIn('greet');stamp();});
    globalThis.addEventListener?.('pagehide',stamp);
    // No frame cost: a note once a minute while the page is looked at.
    globalThis.setInterval?.(()=>{if(!page.hidden)stamp();},60000);
  }
  return {
    care:any,props,run,bath:wash,carry:hold.carry,
    get holding(){return hold.carry.active;},
    /** kind: groom, wipe, bath (洗澡) or dry (吹毛); dog: 0 瑪吉, 1 莎拉, anything else both. */
    command:(kind,dog)=>{
      if(kind==='dogwater')return freshWater();
      water?.cancel();
      if(kind==='hold'||kind==='putdown'||kind==='lap'){
        if(kind==='hold'){care.cancel();wash.bath.cancel();}
        return hold.run(kind,dog);
      }
      hold.carry.cancel();
      if(kind==='together'){care.cancel();wash.bath.cancel();return host.homeTogether?host.homeTogether():command('together','一起看窗外',t=>t.fail('這裡看不到窗邊'),'care');}
      if(kind==='bath'||kind==='dry'){care.cancel();return wash.run(kind,dog);}
      return run(kind==='groom'?'brush':kind,dog===0||dog===1?[IDS[dog]]:IDS);
    },
    tick(dt){
      care.tick(dt);wash.tick(dt);hold.tick(dt);
      if(water){if(water.active&&(elsewhere?.()||globalThis.document?.body?.matches?.('.journey-active,.journey-starting')))water.cancel();water.tick(dt);}
      if(button&&button.hidden===any.active)button.hidden=!any.active;
    },
    render(){
      // Out on a walk the leads are on the dogs, not on the rail.
      if(!care.active)props.hang(!globalThis.document?.body.classList.contains('journey-active'));
      hold.render();props.follow(fpv.playHand);wash.render();
    },
  };
}
