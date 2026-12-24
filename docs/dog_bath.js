// 回家照護: bathing one dog in the bathroom and drying her there, while the other waits by and looks on.
// Uses the petting kneel and the dogs' play holds, like dog_care.js. Nothing here costs a frame when idle.
import {command} from './command_feedback.js';
import {createPetRelease} from './pet_stroke.js';

const IDS=['狗-1','狗-2'],NAMES={'狗-1':'瑪吉','狗-2':'莎拉'};
// Plan cm, from the model's 浴廁: she stands in the shower tray facing the room, he kneels beside her.
export const TUB={x:122,y:352},SPOT={x:178,y:352},DOOR={x:262,y:466},WATCH={x:190,y:408};
export const TRAY=3;                       // the shower tray's top
const WAY=[TUB,{x:158,y:398},{x:200,y:466},DOOR],SIDE=[WATCH,{x:200,y:466},DOOR];
export const VIEW={aim:{x:147,y:26,z:368},eye:{x:140,y:150,z:492}};
export const QUIET='晚上 9 點到早上 6 點不洗澡、不開吹風機，明天白天再洗';
export const quietHour=h=>h>=21||h<6;
const HOLDER={x:76,y:112,z:336};           // where the hand shower's hose leaves the wall
// The 浴廁 floor in plan cm. The walking grid stops at its door, so a dog let go in there stays.
export const inBath=p=>p.x>60&&p.x<232&&p.y>290&&p.y<516;
const clamp01=t=>Math.max(0,Math.min(1,t)),ramp=t=>{t=clamp01(t);return t*t*(3-2*t);};
const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y),aim=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const yawTo=(a,b)=>Math.atan2(b.x-a.x,a.y-b.y);

export function plan(kind){
  const work=kind==='bath'?[{id:'wet',dur:6},{id:'lather',dur:9},{id:'rinse',dur:7},{id:'towel',dur:7}]
    :[{id:'blow',dur:8},{id:'shake',dur:2.4},{id:'fluff',dur:7}];
  return [{id:'ready'},{id:'lead'},...work,{id:'rise',dur:.9},{id:'leave'}];
}
export const label=(step,who)=>({ready:'先放下手上的事',lead:'帶'+who+'去浴室',wet:'幫'+who+'沖濕',lather:'幫'+who+'搓泡泡',rinse:'幫'+who+'沖乾淨',
  towel:'用大毛巾擦'+who,blow:'幫'+who+'吹毛',shake:who+'甩甩身體',fluff:'把'+who+'的毛吹鬆',rise:'起身',leave:'走出浴室'})[step];

