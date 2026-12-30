import {BALL_RADIUS} from './dog_jaw.js';
import {command,distance} from './command_feedback.js';
import {dogCome} from './dog_come.js';
import {scentTrail,placeToy} from './dog_search.js';
import {installVoice} from './jrt_voice.js';
import {createPetStroke,createPetRelease,petHandWeight,PET_TIME,PET_LOOK} from './pet_stroke.js';
import {advanceOwner} from './owner_play.js';
import {stepThenThrow} from './fetch_step.js';
import {teasePlan,squeezeAt,teaseEvents} from './ball_squeak.js';

// Wander uses the same command bus as the menu. Its ticket is marked own
// before the next frame; a running unmarked ticket belongs to the user.
export const autonomousDogPlay=(phase,placing,ticket)=>
  !!phase&&!placing&&(ticket?.state!=='running'||!!ticket.own);
// Taking the ball back: he goes down on a knee first, then the dog lets go of it.
const GIVE_TIME=1.75,GIVE_LATER=.6;
// Plan coordinates are centimetres. Only the brain writes dog positions.
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const along=(a,angle,r)=>({x:a.x+Math.cos(angle)*r,y:a.y+Math.sin(angle)*r});
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const inside=p=>p&&p.x>=640&&p.x<=920&&p.y>=75&&p.y<=370;
const home={x:840,y:340,yaw:-Math.PI/2};
const ease=t=>t*t*(3-2*t);
export const fetchRiseBend=age=>1-ease(Math.min(1,Math.max(0,age/.9)));
// Petting: he stands this far from her (nearer and she is under his knee), and the whole
// scene is long enough to go down, stroke, lift the hand and only then stand up.
export const PET_REACH=66;
export {PET_TIME};
// She sits a little to the side of the petting (right) hand, not dead ahead.
const PET_SIDE=.12,TURN_NEAR=140;
export const faceDog=(owner,dog)=>Math.atan2(dog.x-owner.x,owner.y-dog.y)-PET_SIDE;
/** `turning`: he may turn to her first, so it does not matter which way he faces now. */
export function withinReach(player,dog,brain,turning=false){
  if(!player||!dog||dist(player,dog)>88)return false;
  const delta=aim(player,dog)-player.yaw+Math.PI/2;
  if(!turning&&Math.cos(delta)<.69)return false;
  for(let i=1;i<9;i++){
    const p=mix(player,dog,i/9),q=brain.playPoint(p);
    if(!q||dist(q,p)>14.2)return false;
  }
  return true;
}
/** Side view of the petting, so the hand, his face and her head are in the picture (plan cm,
 * scene x/z; `y` is the height). From his stroking (right) side unless a wall is much nearer
 * there; null when both sides are blocked. `clip(aim,dx,dz)` is the free part of the boom. */
export function petShot(owner,dog,clip=()=>1){
  const d=dist(owner,dog)||1,ux=(dog.x-owner.x)/d,uz=(dog.y-owner.y)/d;
  const mid=Math.min(d,PET_REACH)*.55, aim={x:owner.x+ux*mid,y:62,z:owner.y+uz*mid};
  // Right side first, then left, then from beyond her, at last over a shoulder.
  let best=null;
  for(const a of [1.25,-1.25,.7,-.7,1.8,-1.8,2.2,-2.2]){
    const x=(ux*Math.cos(a)-uz*Math.sin(a))*165,z=(uz*Math.cos(a)+ux*Math.sin(a))*165;
    const free=clip(aim,x,z);
    if(!best||free>best.free+.1)best={x,z,free};
    if(best.free>=.85)break;
  }
  if(best.free<.55)return null;
  return {aim,eye:{x:aim.x+best.x*best.free,y:128,z:aim.z+best.z*best.free}};
}

export function createDogPlay(){
  let brain,pack=[],phase='',age=0,idle=0,turn=0,petTurn=0,owner,goal,landing,from,back,finishBall,mode,auto=true,greet=true,knelt=false;
  let trail=[],bowls=[],barked=false,kneltAt=null;
  let sound=null,loadingSound=null;
  function warmSound(){
    if(sound){sound.unlockBallSqueak();return;}
    if(!loadingSound)loadingSound=import('./ball_squeak_live.js').then(m=>{sound=m;m.unlockBallSqueak();}).catch(()=>{loadingSound=null;});
  }
  let carryRetried=false;
  let planTease=null,throws=0,teaseCursor=0,eventsTease=null,teaseLook=null,invited=false,fetchSpots=null;
  const bark=(id,times)=>globalThis.CustomEvent&&globalThis.dispatchEvent?.(new CustomEvent('home3d:dog-cue',{detail:{id,action:'bark',times}}));
  const dog=()=>pack[0];
  const set=s=>{
    if(s==='pet'&&mode!=='fetch'&&brain.petClear?.(owner,dog())===false){stop();return;}
    phase=s;age=0;kneltAt=null;knelt=false;carryRetried=false;
    brain?.setSocialScene?.(s&&pack.length===1&&(mode==='call'||mode==='pet')?owner:null,
      s&&pack.length===1&&(mode==='call'||mode==='pet')?dog()?.id:'');
    if(s&&s!=='call'&&s!=='tease'&&s!=='lift'&&!(s==='ready'&&mode==='fetch')&&globalThis.dispatchEvent&&globalThis.CustomEvent)
      globalThis.dispatchEvent(new CustomEvent('home3d:dog-cue',{detail:{id:dog()?.id,action:s==='come'?'call':s,recall:s==='come'&&mode==='call'?pack.map(p=>p.id):null}}));
  };
  function stop(){
    sound?.stopBallSqueak();planTease=null;fetchSpots=null;
    if(phase)brain.playEnd(pack);
    pack=[];set('');idle=0;
  }
  function clearLine(a,b){
    const n=Math.ceil(dist(a,b)/8);
    for(let i=0;i<=n;i++){
      const p=mix(a,b,i/n),q=brain.playPoint(p);
      if(!q||dist(p,q)>14.2||!inside(q))return false;
    }
    return true;
  }
  function plan(){
    // Prefer a clear lane in front of the player. No throwing through furniture.
    const start=brain.playPoint(owner);
    if(!inside(start)||dist(start,owner)>48)return false;
    const facing=owner.yaw-Math.PI/2;
    let best=-Infinity;
    for(let k=0;k<16;k++){
      const a=facing+k*Math.PI/8;
      for(const r of [180,150,120,90]){
        const end=brain.playPoint(along(start,a,r)),len=end&&dist(start,end);
        if(!inside(end)||len<86||len>200||!clearLine(start,end))continue;
        const dir=aim(start,end),score=len+85*Math.cos(dir-facing);
        if(score<=best)continue;
        const approach=brain.playPoint(along(end,dir,-28));
        if(dist(approach,end)<15||dist(approach,end)>40)continue;
        best=score;goal=approach;landing=end;from=start;
      }
    }
    return best>-Infinity;
  }
  // `waiting` are dogs not called this time: nobody is sent to sit on them.
  function spots(waiting){
    const slots=[],dir=mode==='fetch'?aim(from,landing):owner.yaw-Math.PI/2;
    for(const side of [-1,1]){
      let pick,best=-Infinity;
      // With a dog already waiting, a second wider ring is there for tight corners.
      for(let i=0;i<(waiting.length?48:24);i++){
        const far=i>=24,a=dir+side*(.62+i*Math.PI/12),p=brain.playPoint(along(owner,a,far?100:mode==='pet'?PET_REACH:62));
        if(!inside(p)||dist(p,owner)<36||dist(p,owner)>(far?108:79)||slots.some(q=>dist(q,p)<53))continue;
        if(mode==='pet'&&brain.petClear?.(owner,p)===false)continue;
        const score=60*Math.cos(a-dir-side*.72)-(mode==='fetch'?Math.max(0,75-dist(p,goal)):0)
          -(far?130:0)-(waiting.some(d=>dist(d,p)<60)?300:0);
        if(score>best){pick=p;best=score;}
      }
      if(pick)slots.push(pick);
    }
    return slots;
  }
  function start(b,player,action='fetch',visible=()=>true,selected='',requested=null){
    stop();if(action==='fetch'||action==='invite')warmSound();throws=0;invited=action==='invite';brain=b;owner=player?{...player}:home;mode=action;
    if(!brain||brain.guiding||!inside(owner))return false;
    const dogs=brain.poses.filter(p=>visible(p.id)&&(!selected||p.id===selected));
    if(!dogs.length||(mode==='fetch'||mode==='invite')&&!plan())return false;
    if(action==='meal'){
      bowls=dogs.map(d=>brain.bowlFor(d.id));
      if(bowls.some(b=>!b)||bowls.length>1&&dist(bowls[0].point,bowls[1].point)<32)return false;
      pack=dogs;set('supper');
      for(const [i,d] of dogs.entries()){
        if(!brain.playMove(d.id,bowls[i].point,94,{polite:true})){stop();return false}
      }
      return true;
    }
    if(action==='search'){
      const d=dogs[turn%dogs.length];
      trail=scentTrail(brain,d.id,requested);
      if(!trail||!brain.playMove(d.id,trail[0],91,{layoutSensitive:true}))return false;
      pack=[d];turn++;set('search');return true;
    }
    if(action==='touch'){
      const target=dogs.find(p=>withinReach(owner,p,brain,!!selected));
      if(!target)return false;
      pack=[target];mode='pet';
      // Too near or too far for a soft hand: she comes to where he can reach her.
      let seat=brain.playPoint(along(owner,aim(owner,target),PET_REACH));
      let move=Math.abs(dist(owner,target)-PET_REACH)>10&&seat&&Math.abs(dist(owner,seat)-PET_REACH)<10;
      // No room to go down on that side (the table, the daybed): she comes round to one where there is.
      if(brain.petClear?.(owner,move?seat:target)===false){
        const clear=brain.petSpot?.(owner,target,PET_REACH);
        if(clear){seat=clear;move=true;}
      }
      const spot=move?seat:target;
      if(brain.petClear?.(owner,spot)===false||!brain.playHold(target.id,aim(target,owner),'sit')){
        pack=[];return false;
      }
      // Told to stay just where the other is to sit: let go, she finds a place beside them.
      const mate=brain.poses.find(p=>p.id!==target.id&&visible(p.id));
      if(mate&&dist(mate,spot)<=52&&brain.isPlaying?.(mate.id))brain.playEnd([mate]);
      if(move&&brain.playMove(target.id,seat,80,{polite:true}))set('come');
      else{brain.playHold(target.id,aim(target,owner),'sit');set('pet');}
      return true;
    }
    const seats=spots(brain.poses.filter(p=>visible(p.id)&&!dogs.includes(p)));if(!seats.length)return false;
    const i=(mode==='pet'?petTurn:turn)%dogs.length;
    pack=[dogs[i],dogs[(i+1)%dogs.length]].slice(0,
      Math.min(dogs.length,seats.length,mode==='pet'?1:2));
    if(pack.length===2&&dist(pack[0],seats[1])+dist(pack[1],seats[0])<dist(pack[0],seats[0])+dist(pack[1],seats[1]))seats.reverse();
    if(mode==='fetch')fetchSpots=seats;
    back=seats[0];
    // A game that a dog began turns into fetch later, so she needs the spot too. Never under his feet.
    finishBall=null;
    if(mode==='fetch'||mode==='invite'){
      for(const k of [.80,.72,.63]){
        const p=brain.playPoint(mix(back,owner,k));
        if(p&&dist(p,owner)>=12){finishBall=p;break;}
      }
      finishBall??=mix(back,owner,.63);
    }
    if(mode==='invite'){
      // Fetch the resting ball first. The owner only throws after receiving it.
      pack=[pack[0]];
      if(!brain.playMove(dog().id,goal,110)){pack=[];return false;}
      turn++;set('invite');return true;
    }
    for(const [j,p] of pack.entries())if(!brain.playMove(p.id,seats[j],95,{polite:true})){stop();brain.playEnd();return false;}
    set('come');
    if(mode==='fetch')turn++;
    if(mode==='pet')petTurn++;
    return true;
  }
  function beginTease(){
    planTease=teasePlan(throws>0,pack.length);
    planTease.short=throws>0;teaseCursor=0;
    eventsTease=teaseEvents(planTease,-1,Infinity);
    const dir=owner.yaw-Math.PI/2;
    teaseLook={x:owner.x+22*Math.cos(dir),y:owner.y+22*Math.sin(dir),height:125};
    set('tease');
  }
  function hold(p,target,state){brain.playHold(p.id,aim(p,target),state);}
  function tick(dt,b,player,enabled,visible=()=>true){
    if(!enabled||!b||b.guiding||b!==brain&&phase||player&&!inside(player)){if(phase)stop();idle=0;return;}
    if(!phase){
      if(b.pairing||b.dining){idle=0;return;}
      // A dog carrying out a command (called, told to sit) is not taken away for a game of her own.
      for(const p of b.poses)if(b.isPlaying?.(p.id)){idle=Math.min(idle,0);return;}
      idle+=dt;
      if(auto&&!b.onSofa&&idle>(player?3:16)){
        start(b,player,player&&greet?'call':'invite',visible);
        if(player)greet=!greet;
        idle=-25;
      }
      return;
    }
    if(pack.some(p=>!brain.isPlaying(p.id)||!visible(p.id))||mode!=='search'&&player&&dist(player,owner)>65){stop();return;}
    // Crouched over her he cannot slide along: the first step of a walk ends the petting, he
    // stands up and then goes (fpv holds the route while he rises).
    if(phase==='pet'&&player){
      kneltAt??={x:player.x,y:player.y};
      if(dist(player,kneltAt)>2){stop();return;}
    }
    age+=dt;
    if(age>(mode==='fetch'&&(phase==='come'||phase==='throw')?30:14)){stop();return;}
    const p=dog(),other=pack[1],arrived=age>.08&&p.playArrived;
    switch(phase){
      case 'supper':
        if(age>.12&&pack.every(d=>d.playArrived)){
          pack.forEach((d,i)=>brain.playHold(d.id,bowls[i].heading,'eat'));
          set('meal');
        }
        break;
      case 'meal':
        if(age>5.8){
          pack.forEach((d,i)=>brain.playHold(d.id,bowls[i].heading,'sit'));
          set('full');
        }
        break;
      case 'full':
        if(age>2.4){stop();idle=-20}
        break;
      case 'search':
        if(arrived){
          if(!brain.playHold(p.id,aim(p,owner),'sniff')){stop();break}
          set(trail.length===1?'find':'scent');
        }
        break;
      case 'scent':
        if(age>1.15){
          trail.shift();
          if(!brain.playMove(p.id,trail[0],98)){stop();break}
          set('search');
        }
        break;
      case 'find':
        // Found: pick it up and take it to him (owner 12/22). With no room beside him she just sits by it.
        if(age>6)stop();
        else if(age>1.15&&p.state!=='sit'){
          const spot=ball();
          if(player)owner={...player};
          back=spots(brain.poses.filter(d=>visible(d.id)&&d.id!==p.id)).sort((a,b)=>dist(p,a)-dist(p,b))[0];
          if(back&&brain.findDogPath(p.id,back).length){landing={x:spot.x,y:spot.y};hold(p,landing,'eat');set('pick');}
          else hold(p,owner,'sit');
        }
        break;
      case 'drop':
        if(age>.85){hold(p,owner,'sit');set('proud');barked=false;}
        break;
      case 'proud':
        if(!barked&&age>.7){barked=true;bark(p.id,2);}
        if(age>4){stop();idle=-22;}
        break;
      case 'come':
        if(arrived&&(mode!=='fetch'||age>.7)&&(!other||other.playArrived)){
          hold(p,owner,mode==='fetch'?'stand':'sit');
          if(other)hold(other,owner,mode==='pet'?'down':mode==='fetch'?'stand':'sit');
          if(mode==='fetch')beginTease();else set(mode);
        }
        break;
      case 'tease':{
        while(teaseCursor<eventsTease.length&&eventsTease[teaseCursor].at<=age){
          const e=eventsTease[teaseCursor++];
          if(e.kind==='squeak'){
            sound?.playBallSqueak(e.variant);
          }else if(pack[e.dog])bark(pack[e.dog].id,1);
        }
        if(age>=planTease.duration)set('ready');
        break;
      }
      case 'ready':
        if(age>1.30&&!player?.turning){   // not before he faces where it goes
          if(!brain.playMove(p.id,goal,145,{polite:true,waitForLane:true})){stop();break;}
          if(other)brain.playHold(other.id,aim(other,landing),'stand',true);
          throws++;barked=false;set('throw');
        }
        break;
      case 'invite':
        if(arrived){hold(p,landing,'eat');set('pick');}
        break;
      case 'throw':
        if(mode==='fetch'&&!arrived&&age>2&&p.speed<1&&!carryRetried){
          carryRetried=true;
          if(!brain.playMove(p.id,goal,145,{polite:true,waitForLane:true})){stop();break;}
        }
        if(age>.95&&arrived){hold(p,landing,'eat');set('pick');}
        break;
      case 'pick':
        if(age>.84){
          if(!brain.playMove(p.id,back,106,{polite:true,waitForLane:true})){stop();break;}
          if(other)hold(other,back,'sit');
          set('carry');
        }
        break;
      case 'carry':
        if(mode==='fetch'&&age>4&&p.speed<1&&!carryRetried){
          carryRetried=true;
          if(!brain.playMove(p.id,back,106,{polite:true})){stop();break;}
        }
        if(arrived){hold(p,owner,'stand');set(mode==='search'?'drop':'give');}
        break;
      case 'give':
        if(invited&&mode==='fetch'&&throws===1&&age>1.25){set('lift');break;}
        if(age>GIVE_TIME){
          if(mode==='invite'){mode='fetch';hold(p,owner,'stand');beginTease();}
          else{hold(p,owner,'sit');set('pet');knelt=mode!=='fetch'||brain.petClear?.(owner,p)!==false;}
        }
        break;
      case 'lift':
        if(age>.95)beginTease();
        break;
      case 'pet':case 'call':
        if(phase==='pet'&&mode==='fetch'&&!barked&&age>.7){barked=true;bark(p.id,2);}
        if(age>(phase==='call'?(p.id==='狗-1'?8:6):PET_TIME)){
          if(mode==='call'||mode==='pet')brain.finishSocialScene?.();
          stop();idle=-22;
        }
        break;
    }
  }
  function pose(id){
    if(mode==='meal'||!phase||!pack.some(p=>p.id===id))return null;
    const lead=id===dog().id;
    const mood=phase==='pet'?'pet':lead&&phase==='carry'?'carry':lead&&phase==='throw'?'fetch':'watch';
    const look=phase==='tease'||phase==='ready'?teaseLook||owner:phase==='throw'||phase==='invite'||phase==='pick'?landing:!lead&&phase==='carry'?dog():owner;
    const ballGrip=lead?(phase==='pick'?ease(Math.min(1,Math.max(0,(age-.2)/.15))):phase==='carry'?1:
      phase==='give'||phase==='drop'?Math.min(1,(ball()?.weight||0)*4):0):0;
    const fetchBeat=(phase==='tease'||phase==='ready')?
      (phase==='ready'?(planTease?.duration||0)+age:age)-(planTease?.peaks[0]??.35):-1;
    const fetchLead=lead;
    let fetchBark=0;
    if(phase==='tease'&&planTease)for(let i=0;i<planTease.barks.length;i++){
      const at=planTease.barks[i],who=pack.length>1&&i===planTease.barks.length-1?1:0;
      const t=(age-at)/.25;
      if(who===(lead?0:1)&&t>=0&&t<1)fetchBark=Math.sin(Math.PI*t);
    }
    return {mood,look,ballGrip,fetchBeat,fetchLead,fetchBark,excitement:phase==='ready'||phase==='tease'&&age>=(planTease?.peaks[0]??0)||mood==='pet'?1:.75};
  }
  function ball(){
    if(phase==='invite')return {...landing,height:BALL_RADIUS,weight:0};
    if(phase==='find'){
      const near=along(trail[0],aim(dog(),owner),21),spot=brain.playPoint(near);
      return {...(spot&&dist(near,spot)<14.2?spot:trail[0]),height:BALL_RADIUS,weight:0};
    }
    if(phase==='throw'){
      const t=Math.min(1,age/.94);
      const h=t<.62?38*(1-t/.62)+19*Math.sin(Math.PI*t/.62):t<.87?10*Math.sin(Math.PI*(t-.62)/.25):3*Math.sin(Math.PI*(t-.87)/.13);
      // An even flight to the first bounce, then a short roll that dies out.
      const roll=Math.max(0,(t-.62)/.38),way=t<.62?.88*t/.62:.88+.12*(1-(1-roll)**2);
      return {...mix(from,landing,way),height:BALL_RADIUS+h,weight:0,bounce:mix(from,landing,.88)};
    }
    if(phase==='pick'||phase==='carry')return {...landing,height:BALL_RADIUS,weight:phase==='carry'?1:ease(Math.min(1,Math.max(0,(age-.35)/.49)))};
    // On the floor at his feet, where her mouth is when she stops.
    if(phase==='drop')return {...mix(back,owner,.52),height:BALL_RADIUS,weight:1-ease(Math.min(1,Math.max(0,(age-.15)/.5)))};
    if(phase==='proud')return {...mix(back,owner,.52),height:BALL_RADIUS,weight:0};
    if(phase==='give')return {...(mode==='fetch'?finishBall:mix(back,owner,.63)),height:BALL_RADIUS,weight:1-ease(Math.min(1,Math.max(0,(age-GIVE_LATER-.6)/.55)))};
    if(phase==='pet'&&mode==='fetch')return {...finishBall,height:BALL_RADIUS,weight:0};
    return null;
  }
  // Could a throw start with him standing there? Asks only; fetch_step.js looks for such a spot.
  function canFetch(b,player){
    const was=[brain,owner,mode];brain=b;owner={...player};mode='fetch';
    const ok=inside(owner)&&plan();
    [brain,owner,mode]=was;return ok;
  }
  function flightGaze(out,cx,cy,way,t){
    const h=t<.62?38*(1-t/.62)+19*Math.sin(Math.PI*t/.62):t<.87?10*Math.sin(Math.PI*(t-.62)/.25):3*Math.sin(Math.PI*(t-.87)/.13);
    out.set(from.x+(landing.x-from.x)*way-cx,BALL_RADIUS+h,from.y+(landing.y-from.y)*way-cy);
  }
  return {flightGaze,canFetch,start,tick,stop,pose,ball,warmSound,get teaseProgress(){return planTease?Math.min(1,age/planTease.duration):0;},get age(){return age;},get landing(){return landing;},get phase(){return phase;},get squeeze(){return phase==='tease'?squeezeAt(planTease,age):0;},get mode(){return mode;},get knelt(){return knelt&&phase==='pet';},get lead(){return dog()?.id;},get participants(){return pack;},get fetchSpots(){return fetchSpots;},get petting(){return mode==='pet'&&(phase==='come'||phase==='pet');},get pairMeal(){return mode==='meal'&&pack.length>1;},
    get automatic(){return auto;},set automatic(on){auto=on;idle=0;}};
}