/** ctx: fpv, brain(), groups, cx, cy, T, hour(), resume(), stopPlay(), busy(). `props` may be null. */
export function createBath(ctx,props=null){
  ctx.cx??=0;ctx.cy??=0;
  let steps=[],index=-1,age=0,total=0,kind='',dog='',ticket=null,mine=null,other=null,before=null,wet=0,walking=null,halt=null;
  let pending=null;
  const leaving=[],released=createPetRelease(),T=ctx.T;
  const vec=()=>T?new T.Vector3():{set(){return this;},addScaledVector(){return this;}};
  const target=vec(),second=vec(),normal=vec(),spare=vec();
  const out={phase:'pet',age:0,bend:0,weight:0,hand:0,target:null,normal:null,face:0,lean:0,look:{x:0,y:0},reaches:[],view:null};
  const right={side:'R',target,weight:0,style:'rest'},left={side:'L',target:second,weight:0,style:'rest'};
  const active=()=>index>=0,step=()=>steps[index];
  const pose=id=>ctx.brain()?.poses.find(p=>p.id===id);

  // She walks out to the hall on the same way she came in; only then is she let go.
  function walkOut(b,id,p,way){
    let near=0;way.forEach((q,i)=>{if(dist(p,q)<dist(p,way[near]))near=i;});
    const rest=way.slice(near+(near<way.length-1&&dist(p,way[near])<25?1:0));
    const token={bath:id};
    if(!b.playGo(id,null,rest,80,token))return false;
    for(let i=leaving.length-1;i>=0;i--)if(leaving[i].token.bath===id)leaving.splice(i,1);
    leaving.push({token,way,age:0});return true;
  }
  function sendOut(token,way){
    const b=ctx.brain(),id=token?.bath,p=id&&pose(id);
    if(!p||!b.ownsMove(token))return;
    // Still inside she is never just let go: if she cannot be walked now, the net below takes her.
    if(!inBath(p))b.playEnd(token);else walkOut(b,id,p,way);
  }
  function tickLeaving(dt){
    const b=ctx.brain();
    for(let i=leaving.length-1;i>=0;i--){
      const l=leaving[i];l.age+=dt;
      const p=pose(l.token.bath);
      if(!p||!b.ownsMove(l.token)){leaving.splice(i,1);continue;}
      lower(l.token.bath,p);
      if(!(l.age>.3&&p.playArrived||l.age>14))continue;
      if(inBath(p))walkOut(b,l.token.bath,p,l.way);
      else{b.playEnd(l.token);leaving.splice(i,1);}
    }
  }
  // Whatever let go of her in there (a game ending, 坐下 released): she walks out by herself.
  function rescue(){
    const b=ctx.brain();
    if(!b?.playGo||!b.isPlaying||b.guiding)return;
    for(const id of IDS){
      const p=pose(id);
      if(!p||!inBath(p)||b.isPlaying(id))continue;
      const on=b.playPoint(p);
      if(!on||dist(on,p)>15)walkOut(b,id,p,dist(p,WATCH)<dist(p,TUB)?SIDE:WAY);
    }
  }
  const inTray=p=>p.x<167&&p.y<396;
  function lower(id,p){const rig=ctx.groups.get(id);if(rig?.position&&inTray(p))rig.position.y+=TRAY;}
  function end(state,reason){
    if(!active())return;
    index=-1;steps=[];halt?.();halt=null;walking=null;
    const rig=ctx.groups.get(dog);if(rig?.userData.bath)rig.userData.bath.wind=0;
    props?.reset();
    sendOut(mine,WAY);sendOut(other,SIDE);mine=other=null;
    const t=ticket;ticket=null;
    if(t&&t.state==='running'){
      t.stop=()=>{if(pending===t)pending=null;};
      // Done once both are out of the bathroom, so the next command finds them free.
      if(state==='done'&&leaving.length){
        pending=t;t.progress('狗狗走出浴室');
        // Only the walk out is left: the next 洗澡 or 吹毛 is a new command, not this one tapped twice.
        t.key='bath:'+kind+':'+dog;
      }
      else if(state==='done')t.done();else if(state==='cancel')t.cancel();else t.fail(reason);
    }
    if(state==='done')ctx.resume?.(before);
  }
  function enter(s){
    age=0;
    props?.step?.();   // she is posed anew: her back and flank are sampled again
    const b=ctx.brain(),fpv=ctx.fpv;
    if(s.id==='lead'){
      halt=fpv.walkOwner?.(SPOT)||null;
      if(!halt&&dist(fpv.playOwner,SPOT)>9)return end('fail','主人走不到浴室，請先移開通道上的東西');
      walking=SPOT;
      mine={bath:dog};
      if(!b.playGo(dog,DOOR,[...WAY].reverse().slice(1),86,mine))return end('fail',NAMES[dog]+'走不過來，請清出通道');
      other=null;
    }
    if(s.id==='towel')props?.towel(true);
    if(s.id==='shake')b.playPose(mine,{state:'stand',act:'shake'});
    if(s.id==='fluff')b.playPose(mine,{act:null});
  }
  function next(){
    index++;
    if(index>=steps.length)return end('done');
    const s=step();
    ticket?.progress(label(s.id,NAMES[dog]));
    enter(s);
  }
  function start(what,options={}){
    const b=ctx.brain(),fpv=ctx.fpv;
    if(quietHour(ctx.hour()))return QUIET;
    if(!fpv.playOwner||!b?.playGo||b.guiding)return '請先回到室內';
    dog=options.dog??IDS[0];
    if(!pose(dog))return '狗狗目前不在場';
    end('cancel');before=fpv.ownerActivity?.id??null;ctx.stopPlay?.();(fpv.releaseOwner??fpv.stopOwner)?.call(fpv);
    kind=what;total=0;out.view=null;
    const rig=ctx.groups.get(dog);
    wet=rig?.userData.bath?.wet??0;
    // 吹毛 on its own: her coat is damp from the bath or from the rain.
    if(kind==='dry')wet=Math.max(wet,.6);
    if(rig)rig.userData.bath={wet:kind==='dry'?wet:0,wind:0};
    steps=plan(kind);ticket=options.ticket??null;
    if(ticket)ticket.stop=()=>{ticket=null;cancel();};
    index=-1;next();
    return '';
  }
  const cancel=()=>end('cancel');
  // 略過照護: finished as far as he is concerned, so what he did before goes on.
  const skip=()=>end('done');

  // The other one: comes in after the first, then watches, lies down, and keeps out of the spray.
  function watcher(s){
    const b=ctx.brain(),id=IDS.find(i=>i!==dog),p=pose(id);
    if(!p)return;
    if(!other){
      if(s.id!=='lead'||age<1.6)return;
      other={bath:id};
      if(!b.playGo(id,DOOR,[...SIDE].reverse().slice(1),80,other))other=null;
      return;
    }
    if(!p.playArrived)return;
    const at=aim(p,TUB),wary=s.id==='shake'||s.id==='wet'&&age<2;
    b.playPose(other,{heading:wary&&s.id==='shake'?at+1.1:at,state:wary?'stand':s.id==='lather'||s.id==='blow'?'down':'sit'});
  }

  // One frame, after the dogs are posed and before his body is.
  function tick(dt){
    if(leaving.length)tickLeaving(dt);
    rescue();
    if(pending&&!leaving.length){const t=pending;pending=null;if(t.state==='running')t.done();}
    if(!active()){
      const g=released.release(dt);
      if(g)ctx.fpv.setPlayActor({gesture:g});
      return;
    }
    const s=step(),fpv=ctx.fpv,owner=fpv.playOwner,b=ctx.brain();
    if(!owner||!b||b.guiding)return end('fail','目前不在室內活動');
    if(quietHour(ctx.hour()))return end('fail',QUIET);   // 21:00 can pass in the middle of it
    if(fpv.workoutState&&s.id!=='ready')return end('fail','主人去運動了');
    if(ctx.busy?.()&&s.id!=='ready')return end('fail','主人去做別的事了');
    if(mine&&!b.ownsMove(mine))return end('fail',NAMES[dog]+'跑開了');
    age+=dt;total+=dt;
    if(s.id==='ready'){
      const g=released.release(dt);
      if(g)fpv.setPlayActor({gesture:g});
      // Dogs still on their way out of the last bath finish that first.
      if(!(leaving.length||fpv.workoutState||fpv.ownerSettling||ctx.busy?.()))next();
      else if(age>25)end('fail','主人還在忙，請稍後再試');
      return;
    }
    if(total>150)return end('fail','花太久了，先到這裡');
    const d=pose(dog),rig=ctx.groups.get(dog);
    lower(dog,d);
    if(other){const p=pose(other.bath);if(p)lower(other.bath,p);}
    watcher(s);
    if(s.id==='lead'){
      const here=dist(owner,walking)<9&&!fpv.walkPath;
      if(here&&d.playArrived&&dist(d,TUB)<8){halt=null;next();}
      else if(age>40)end('fail','走不到浴室，請先移開通道上的東西');
      else fpv.setPlayActor(null);
      return;
    }
    if(dist(owner,SPOT)>12||fpv.walkPath)return end('fail','主人走開了');
    if(s.id==='leave'){fpv.setPlayActor(null);return next();}
    b.playPose(mine,{heading:Math.PI/2,state:'stand'});
    const u=s.dur?age/s.dur:1,w=ramp(age/.5)*ramp((s.dur-age)/.35);
    let kneel=1;
    out.reaches.length=0;out.phase='';out.target=null;out.normal=null;out.hand=out.weight=0;out.lean=0;
    out.look.x=d.x;out.look.y=d.y;out.face=yawTo(owner,d);out.view=VIEW;
    right.weight=left.weight=0;
    // Where his hands go: `target` under the right, `second` under the left.
    const rub=(t,rate)=>Math.sin(t*rate);
    if(s.id==='rise'){
      kneel=1-ramp(u);
    }else if(props&&rig){
      out.lean=.3*w;
      if(s.id==='wet'||s.id==='rinse'){
        props.top(rig,5*rub(age,1.7),second);left.weight=w;out.reaches.push(left);
        props.top(rig,-4+12*rub(age,1.3),target);target.y+=17;target.x+=7;target.z+=5;
        right.weight=w;out.reaches.push(right);
      }else if(s.id==='blow'||s.id==='fluff'){
        props.top(rig,-3+9*rub(age,2.6),second);second.y+=1.6*Math.max(0,Math.cos(age*2.6));left.weight=w;out.reaches.push(left);
        props.top(rig,-3+10*rub(age,2.6),target);target.y+=16;target.x+=11;target.z+=7+3*rub(age,4);
        right.weight=w;out.reaches.push(right);
      }else if(s.id==='shake'){
        // Both hands drawn back to his side of her while she shakes; he stays down.
        props.top(rig,3,second);second.y+=16;second.x+=17;left.weight=1;out.reaches.push(left);
        props.top(rig,-7,target);target.y+=14;target.x+=19;right.weight=1;out.reaches.push(right);
      }else{
        const lift=s.id==='towel'?1.9:0;
        props.top(rig,-4+9*rub(age,3.1),second);second.y+=lift;left.weight=w;out.reaches.push(left);
        props.side(rig,3+8*rub(age,4.3),owner.x-ctx.cx,owner.y-ctx.cy,3*rub(age,7),target,normal);
        target.addScaledVector(normal,lift);
        out.phase='pet';out.target=target;out.normal=normal;out.hand=out.weight=w;
      }
      // Wet, dry and foam follow the step.
      if(s.id==='wet')wet=Math.max(wet,ramp(u*1.3));
      if(s.id==='towel')wet=Math.min(wet,1-.45*ramp(u));
      const air=s.id==='blow'||s.id==='fluff';
      if(air)wet=Math.max(0,wet-dt*wet*(s.id==='fluff'?.55:.16));
      if(rig.userData.bath){rig.userData.bath.wet=wet;rig.userData.bath.wind=air?w:0;}
      props.frame(rig,s.id,u,dt);
    }
    out.age=total;out.bend=(index===2?ramp(age):1)*kneel;
    if(!out.target){
      // Empty hands still need a low point in front of him, or he would half stand up between parts.
      spare.set(owner.x-ctx.cx+Math.sin(out.face)*30,22,owner.y-ctx.cy-Math.cos(out.face)*30);
      normal.set(0,1,0);out.target=spare;out.normal=normal;
    }
    released.keep(out,out.age);
    fpv.setPlayActor({gesture:out});
    if(s.dur&&age>=s.dur)next();
  }
  return {start,cancel,skip,tick,
    get active(){return active();},get stepId(){return active()?step().id:'';},get dog(){return active()?dog:null;},
    get wet(){return wet;},get kind(){return kind;},get leaving(){return leaving.length;},
    contacts:()=>({target,second,reaches:out.reaches,pet:out.phase==='pet'})};
}