/** Asked while he is in bed. A call leaves him lying and the dogs come to him; anything else needs him,
 * so he gets up first. False when he is not in bed (or for 休息): carry on as usual. */
export function fromBed(action,id,ctx,task,go,later=setTimeout){
  const {fpv}=ctx;
  if(action==='stop'||!/^(?:sleep|wake)$/.test(fpv.ownerActivity?.id))return false;
  if(action==='call'){
    // dogCome owns this ticket until its arrival check finishes.
    task.external=true;
    dogCome({kind:'call',dog:id==='狗-1'?0:id==='狗-2'?1:2,label:'叫過來'},{...ctx,brain:()=>ctx.brain},task);
    return true;
  }
  fpv.releaseOwner?.();
  task.stepping=true;
  (function up(){
    if(task.state!=='running'){task.stepping=false;return;}
    if(fpv.ownerSettling){task.progress('起身');return later(up,100);}
    task.stepping=false;
    go();
  })();
  return true;
}
// The petting button bears the name of the nearest dog, who need not be the one he was asked to pet.
export const playName=(action,btn)=>action==='search'?'找球球':action==='touch'?'摸摸頭':btn.textContent;
export function installDogPlay({T,host,scene,groups,cx,cy,fpv,context,toast}){
  const game=createDogPlay();
  const ball=new T.Mesh(new T.SphereGeometry(BALL_RADIUS,24,16),new T.MeshStandardMaterial({color:0xf53c21,roughness:.68}));
  ball.name='dog-fetch-ball';ball.visible=false;ball.castShadow=true;
  ball.userData.excludeFromAR=true;scene.add(ball);
  for(const side of [-1,1]){
    const k=BALL_RADIUS/4.3,seam=new T.Mesh(new T.TorusGeometry(3.97*k,.24*k,6,28),new T.MeshLambertMaterial({color:0xffec99}));
    seam.position.z=side*1.7*k;ball.add(seam);
  }
  const ui=document.createElement('div');ui.className='dog-play';
  ui.innerHTML=`<style>
    .dog-play{position:absolute;right:10px;top:116px;z-index:42;display:flex;flex-direction:column;align-items:end;gap:6px}
    .dog-play[hidden],.dog-play [hidden],.fpv-hud-sleep .dog-play,.street-mode .dog-play{display:none}
    .dog-play button{font:600 15px system-ui;color:#49361f;background:#fffaf2f5;border:1px solid #a46e4030;border-radius:14px;min-height:44px;padding:0 12px;box-shadow:0 2px 8px #33200720;touch-action:manipulation}
    .dog-play button[aria-expanded=true],.dog-play button[aria-pressed=true]{background:#963d17;color:white}
    .dog-play section:not([hidden]){display:grid;grid-template-columns:repeat(2,1fr);gap:5px;padding:7px;border-radius:17px;background:#fff6eae8;box-shadow:0 6px 20px #21130825}
    .dog-play select{grid-column:1/-1;min-height:44px;font-size:16px;border-radius:10px;padding:0 8px;background:white;color:#49361f}
    .dog-play section{max-height:min(50dvh,340px);overflow:auto}
    .dog-play output{background:#302015db;color:white;border-radius:14px;padding:5px 10px;font:600 13px system-ui}
    .fpv-active .dog-play{top:212px;right:14px}
    @media(max-width:699px){.fpv-active .dog-play{top:162px}}
    @media(max-height:540px){.dog-play,.fpv-active .dog-play{top:65px;right:125px}}
  </style><button type="button" aria-expanded="false" aria-controls="dogActions">🎾 陪狗玩</button>
  <button data-play="touch" hidden>摸摸</button>
  <section id="dogActions" hidden><select aria-label="選擇狗狗"><option value="">兩隻一起</option><option value="狗-1">瑪吉</option><option value="狗-2">莎拉</option></select><button data-play="call">叫過來</button><button data-play="pet">摸摸頭</button>
  <button data-play="place">藏玩具</button><button data-play="search">幫我藏</button>
  <button data-play="meal">🍚 開飯</button><button data-play="fetch">丟球</button><button data-play="stop">休息</button></section>
  <output hidden aria-live="polite"></output>`;
  host.append(ui);
  const toggle=ui.querySelector('button'),menu=ui.querySelector('section'),status=ui.querySelector('output');
  const who=menu.querySelector('select'),touch=ui.querySelector('[data-play=touch]');
  installVoice(menu);
  let needs=true;
  // The dog he was just told to stroke. Not the menu's choice: that stays as he left it.
  let voiced=null;
  const individual=document.createElement('button');
  individual.type='button';individual.className='needs-toggle';
  function setNeeds(value){
    needs=value;individual.setAttribute('aria-pressed',String(value));
    individual.textContent=value?'個性開':'個性關';
  }
  setNeeds(true);
  individual.onclick=()=>setNeeds(!needs);
  menu.append(individual);
  const routine=document.createElement('button');
  routine.type='button';routine.className='routine-toggle';routine.textContent='作息關';
  routine.setAttribute('aria-pressed','false');
  menu.append(routine);
  let daily=false,lastMinute=-1,currentBrain;
  routine.onclick=()=>{
    daily=!daily;lastMinute=-1;
    routine.setAttribute('aria-pressed',String(daily));
    routine.textContent=daily?'作息開':'作息關';
    game.automatic=!daily;
    if(!daily)context().brain?.setRoutine?.(null);
    toast(daily?'台北時間 7、18 時開飯，13–15 時午睡，22–6 時睡覺':'恢復自由活動');
  };
  const visible=id=>!!groups.get(id)?.visible;
  const show=open=>{if(open){game.warmSound();loadBallView();}menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));};
  let actor=null,wait=0,lastChaser=null;
  const player=()=>fpv.active?fpv.playOwner:actor?.position??null;
  const displayed=()=>!fpv.active&&fpv.displayAvatar;
  let placing=null,requested=null;
  const fetchFrame={dogs:null,liveDogs:null};
  let task;
  // Down on one knee he is left there for the next tick to let up, so whatever cancelled this waits for him.
  function cancel(){
    placing?.();placing=null;ballView?.stop();game.stop();actor=null;wait=0;wave=0;
    const g=ballView?.gesture??released.release(0);fpv.setPlayActor(g?{gesture:g}:null);
  }
  // A game he began by himself is just over; only one that was asked for says why it stopped.
  function brokenOff(why){if(task.own){task.interrupted=true;task.done();}else task.fail(why);}
  function begin(brain,action){
    loadBallView();
    const origin=actor?{...actor.position,yaw:home.yaw}:player();
    const started=game.start(brain,origin,action,visible,action==='touch'?voiced?.id||touch.dataset.id:who.value,requested);
    if(!started){
      task?.fail(action==="meal"?"飯碗或通道空間不足":"狗狗無法靠近，請在客廳留出空地");cancel();wait=-18;toast(action==='meal'?'請確認飯碗與通道有足夠空間':action==='search'?'玩具放不到那裡，請選空地':'請先到客廳，並留出一段空地');
      return false;
    }
    const target=action==='touch'?voiced?.id||touch.dataset.id:who.value;
    for(const id of target?[target]:['狗-1','狗-2'])brain?.rememberInteraction?.(id,action);
    return true;
  }
  function run(action,point=null){
    if(action!=='stop')ballView?.clear();
    show(false);
    if(action==='stop'){game.automatic=false;cancel();toast('已停止玩球和自動互動');return;}
    const {brain,enabled}=context();
    if(!enabled)return;
    if(action==='fetch'){game.warmSound();loadBallView();}
    cancel();game.automatic=!daily;
    requested=point;
    if(action==='place'){
      toast('輕點空地藏玩具，按休息取消');
      placing=placeToy(T,globalThis.__view,cx,cy,p=>run('search',p),cancel,groups);
      return;
    }
    if(fpv.active&&action==='pet')action='touch';
    if(displayed()){
      const start=fpv.displayPoint;
      const path=start&&fpv.planPlayWalk(start,home);
      if(!path?.length||dist(path.at(-1),home)>45){toast('主人走不到客廳，請先移開障礙物');game.automatic=false;return;}
      actor={position:{yaw:0,...start},path,action};
    }else begin(brain,action);
  }
  // Use a real pointer release on iPad; suppress only its synthetic follow-up click.
  const commands=new Map();
  for(const btn of ui.querySelectorAll('button[data-play],button[aria-controls]')){
    const press=()=>{
      if(btn===toggle){show(menu.hidden);return;}
      const action=btn.dataset.play,id=action==='touch'?voiced?.id||touch.dataset.id:who.value;
      return command(action+':'+id,(id==='狗-1'?'瑪吉':id==='狗-2'?'莎拉':'狗狗')+' → '+playName(action,btn),t=>{
        task=t;
        t.stop=()=>{game.automatic=false;cancel();};
        if(id&&!visible(id))return t.fail('狗狗目前不在場');
        const go=()=>{
        if(!context().enabled)return t.fail('現在不能玩：主人正在忙或畫面不在室內，請等一下再試');
        if(action==='touch'&&voiced?.id!==id&&touch.dataset.id!==id)return t.fail('請先靠近狗狗');
        if(action!=='touch')who.value=id;
        // Too tight to throw from here (beside the desk): he steps into the open first.
        if(action==='fetch'&&context().enabled&&stepThenThrow({brain:context().brain,fpv,canFetch:game.canFetch,task:t,then:()=>run(action)}))return;
        run(action);
        if(action==='stop')t.done();
        else if(placing)t.progress('點地板藏玩具');
        else if(!actor&&!game.phase)t.fail('主人走不到客廳，請移開障礙物');
        };
        if(!fromBed(action,id,{fpv,brain:context().brain,visible},t,go))go();
      },'play');
    };
    commands.set(btn.dataset.play,press);
    let last=-Infinity;
    btn.addEventListener('pointerup',e=>{if(e.pointerType==='touch'){e.preventDefault();last=performance.now();press();}});
    btn.addEventListener('click',e=>{if(!e.detail||performance.now()-last>600)press();});
  }
  const verbs={invite:'主動找球邀你玩',supper:'跑向飯碗',meal:'吃飯中',full:'吃飽了',search:'在找玩具',scent:'聞到味道了',find:'找到玩具了！',drop:'把球放在主人腳邊',proud:'坐好等你稱讚',come:'跑過來了',lift:'拿球站起來',tease:'壓球吸引狗狗',ready:'準備好了',throw:'追球中',pick:'撿到球了',carry:'把球叼回來',give:'送球給你',pet:'開心地搖尾巴',call:'在等你'};
  let wasFPV=false,wasShown=false,wave=0,waveAge=0;
  const ramp=t=>ease(Math.min(1,Math.max(0,t)));
  const shoulder=new T.Vector3();
  const stroke=createPetStroke(T),petAt=new T.Vector3(),petUp=new T.Vector3();
  const taken=new T.Vector3(),fetchGaze=new T.Vector3(),fetchWatch={phase:'',age:0,gazeTarget:fetchGaze};
  const released=createPetRelease();
  let ballView=null,loadingBallView=null;
  function loadBallView(){
    if(!loadingBallView)loadingBallView=import('./ball_return_view.js').then(m=>{
      ballView=m.createBallView({T,ball,game,fpv,groups,cx,cy,ramp,GIVE_TIME,GIVE_LATER});
    }).catch(()=>{loadingBallView=null;});
  }
  let stroked='',lookAge=0,calling=null,gathered=null;
  // Calling her by name, before any game: a beckon, his eyes to her at once, the feet a moment later.
  // `pet`: he is going to stroke her, so the picture is chosen for that from the first word.
  function attend(id,wanted=()=>true,pet=false){calling=id?{id,wanted,age:0,pet}:null;}
  // The view changed (indoors or out): what was going on there is over.
  function sync(){
    const shown=displayed();
    if(wasFPV===fpv.active&&wasShown===shown)return;
    cancel();show(false);wasFPV=fpv.active;wasShown=shown;
  }
  function tick(dt){
    const {brain,enabled}=context(),shown=displayed();
    if(fpv.tvIntent&&game.phase&&['fetch','invite'].includes(game.mode))cancel();
    if(daily&&brain&&(brain!==currentBrain||Math.floor(Date.now()/60000)!==lastMinute)){
      currentBrain=brain;lastMinute=Math.floor(Date.now()/60000);
      brain.setRoutine?.(new Date());
    }
    sync();
    if(game.phase)loadBallView();
    ballView?.tick(dt);
    const ok=!!enabled&&!brain?.guiding&&(!fpv.active||inside(player()))&&(!fpv.active||!host.querySelector('.dog-guide .toggle[aria-expanded="true"]'));
    if(ui.hidden===ok){ui.hidden=!ok;if(!ok)show(false);}
    const chaser=ok&&brain?.poses.find(p=>p.role==='follow'&&visible(p.id))?.id;
    if(chaser&&chaser!==lastChaser)window.dispatchEvent(new CustomEvent('home3d:dog-cue',{detail:{id:chaser,action:'chase'}}));
    lastChaser=chaser;
    // No early way out here: below, whoever was down on a knee still gets up and the ticket says why it ended.
    if(!ok){if(actor||game.phase||placing)cancel();else game.tick(dt,brain,null,false);wait=0;wave=0;}
    else if(placing){status.hidden=false;status.textContent='點地板藏玩具';return;}
    else if(shown&&!actor){
      if(!brain.pairing&&!brain.onSofa&&!brain.dining&&game.automatic&&menu.hidden&&(wait+=dt)>3)run('invite');
    }else if(actor?.action){
      actor.walking=advanceOwner(actor.position,actor.path,dt,home)>0;
      if(!actor.path.length&&fpv.playHand){
        const action=actor.action;actor.action=null;actor.walking=false;
        begin(brain,action);
      }
    }else{
      const before=game.phase;
      game.tick(dt,brain,player(),ok,visible);
      if(before&&!game.phase&&task?.state==='running'){
        if(['pet','call','full','find','proud'].includes(before))task.done();
        else brokenOff('狗狗無法繼續，請靠近或清出通道');
      }
      if(actor&&!game.phase){cancel();wait=-18;}
    }
    if(task?.state==='running'){
      if(actor?.action)task.progress('走向客廳 '+distance(actor.position,home));
      else if(game.phase)task.progress(verbs[game.phase]);
      else if(!placing&&!task.stepping&&!task.external)brokenOff('互動中斷，請回到客廳');
    }
    if(voiced&&(voiced.left-=dt)<0)voiced=null;
    const wanted=voiced?.id||who.value;
    const target=ok&&fpv.active&&(!game.phase||game.phase==='call')&&brain.poses.find(d=>visible(d.id)&&(!wanted||wanted===d.id)&&withinReach(player(),d,brain));
    touch.hidden=!target||!menu.hidden;
    menu.querySelector('[data-play=pet]').hidden=fpv.active;
    if(target&&touch.dataset.id!==target.id){
      touch.dataset.id=target.id;touch.textContent='摸摸'+(target.id==='狗-2'?'莎拉':'瑪吉');
    }
    const {phase,age,lead}=game;
    const dog=lead&&brain?.poses.find(p=>p.id===lead);
    let gesture;
    if(calling&&!calling.wanted())calling=null;
    const called=calling&&!phase&&!actor&&player()&&brain?.poses.find(p=>p.id===calling.id);
    if(called){
      const a=calling.age+=dt,from=player();
      const weight=ramp(a/.35)*ramp((1.5-a)/.4);
      gesture={phase:weight?'call':'',age:a,bend:0,weight,target:null,look:{x:called.x,y:called.y},
        face:from&&a>PET_LOOK?Math.atan2(called.x-from.x,from.y-called.y):null};
    }else if(phase)calling=null;
    if(calling?.age>30)calling=null;
    // Called to be stroked: the other one is asked along from the first word, not only once he kneels.
    if(called&&calling?.pet){gathered=brain;brain.setSocialScene?.(player(),calling.id);}
    else if(gathered){if(!phase)gathered.setSocialScene?.(null,'');gathered=null;}
    if(dog){
      const focus=['ready','throw'].includes(phase)?game.landing:dog;
      // He looks at her first (head and shoulders); his feet follow a moment later.
      lookAge=game.petting?lookAge+dt:0;
      const turning=!game.petting||lookAge>PET_LOOK;
      if(actor&&turning)advanceOwner(actor.position,[],dt,focus);
      if(!game.petting)waveAge=0;
      const pet=phase==='pet',give=phase==='give',lift=phase==='lift';
      // Down on a knee for the ball, and he stays down to stroke her; only for the next throw does he get up.
      const bend=pet?(game.mode==='fetch'&&!game.knelt?fetchRiseBend(age):(game.knelt?1:ramp(age/.9))*ramp((PET_TIME-age)/.9)):lift?1-ramp(age/.95):give?ramp(age/.9)*(game.mode==='invite'?ramp((GIVE_TIME-age)/.6):1):0;
      const petting=game.petting;
      // The beckoning hand is let down again, never dropped in one frame.
      if(petting&&phase==='come'){waveAge+=dt;wave=Math.max(0,Math.min(1,wave+dt*(waveAge<1?3:-2.5)));}
      else wave=Math.max(0,wave-dt*2.2);
      const weight=petting&&phase==='come'?ramp(wave):lift?1:phase==='tease'?ramp(age/.35):phase==='ready'?1:phase==='throw'?ramp(1-age/.55):
        phase==='call'?ramp(age/.45)*ramp((3.6-age)/.4):bend;
      if(weight){
        const rig=groups.get(lead),node=pet?rig?.getObjectByName('head'):rig?.userData.fetchSocket;
        const target=node?.getWorldPosition(new T.Vector3());
        let hand;
        let normal=null;
        // From the ball to her head without a jolt.
        if(give&&target)taken.copy(target);
        else if(target&&pet&&game.knelt)target.lerpVectors(taken,target,ramp(age/.38));
        if(target&&pet&&rig&&(game.mode!=='fetch'||game.knelt)){
          // Already down since the ball, his hand need not wait for him: half a second sooner.
          const t=game.knelt?age+.5*(1-ramp(age-1.5)):age;
          hand=petHandWeight(t);
          if(stroked!==lead){
            const arm=fpv.playHand?.parent?.parent;
            stroke.bake(rig,arm?.getWorldPosition(shoulder));stroked=lead;
          }
          if(stroked===lead){target.copy(stroke.at(t,petAt,petUp,lead==='狗-1'?1:.55));normal=petUp;}
          else hand=0;
        }
        const taking=give?ramp((age-.25)/.6)*ramp((GIVE_TIME-age)/.35):weight;
        gesture={phase,squeeze:game.squeeze,knelt:game.knelt,rest:give&&game.mode!=='invite'?ramp((age-.25)/.6):undefined,age:give?Math.max(0,age-GIVE_LATER):age,bend,weight:taking,target,normal,hand,wave:ramp(wave),waveAge};
      }
      if(pet&&game.mode==='fetch'&&!game.knelt){
        gesture={phase,age,bend,weight:0,carrying:true,rise:true,riseTarget:taken,target:null};
      }
      if(petting){
        // He turns to her and watches her, not whichever dog is nearest.
        const from=actor?.position??player();
        gesture={...gesture??{phase,age,bend:0,weight:0},look:{x:dog.x,y:dog.y},
          face:from&&turning?faceDog(from,dog):null};
      }
      // Whichever game it was, he turns his feet to her before he goes down for the ball or to
      // stroke her, so no hand reaches across his body. Started while she brings it in.
      const from=actor?.position??player();
      if(!petting&&from&&(pet||give||phase==='carry'&&game.mode!=='search'&&dist(from,dog)<TURN_NEAR))
        gesture={...gesture??{phase,age,bend:0,weight:0},face:faceDog(from,dog)};
    }
    fetchFrame.watch=null;
    if(game.mode==='fetch'&&dog&&(phase==='tease'||phase==='ready'||phase==='throw'||phase==='pick'||phase==='carry'||phase==='give'||phase==='pet')){
      let at=dog,height=45;
      if(phase==='tease'&&game.teaseProgress<.6&&fpv.playHand){
        fpv.playHand.getWorldPosition(fetchGaze);at=null;
      }else if(phase==='ready'){at=game.landing;height=BALL_RADIUS+80;}
      else if(phase==='tease'){at=dog;height=45;}
      else if(phase==='throw'){
        const t=Math.min(1,age/.94),roll=Math.max(0,(t-.62)/.38);
        const way=t<.62?.88*t/.62:.88+.12*(1-(1-roll)**2);
        game.flightGaze(fetchGaze,cx,cy,way,t);
      }
      if(at||phase==='throw'||phase==='tease'){
        if(at)fetchGaze.set(at.x-cx,height,at.y-cy);
        if(gesture)gesture.gazeTarget=fetchGaze;
        else{   // his body has nothing to do: only his eyes follow, the arms hang as they always do
          fetchWatch.phase=phase;fetchWatch.age=age;fetchFrame.watch=fetchWatch;
        }
      }
    }
    if(phase!=='pet'||!dog)stroked='';
    ballView?.track(phase,age,gesture);
    // Broken off while he is down for the ball or stroking her, he gets up in his own time too.
    const down=gesture?.bend>0&&((gesture.phase==='give'||gesture.phase==='lift')&&gesture.target||gesture.phase==='pet'&&gesture.normal);
    if(down||gesture?.rise)released.keep(gesture,age);
    else if(!(gesture?.phase==='pet'&&game.knelt))gesture=released.release(dt)??gesture;
    if(!phase&&!actor&&ballView?.gesture)gesture=ballView?.gesture;
    const filmingFetch=game.mode==='fetch'&&!!phase;
    fetchFrame.liveDogs=filmingFetch?game.participants:null;fetchFrame.lead=lead; // the one he looks at
    fetchFrame.dogs=filmingFetch?(phase==='come'?game.fetchSpots??game.participants:game.participants):null;
    // Called or petted: the picture is his and hers from the call on, not only from his first gesture.
    const due=calling?.pet&&!phase&&!actor?calling.id:null;
    fpv.setCalling?.(!!due||!filmingFetch&&(game.petting||game.mode==='call')&&['come','call','pet'].includes(phase),game.petting?lead:due);
    fpv.setPlayActor(actor?{...actor,gesture,fetchFrame:filmingFetch?fetchFrame:null}:
      gesture||filmingFetch?{gesture,fetchFrame:filmingFetch?fetchFrame:null}:null);
    const text=actor?.action?'主人走向客廳':phase?(game.pairMeal?'瑪吉和莎拉':lead==='狗-2'?'莎拉':'瑪吉')+' · '+verbs[phase]:'';
    if(status.textContent!==text){status.textContent=text;status.hidden=!text;}
  }
  function render(dt){if(ballView)ballView.render(dt);else ball.visible=false;}
  return {tick,render,game,attend,sync,
    roomFor:()=>!fpv.active||!!inside(player()),
    /** Something nicer comes in between (the welcome at the door): the game is over, not failed. */
    giveWay(){task?.done();cancel();},
    /** He is sent elsewhere: his own game gives way, one that was asked for is left to end as before. */
    dropOwn(){if(task?.own&&task.state==='running')this.giveWay();},
    // Wander tickets are marked own; menu games and toy placement stay busy.
    get autonomous(){return autonomousDogPlay(game.phase,placing,task);},
    // Is this dog within his hand's reach now? (the next frames' search is narrowed to her for a second)
    canTouch(id){
      voiced={id,left:1};
      const {brain,enabled}=context(),me=player();
      return !!enabled&&!!brain&&!brain.guiding&&fpv.active&&!!inside(me)&&(!game.phase||game.phase==='call')&&visible(id)&&
        withinReach(me,brain.poses.find(d=>d.id===id),brain,true);
    },
    runCommand(action,id){if(action==='touch')voiced={id,left:1};else who.value=id;return commands.get(action)?.();},get needs(){return needs;}};
}