/** Hand shower and hose, dryer, big towel, drops and foam. All hidden unless a step asks. */
export function createBathProps(T,scene,cx,cy){
  const mat=(c,extra)=>new T.MeshStandardMaterial({color:c,roughness:.6,...extra});
  const chrome=mat(0xc9d1d6,{metalness:.5,roughness:.3}),white=mat(0xf4f6f7),rose=mat(0xc0667a),cloth=mat(0x7fb0cc,{roughness:.95,side:T.DoubleSide});
  const root=new T.Group();root.name='dog-bath-props';root.userData.excludeFromAR=true;scene.add(root);
  const add=(parent,geo,m,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.raycast=()=>{};parent.add(o);return o;};
  // Both tools point along their own +Z, grip in the palm.
  const shower=new T.Group(),dryer=new T.Group();root.add(shower,dryer);
  add(shower,new T.CylinderGeometry(1.5,1.3,13,10),chrome).rotation.x=Math.PI/2;
  add(shower,new T.CylinderGeometry(4.2,2.6,3,16),white,0,-.6,7.5).rotation.x=Math.PI*.8;
  add(dryer,new T.CylinderGeometry(3.6,3.6,11,16),rose,0,2.5,1).rotation.x=Math.PI/2;
  add(dryer,new T.CylinderGeometry(2.1,2.6,5,14),white,0,2.5,8.5).rotation.x=Math.PI/2;
  add(dryer,new T.BoxGeometry(2.6,9,3.4),rose,0,-3,-1);
  // The towel lies over her back: a flattened half tube along the body.
  const towel=add(root,new T.CylinderGeometry(1,1,30,20,1,true,-Math.PI*.62,Math.PI*1.24),cloth);
  towel.geometry.rotateX(-Math.PI/2);towel.geometry.rotateY(Math.PI/2);
  const holder=add(root,new T.BoxGeometry(6,9,6),chrome,HOLDER.x-cx-2,HOLDER.y,HOLDER.z-cy);
  const HOSE=10,DROPS=46,FOAM=44;
  const many=(geo,m,n)=>{const o=new T.InstancedMesh(geo,m,n);o.frustumCulled=false;o.raycast=()=>{};o.count=0;root.add(o);return o;};
  const hose=many(new T.CylinderGeometry(.75,.75,1,6),chrome,HOSE);
  const drops=many(new T.SphereGeometry(.55,6,5),mat(0xbfe2f5,{transparent:true,opacity:.8}),DROPS);
  const foam=many(new T.IcosahedronGeometry(1.8,1),white,FOAM);
  const m=new T.Matrix4(),q=new T.Quaternion(),s=new T.Vector3(),p=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),up=new T.Vector3(0,1,0);
  const ray=new T.Raycaster(),from=new T.Vector3(),dir=new T.Vector3(),hits=[],skins=new WeakMap();
  const tip=new T.Vector3(),aimAt=new T.Vector3();
  let hand=null,held=null,spots=[],cast0=0,clock=0,sound=null,ctxAudio=null;
  function skin(rig){
    let list=skins.get(rig);
    if(!list){list=[];rig.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&!/fins|whisk|harness|leg|tail|head|ear/i.test(o.name))list.push(o);});skins.set(rig,list);}
    return list;
  }
  const cast=rig=>{hits.length=0;ray.set(from,dir);ray.intersectObjects(skin(rig),false,hits);return hits[0];};
  function noise(on){
    const AC=globalThis.AudioContext;if(!AC)return;
    if(!on){try{sound?.stop();}catch{}sound=null;return;}
    if(sound)return;
    ctxAudio??=new AC();ctxAudio.resume?.();
    const buf=ctxAudio.createBuffer(1,ctxAudio.sampleRate,ctxAudio.sampleRate),d=buf.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    const src=ctxAudio.createBufferSource(),band=ctxAudio.createBiquadFilter(),gain=ctxAudio.createGain();
    src.buffer=buf;src.loop=true;band.type='bandpass';band.frequency.value=900;band.Q.value=.6;gain.gain.value=.05;
    src.connect(band).connect(gain).connect(ctxAudio.destination);src.start();sound=src;
  }
  // A ray against her mesh costs milliseconds: her back and flank are sampled once per step, every
  // 3 cm along her, kept in her own space and read in between.
  const EVERY=3,back=new Map(),flank=new Map(),q0=new T.Quaternion(),n0=new T.Vector3(),p1=new T.Vector3(),n1=new T.Vector3();
  let sampledOn=null;
  const forget=()=>{back.clear();flank.clear();};
  const fresh=rig=>{if(rig!==sampledOn){forget();sampledOn=rig;}rig.updateWorldMatrix(true,true);};
  function backAt(rig,i){
    let got=back.get(i);
    if(got)return got;
    rig.localToWorld(from.set(i*EVERY,90,0));dir.set(0,-1,0);
    const h=cast(rig);
    got=h?rig.worldToLocal(h.point.clone()):new T.Vector3(i*EVERY,34,0);
    back.set(i,got);return got;
  }
  function flankAt(rig,i,ox,oz){
    let got=flank.get(i);
    if(got)return got;
    rig.localToWorld(p.copy(backAt(rig,i)));
    dir.set(ox-p.x,0,oz-p.z).normalize();
    from.set(p.x,p.y-7,p.z).addScaledVector(dir,45);dir.negate();
    const h=cast(rig),n=dir.clone().negate(),at=h?h.point.clone():new T.Vector3(p.x,p.y-7,p.z).addScaledVector(n,9);
    if(h?.face)n.copy(h.face.normal).transformDirection(h.object.matrixWorld);
    got={at:rig.worldToLocal(at),n:n.applyQuaternion(rig.getWorldQuaternion(q0).invert())};
    flank.set(i,got);return got;
  }
  const api={
    root,
    step:forget,
    /** Her back at x cm along the body (+ towards the head). */
    top(rig,x,out){
      fresh(rig);
      const i=Math.floor(x/EVERY),k=x/EVERY-i;
      rig.localToWorld(out.copy(backAt(rig,i)).lerp(backAt(rig,i+1),k));
      out.y+=.6;return out;
    },
    /** Her flank on his side, a little below the top, with the outward normal. */
    side(rig,x,ox,oz,dy,out,normal){
      fresh(rig);
      const i=Math.floor(x/EVERY),k=x/EVERY-i,a=flankAt(rig,i,ox,oz),b=flankAt(rig,i+1,ox,oz);
      rig.localToWorld(out.copy(p1.copy(a.at).lerp(b.at,k)));
      normal.copy(n1.copy(a.n).lerp(b.n,k)).applyQuaternion(rig.getWorldQuaternion(q0)).normalize();
      out.y+=dy*.25;
      return out.addScaledVector(normal,.4);
    },
    towel(on){towel.visible=on;},
    frame(rig,id,u,dt){
      clock+=dt;
      held=id==='wet'||id==='rinse'?shower:id==='blow'||id==='fluff'?dryer:null;
      shower.visible=held===shower;dryer.visible=held===dryer;hose.visible=holder.visible=held===shower;
      if(held)api.top(rig,0,aimAt);
      noise(held===dryer);
      towel.visible=id==='towel';
      if(towel.visible){
        rig.updateWorldMatrix(true,true);
        api.top(rig,-4,p);towel.position.set(p.x,p.y-11.5,p.z);towel.scale.set(.86,13,14);
        rig.getWorldQuaternion(towel.quaternion);
      }
      // Foam grows while he lathers and is washed away by the rinse.
      if(id==='lather'&&cast0<FOAM){
        rig.updateWorldMatrix(true,true);
        for(const end=Math.min(FOAM,cast0+3);cast0<end;){
          const i=cast0++;
          const x=-14+27*((i*.618)%1),z=8*Math.sin(i*2.4);
          rig.localToWorld(from.set(x,90,z));dir.set(0,-1,0);
          const h=cast(rig);
          if(h)spots.push(rig.worldToLocal(h.point.clone()));
        }
      }
      const shown=id==='lather'?ramp(u*1.4):id==='rinse'?1-ramp(u*1.25):0;
      foam.count=Math.round(spots.length*shown);
      for(let i=0;i<foam.count;i++){
        rig.localToWorld(p.copy(spots[i]));
        const r=.55+.6*((i*.37)%1);
        foam.setMatrixAt(i,m.compose(p,q.identity(),s.set(r,r*.7,r)));
      }
      foam.instanceMatrix.needsUpdate=true;foam.visible=foam.count>0;
      // Water from the shower head, drips off a wet coat, and a spray when she shakes.
      const spray=id==='wet'||id==='rinse',flung=id==='shake'&&u<.75,drip=id==='lather'||id==='towel'&&u<.5;
      drops.count=spray||flung?DROPS:drip?12:0;
      drops.visible=drops.count>0;
      if(drops.count){
        api.top(rig,0,aimAt);
        for(let i=0;i<drops.count;i++){
          const k=(clock*(spray?2.6:1.6)+i*.618)%1,an=i*2.399;
          if(spray){p.copy(tip).lerp(aimAt,k);p.x+=Math.cos(an)*5*k+(i%3-1)*4*Math.sin(clock);p.z+=Math.sin(an)*5*k;}
          else if(flung){const r=9+34*k;p.set(aimAt.x+Math.cos(an)*r,aimAt.y-6+22*k-30*k*k+(i%5)*2,aimAt.z+Math.sin(an)*r);}
          else p.set(aimAt.x+Math.cos(an)*10,(aimAt.y-8)*(1-k*k)+TRAY,aimAt.z+Math.sin(an)*13);
          drops.setMatrixAt(i,m.compose(p,q.identity(),s.set(1,spray?2.2:1.2,1)));
        }
        drops.instanceMatrix.needsUpdate=true;
      }
    },
    // The tool rides in his right palm, nozzle towards her; the hose runs from the wall to it.
    follow(palm){
      if(!held||!palm)return;
      palm.updateWorldMatrix(true,false);
      palm.localToWorld(held.position.set(0,.2,-.11));
      held.lookAt(aimAt);held.updateMatrixWorld(true);
      held.localToWorld(tip.set(0,held===dryer?2.5:-1,held===dryer?11:9));
      if(held!==shower)return;
      held.localToWorld(b.set(0,0,-6.5));a.set(HOLDER.x-cx,HOLDER.y,HOLDER.z-cy);
      const at=(k,out)=>out.copy(a).lerp(b,k).setY(a.y+(b.y-a.y)*k-70*k*(1-k));
      for(let i=0;i<HOSE;i++){
        at(i/HOSE,p);at((i+1)/HOSE,dir);dir.sub(p);const len=dir.length();
        hose.setMatrixAt(i,m.compose(p.addScaledVector(dir,.5),q.setFromUnitVectors(up,dir.normalize()),s.set(1,len,1)));
      }
      hose.count=HOSE;hose.instanceMatrix.needsUpdate=true;
    },
    quiet(){noise(false);},
    reset(){noise(false);forget();sampledOn=null;held=null;spots=[];cast0=0;shower.visible=dryer.visible=towel.visible=hose.visible=holder.visible=false;drops.count=foam.count=0;drops.visible=foam.visible=false;},
  };
  api.reset();
  return api;
}

export function installBath({T,host,scene,groups,cx,cy,fpv,play,brain}){
  const props=createBathProps(T,scene,cx,cy);
  // The same clock as the house: the chosen time of the day slider, else Taipei now.
  let shown=null;
  globalThis.addEventListener?.('home3d:solar',({detail})=>{shown=detail&&!detail.live?Math.floor(detail.minute/60)%24:null;});
  const hour=()=>shown??(new Date().getUTCHours()+8)%24;
  const bath=createBath({T,fpv,brain,groups,cx,cy,hour,stopPlay:()=>play?.game?.stop(),
    busy:()=>!!play?.game?.phase||!!fpv.ownerActivity,
    resume(was){
      if(was&&fpv.startScene){const t=fpv.startScene(was,'回到剛才的事');if(t?.state!=='fail')return;}
      if(host.dataset.fpvLife!=='1')host.querySelector('.quick [data-action="life"]')?.click();
    }},props);
  // 暫停 is the page's own button (it stops the whole picture); the dryer must fall silent with it.
  const hush=()=>{if(globalThis.document?.hidden||host.hasAttribute('data-home-paused'))props.quiet();};
  if(globalThis.MutationObserver&&host.nodeType)new MutationObserver(hush).observe(host,{attributes:true,attributeFilter:['data-home-paused']});
  globalThis.document?.addEventListener('visibilitychange',hush);
  function run(what,dog){
    const id=IDS[dog===1?1:0],name=(what==='bath'?'洗澡':'吹毛');
    return command('bath:'+what+':'+id,NAMES[id]+' → '+name,t=>{
      if(quietHour(hour()))return t.fail(QUIET);
      if(!fpv.active)fpv.setActive(true,{avatar:true});
      if(!fpv.active)return t.fail('請先進入走動模式');
      let tries=0;
      const go=()=>{
        if(t.state!=='running')return;
        if((!fpv.playOwner||!brain()||!fpv.playHand)&&tries++<80)return void setTimeout(go,100);
        const why=bath.start(what,{dog:id,ticket:t});
        if(why)t.fail(why);else if(dog!==0&&dog!==1)host.homeNotice?.('一次洗一隻，先幫瑪吉');
      };
      go();
    },'bath');
  }
  return {bath,props,run,hour,tick:dt=>bath.tick(dt),render:()=>props.follow(fpv.playHand)};
}
