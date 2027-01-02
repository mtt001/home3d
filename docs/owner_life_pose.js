import {serveLow,JUICE_STOW as STOW,juiceStep,juiceAway} from './life_brew_schedule.js';
import {setKitchenActivity} from './kitchen_static.js';
import { fitBowlThumb } from './life_bowl_hold.js';
import {bowlHold,bowlPickup,bowlSupport,cradleThumb} from './life_bowl_hold.js';
import {typing,keyboard} from './life_typing.js';
import {remoteEnabled,makeRemote} from './life_remote.js';
import {readerGaze} from './life_reader.js';
import {watchBook} from './life_feed_gaze.js';
import {bites,dinnerBite} from './life_bite.js';
import {morningGreeting} from './life_morning.js';
// Wrist choreography in the avatar frame (+X right, -Z forward, cm above floor).
import {sideSleeper,inBed} from './life_rest.js';
import {slipperPair} from './life_socks.js';
import {makeBlanket} from './life_blanket.js';
import {brushing,toothbrush,rinseElbow} from './life_brush.js';
import {watering,wateringHands,wateringGrip} from './life_pour.js';
import {returnTime} from './life_remote.js';
import {atCounter,coffeeBeat,makeSaucer} from './life_saucer.js';
import {sipping,sipPose,coffeeMug,brewMug} from './life_sip.js';
import {armGuard} from './kitchen_brew.js';
import {setBrewMugTaken} from './kitchen_static.js';
import {makeBook,pageTurns,reading} from './life_read.js';
import {makePad,padGaze} from './life_pad.js';
import {readingHold} from './life_reading_hold.js';
import {restingHands,createLap,LAP_CURL} from './life_seated.js';
import {sinkFinish} from './life_sink_finish.js';
import {plateGrip,plateMotion,plateSlots,loadPlates} from './life_plates.js';
import {dryDishes,makeDrain,releaseAt} from './life_drain.js';
import {bowlMotion,dinnerBowl,carryDinner} from './life_carry.js';
import {grasp} from './life_transition.js';
import {isDaily,dailyRig} from './life_daily.js';
import {nightProps,recliner} from './life_night.js';
import {kitchen} from './life_kitchen.js';
import {targets,extendedLife,pulse,stir,smooth} from './life_story.js';
import {expressive} from './motion_dynamics.js';
// Raise the arms on an arc around the shoulders, so they stay long from wide to overhead.
// A straight line between those two wrist points folded the elbows into a goalpost.
export function stretchHands(t){
  const up=(8+68*(.5-.5*Math.cos(t*.9)))*Math.PI/180,reach=54;
  return [-1,1].map(s=>[s*(19+reach*Math.cos(up)),6,142+reach*Math.sin(up)]);
}
export function hands(id,t){
  if(id==='balcony'&&watering)return wateringHands(t);
  const custom=extendedLife&&targets(id,t);
  if(custom)return custom;
  const wave=Math.sin(t*2),lift=(.5-.5*Math.cos(t*1.35))**3;
  const arc=expressive?4*lift*(1-lift):0;
  switch(id){
    case 'coffee':return [[-13,23,106+2*wave],[11+3*arc,29-12*lift+4*arc,110+34*lift]];
    case 'pad':
    case 'read':return [[-15,20,91+wave],[15,20,91+wave]];
    case 'desk':return [[-9,28,80+1.3*Math.sin(14*t)],[10,27,80+1.4*Math.sin(17*t)]];
    case 'water':return [[-6,26,108+wave],[12,24,110+3*wave]];
    case 'stretch':return stretchHands(t);
    case 'cook':return [[-16,24,101],[6+5*wave,30+5*Math.cos(t*2),112+wave]];
    case 'eat':return [[-10,19,85],[10,24-17*lift,93+25*lift]];
    case 'tv':return [[-20,9,62],[13+2*arc,23+5*arc,76+7*lift]];
    case 'sleep':return [[-6,12,65+wave*.5],[5,11,67+wave*.5]];
  }
}

// Hands working close to the chest: without a tuck the elbows drift up behind the back.
const HANDWORK=new Set(['balcony','brew','coffee']);   // not feed: its side grips fix the wrists
// Worst measured, eligible activities from task F's 0.1 s real-rig baseline.
const WRIST_LIMITED=new Set(['fridge']);
// Elbow shape per hand (12/23): only the elbow moves here, so the forearm lines up with the
// hand without sending the elbow further back. [tuck, out, relax], fitted on the rig.
// Adjust elbow alignment without moving the hand.
export const ELBOW=new URLSearchParams(globalThis.location?.search).get('lifeElbow')==='off'?{}:{
  coffeeL:[.9,-.45,.38],coffeeR:[.12,-.25,0],brushL:[.2,.8,.3],brushR:[.85,-.75,0],fridgeR:[0,-.3,1],feedR:[.18,-.12,.27],
  feedL:[.2,-.25,.33],cookL:[.27,-.09,.48],cookR:[-.2,.05,.07],eatR:[.9,-.14,0],
};

function build(T,id,extra,root,head,menu,fromBrew=false){
  let dinner,book,mug,saucer,type,pad,readerFrame;
  const group=new T.Group(),left=new T.Group(),right=new T.Group(),base=new T.Group();
  group.add(left,right,base);
  left.name='life-L';right.name='life-R';
  const wood=0xb57842,ivory=0xfff3dc,ink=0x253341,green=0x429890;
  function mesh(parent,geo,color,x,y,z){
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.65}));
    m.position.set(x,y,z);parent.add(m);return m;
  }
  const box=(p,c,x,y,z,w,h,d)=>mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z);
  const cup=(p,c,x,y,z,r,h,b=r)=>mesh(p,new T.CylinderGeometry(r,b,h,20),c,x,y,z);
  const loop=(p,c,x,y,z,r)=>mesh(p,new T.TorusGeometry(r,.85,7,20),c,x,y,z);
  if(id==='coffee'){
    if(sipping){
      mug=(fromBrew?brewMug:coffeeMug)(T,right,mesh);
      saucer=makeSaucer(T,base,mesh);
    }
    else {
      loop(right,ivory,0,0,0,3);
      cup(right,ivory,-7,0,0,4.8,10,4);
      cup(right,0x492813,-7,5,0,4,.3);
    }
  }else if(id==='pad'){
    readerFrame=new T.Group();readerFrame.name='life-reader';group.add(readerFrame);
    pad=makePad(T,readerFrame,box);
  }else if(id==='read'&&pageTurns){
    readerFrame=new T.Group();readerFrame.name='life-reader';group.add(readerFrame);
    book=makeBook(T,readerFrame,box);
  }else if(id==='read'){
    for(const [p,s] of [[left,1],[right,-1]]){
      box(p,0x155060,7.5*s,0,0,15.2,22,1);
      box(p,ivory,7.5*s,0,.7,14.7,21,.8);
      for(let i=0;i<6;i++)box(p,ink,7*s,7-i*2,1.2,11,i?.35:1.5,.1);
      p.rotation.x=-.45;
    }
  }else if(id==='water'||(id==='balcony'&&!watering)){
    cup(right,green,-9,-6,0,8,15);loop(right,green,0,0,0,5);
    cup(right,green,-9,-4,-14,1,21,3).rotation.x=-1.12;
    if(id==='water'&&extra==='plant'){
      cup(base,0xb85632,0,60,-35,10,16,7);
      for(let i=0;i<8;i++){
        const a=i*2.4;
        const leaf=mesh(base,new T.SphereGeometry(1,8,6),i%2?0x507834:0x89ae51,6*Math.cos(a),75+i,-35+6*Math.sin(a));
        leaf.scale.set(4,12,3);leaf.rotation.z=-.65*Math.cos(a);
      }
    }
  }else if(id==='cook'&&!extendedLife){
    box(left,ink,6,-5,-8,3,3,22).rotation.y=-.65;
    cup(left,ink,16,-9,-16,15,7,12);cup(left,0xc65324,16,-5,-16,13,.5);
    cup(right,wood,0,-8,-4,.9,30).rotation.x=.48;
  }else if(id==='eat'){
    if(extra==='dinner'&&carryDinner)dinner=dinnerBowl(T,left,mesh,cup);
    else {cup(left,ivory,5,0,0,8,9,4);cup(left,0xeac78d,5,4.6,0,7,.5);}
    for(const x of [-1,1])box(right,wood,x,-4,-5,.65,.65,24).rotation.x=-.63;
    if(extra==='dinner'){
      // A cantilever tray spans the knees. Its feet remain outside the
      // seat and its far edge stops short of the existing work desk.
      // Cantilever the tray clear of the seat.
      box(base,wood,0,76,-15,61,3,30).name='life-dinner-top';
      for(const x of [-29,29]){
        box(base,wood,x,37.5,-24,2.5,75,3);
        box(base,wood,x,1,-14,2.5,2,26);
      }
      cup(base,ivory,10,78,-11,7,1);
      for(const part of [...base.children,...left.children,...right.children])part.material.transparent=true;
    }else if(extra==='tray'){
      box(base,wood,0,72,-39,68,3,40);if(extendedLife){
        for(const x of [-29,29])for(const z of [-54,-24])box(base,wood,x,36,z,3,72,3);
        cup(base,ivory,0,74,-38,12,2);
      }else{cup(base,ink,0,36,-39,2,72);cup(base,ink,0,1,-39,17,2);}
    }
  }else if(id==='tv'&&!remoteEnabled){
    box(right,ink,0,0,-4,5,2,17);box(right,0xff6843,0,1,-10,2,.5,2);
  }else if(id==='desk'&&typing){
    type=keyboard(T,base,root,head,box);
  }else if(id==='desk'){
    box(base,ink,0,77,-32,35,1,12);
    for(let i=0;i<4;i++)box(base,0x98acba,0,77.6,-36+i*2.7,31,.4,1.9);
  }
  if(extra==='stool'){
    cup(base,wood,0,43,20,17,4);cup(base,ink,0,21,20,3,42);cup(base,ink,0,1,20,16,2);
  }
  const parts={base,left,right,box,cup,mesh,root,head};
  const brush=brushing&&head&&id==='brush'&&toothbrush(T,parts,root,head);
  const update=!brush&&extendedLife&&(nightProps(T,id,parts)||kitchen(T,id,parts));
  const bite=dinner&&extendedLife&&bites&&head&&dinnerBite(T,parts,menu);
  const reader=pad?head&&padGaze(T,root,head,readerFrame):book&&watchBook&&head&&readerGaze(T,root,head,readerFrame);
  const remote=id==='tv'&&remoteEnabled&&makeRemote(T,parts);
  return {type,remote,reader,readerFrame,pad,bite,group,left,right,base,update,dinner,book,mug,saucer,brush};
}

export function lifeRig(T,root,arms,model){
  const washAxis=new T.Vector3(),washPalm=new T.Quaternion(),washTurn=new T.Quaternion();
  // During a release the body can begin turning or walking before the hands
  // reach rest. Keep the last body-space contacts while they come down.
  const releaseHands=[0,1].map(()=>({wrist:new T.Vector3(),elbow:new T.Vector3(),
    pole:new T.Vector3(),live:new T.Vector3(),goal:new T.Vector3(),hand:new T.Quaternion()}));
  for(const h of releaseHands)h.options={hand:h.hand,bend:h.pole,bendWeight:1,shoulderFollow:false};
  let releaseId=null,releaseWeight=null,releaseDt=1/60,releasing=false,releaseAge=0;
  const lastRoot=new T.Vector3(),rootAt=new T.Vector3();
  let rootSeen=false;
  const unEase=w=>.5-Math.sin(Math.asin(Math.max(-1,Math.min(1,1-2*w)))/3);
  function releaseHand(i,limit){
    const side=i?'R':'L',s=arms.sides[side],h=releaseHands[i];
    if(!s?.palm||!s.fore||!s.arm)return false;
    root.worldToLocal(s.palm.getWorldPosition(h.goal));
    const speed=170;
    const distance=h.goal.distanceTo(h.wrist);
    const elbow=root.worldToLocal(s.fore.getWorldPosition(h.live)).distanceTo(h.elbow);
    const u=releasing?Math.max(0,Math.min(1,(releaseAge-.2)/.3)):0,blend=u*u*(3-2*u);
    if(limit&&(distance>speed*releaseDt||elbow>speed*releaseDt)){
      if(distance>speed*releaseDt){
        h.goal.sub(h.wrist).multiplyScalar(speed*releaseDt/distance+(1-speed*releaseDt/distance)*blend).add(h.wrist);
      }
      root.localToWorld(h.goal);
      const sideSign=Math.sign(root.worldToLocal(s.arm.getWorldPosition(washAxis)).x)||1;
      h.pole.copy(h.elbow);
      h.pole.x=sideSign*Math.max(17,sideSign*h.pole.x);
      h.pole.lerp(h.live,blend);   // the elbow comes home together with the hand
      root.localToWorld(h.pole).sub(s.arm.getWorldPosition(washAxis));
      s.palm.getWorldQuaternion(h.hand);
      arms.reachTo(h.goal,side,h.options);
    }
    root.worldToLocal(s.palm.getWorldPosition(h.wrist));root.worldToLocal(s.fore.getWorldPosition(h.elbow));
    return limit&&(distance>speed*releaseDt||elbow>speed*releaseDt);
  }
  function finishRelease(){
    if(!releaseId)return;
    if(releasing)releaseAge+=releaseDt;
    const limit=releasing&&releaseAge<=.5;
    const l=releaseHand(0,limit),r=releaseHand(1,limit);
    if(releaseAge>.5){releaseId=null;releasing=false;return;}
    if(releasing&&!l&&!r&&releaseWeight==null){releaseId=null;releasing=false;}
  }
  const greet=morningGreeting(T,root,model,arms);
  const rest=recliner(T,model),sleeper=sideSleeper(T,root,model,arms);
  const cache=new Map(),target=new T.Vector3(),restAt=new T.Vector3();
  const brushPole=new T.Vector3();
  const spine=model?.getObjectByName('Abdomen'),lean=new T.Quaternion();
  const head=model?.getObjectByName('Head');
  const sip=sipping&&head&&sipPose(T,root,head);
  let handGrip,panGrip,daily,thumbFit,facewash,tea,seen=0,fails=0;
  const late=n=>import(`./life_${n}.js${fails?'?r='+fails:''}`).then(m=>m[n+'Rig'](T,root,arms,model),e=>{fails++;console.warn(n,e);});
  let previous,dinner,parked,departure,canGrip,activeReader;
  const counterWorld=new T.Matrix4();
  const slippers=slipperPair(T,root),blanket=makeBlanket(T,root);
  // Per rig and arm: neither hand inherits the other hand's last swivel.
  let guard,rinseArm;
  let sleeveFrame=0,brewTwist=false,washTwist=false,sleeveHooked={};
  // Ease the sleeve swivel without moving the palm off the solved grip.
  function easeSleeve(side){
    const forearm=arms.sides[side].fore;
    if(!forearm)return;
    sleeveHooked[side]=true;
    for(const joint of forearm.children){
      if(!joint.name.startsWith('forearm-twist-'))continue;
      const updateWorld=joint.updateMatrixWorld,rotation=joint.quaternion.clone();
      let lastFrame=-1,settling=true;
      joint.updateMatrixWorld=function(force){
        updateWorld.call(this,force);
        const active=washTwist||side==='L'&&brewTwist;
        if(!active&&!settling)return;
        if(lastFrame!==sleeveFrame){
          const angle=rotation.angleTo(this.quaternion);
          settling=active||angle>.18;
          if(settling&&angle>.18)rotation.slerp(this.quaternion,.18/angle);
          else rotation.copy(this.quaternion);
          lastFrame=sleeveFrame;
        }
        if(settling){
          this.quaternion.copy(rotation);
          this.updateMatrix();
          this.matrixWorld.multiplyMatrices(this.parent.matrixWorld,this.matrix);
        }
      };
    }
  }
  // When he stops early the right arm also eases out of its solved pose, so the
  // elbow stays clear of the shirt. The idle left arm only follows its target.
  // Ease the elbows out with the hands on exit.
  const brewReach=(t,w,i)=>t>=44?w:!i||t<19?1:t<27?.11+.89*w:t<=31?.05+.95*w:.7+.3*w;
  const counterPole=new T.Vector3(),lapAt=new T.Vector3(),cupTurns=[{},{}],brewTurns=[{},{}];
  const brewDir=new T.Vector3(),brewEnd=new T.Vector3(),brewFore=new T.Vector3(),brewAxis=new T.Vector3(0,1,0);
  const brewPalm=new T.Quaternion(),brewSwing=new T.Quaternion(),brewInv=new T.Quaternion();
  const brewWrist=[{q:new T.Quaternion()},{q:new T.Quaternion()}];
  const releasePose=[0,1].map(()=>Array.from({length:4},()=>new T.Quaternion()));
  const lidPose=Array.from({length:4},()=>new T.Quaternion());
  let lidHeld=false;
  let brewWas=0,brewLeaving=false,brewEase=.3;
  function constrainBrewWrist(s,strength,bend=Math.PI/3){
    s.palm.getWorldPosition(brewEnd);
    s.fore.getWorldPosition(brewFore);
    s.palm.getWorldQuaternion(brewPalm);
    brewDir.copy(brewEnd).sub(brewFore).normalize().applyQuaternion(brewInv.copy(brewPalm).invert());
    const angle=Math.acos(Math.max(-1,Math.min(1,brewDir.y))),max=bend;
    if(angle>max){
      brewSwing.setFromUnitVectors(brewAxis,brewDir).slerp(brewInv.identity(),max/angle);
      brewSwing.premultiply(brewPalm).multiply(brewInv.copy(brewPalm).invert());
      arms.turn(s.palm,brewSwing,strength);
    }
  }
  function alignBrewWrist(side,t,weight,bend){
    const s=arms.sides[side];
    const strength=t>=44?weight:1;
    constrainBrewWrist(s,strength,bend);
    const last=brewWrist[side==='L'?0:1];
    s.palm.getWorldQuaternion(brewPalm);
    const dt=last.t==null?Infinity:Math.abs(t-last.t);
    const step=20*(dt||1/60)+(1-strength)*Math.PI,turn=last.q.angleTo(brewPalm);
    if(dt<.12&&turn>step){
      brewSwing.copy(last.q).slerp(brewPalm,step/turn);
      brewSwing.multiply(brewInv.copy(brewPalm).invert());
      arms.turn(s.palm,brewSwing);
      constrainBrewWrist(s,strength,bend);
    }
    arms.limitWrist(s,{side:29.5});
    s.palm.getWorldQuaternion(last.q);last.t=t;
  }
  function animate(pose,x,z,yaw,seated,cx,cy){
    if(pose?.id!=='tea')tea?.idle?.();
    const basin=pose?.id==='facewash'||pose?.id==='handwash';
    if(!basin)facewash?.idle?.();
    root.getWorldPosition(rootAt);
    if(rootSeen&&rootAt.distanceTo(lastRoot)>90){
      releaseId=releaseWeight=null;releasing=false;releaseAge=0;
    }
    lastRoot.copy(rootAt);rootSeen=true;
    root.userData.juiceClock=pose?.id==='juice'?pose.t+(pose.stow??0):null;
    sleeveFrame++;brewTwist=pose?.id==='brew';
    washTwist=basin;
    if((brewTwist||washTwist)&&!sleeveHooked.L)easeSleeve('L');
    if(washTwist&&!sleeveHooked.R)easeSleeve('R');
    // Carrying the dogs' dishes from the counter has its own props and hands: nothing of the jug's.
    if(pose?.id==='feed'&&pose.fromKitchen)pose={...pose,id:'serve'};
    const teaReady=pose?.id==='tea'&&typeof tea==='function';
    setKitchenActivity(pose?.id==='juice'&&pose.stow>=STOW||pose?.id==='tea'&&!teaReady?null:pose?.id);
    setBrewMugTaken(teaReady||pose?.id==='coffee'&&!!pose.fromBrew);
    thumbFit=null;
    if(pose?.id!=='coffee')for(const turn of cupTurns)turn.t=null;
    if(pose?.id!=='brew'&&pose?.id!=='juice'){
      for(const turn of brewTurns)turn.t=null;
      for(const wrist of brewWrist)wrist.t=null;
      brewWas=0;brewLeaving=false;
    }
    // He leaves them on the floor as his feet go up, and steps back into them on waking.
    slippers.visible=inBed(pose);
    slippers.position.y=-root.position.y;
    if(!pose)blanket.update(pose);
    if(previous)previous.visible=false;
    if(parked){
      // Preserve the last counter frame while walking to the next station.
      if(!pose&&departure.coffeeExit){
        root.updateWorldMatrix(true,false);
        parked.visible=true;
        parked.matrixAutoUpdate=false;
        parked.matrix.copy(root.matrixWorld).invert().multiply(counterWorld);
        parked.matrixWorldNeedsUpdate=true;
        return;
      }
      parked.matrixAutoUpdate=true;
      parked=departure=null;
    }
    if(!pose){
      releaseWeight=null;
      if(releasing)finishRelease();else releaseId=null;
      return;
    }
    const limited=pose.id==='vacuum';
    if(limited){
      if(releaseId===pose.id&&releaseWeight!=null&&(pose.weight<releaseWeight||releasing&&pose.weight===releaseWeight)){
        const rate=1.6;
        releaseDt=Math.max(.001,(unEase(releaseWeight)-unEase(pose.weight))/rate);
        releasing=true;
      }else if(releaseId!==pose.id||pose.weight>=releaseWeight)releasing=false;
      if(!releasing)releaseAge=0;
      releaseId=pose.id;releaseWeight=pose.weight;
    }else{releaseId=releaseWeight=null;releasing=false;}
    // 'water' is the balcony scene's old name: one watering can, held by its handle.
    if(watering&&pose.id==='water')pose={...pose,id:'balcony'};
    if(pose.id==='tea'){
      blanket.update();
      tea||seen===pose.anchor||(seen=pose.anchor,tea=late('tea').then(r=>tea=r));
      if(typeof tea==='function')tea(pose,x,z,cx,cy);
      return;
    }
    if(basin){
      blanket.update();
      facewash||seen===pose.anchor||(seen=pose.anchor,facewash=late('facewash').then(r=>facewash=r));
      if(typeof facewash==='function')facewash(pose,x,z,cx,cy);
      return;
    }
    if(isDaily(pose.id)){
      blanket.update();
      previous=(daily??=dailyRig(T,root,arms,model))(pose,x,z,yaw,seated);
      finishRelease();return;
    }
    const {id,t,weight}=pose,extra=id==='balcony'?undefined:pose.extra,key=id+extra+(pose.menu?.food??'')+(pose.fromBrew?'brewMug':'');
    if(id==='juice'&&pose.end)pose={...pose,sceneOrigin:{x:pose.end.x-x,z:pose.end.y-z}};
    // The counter and its props stay put while he side-steps along them.
    if(id==='juice'&&pose.anchor){
      const k=juiceStep(pose),a=pose.anchor.angle||0;
      pose={...pose,sceneOrigin:{x:pose.sceneOrigin.x+k*Math.cos(a),z:pose.sceneOrigin.z+k*Math.sin(a)}};
    }
    if(!cache.has(key)){
      const prop=build(T,id,extra,root,head,pose.menu,pose.fromBrew);cache.set(key,prop);root.add(prop.group);
    }
    const prop=cache.get(key);
    const {group,left,right,base,update}=prop;
    activeReader=(id==='read'||id==='pad')?prop:null;
    if(id!=='brew'||pose.stow==null||weight>=1)lidHeld=false;
    if(weight!==brewWas){const leaves=weight<brewWas;if(leaves&&!brewLeaving)brewEase=Math.min(.3,brewWas);brewLeaving=leaves;brewWas=weight;}
    previous=group;group.visible=true;
    const points=id==='serve'?[[-13,23,99],[13,23,99]]:hands(id,sleeper&&id==='wake'?Math.max(0,t-1.43):t);
    if(id==='tv'&&!prop.remote&&seated?.rests)for(let i=0;i<2;i++){
      const [s,h,z]=seated.rests[i];
      points[i][0]=s;points[i][1]=-z;points[i][2]=h+root.position.y;
    }
    // The pan hand a little inward and forward: the elbow stays by the ribs.
    if(id==='cook'){points[0][0]-=5;points[0][1]+=5;}
    if(id==='sleep'||id==='wake')sleeper?.(pose,points);
    const counter=atCounter(pose);
    if(prop.saucer){
      prop.saucer.visible=!!counter&&!pose.fromBrew;
      if(counter)prop.saucer.position.y=pose.height;
    }
    // Lean toward the worktop during the pour-over so both wrists can
    // reach the vessels without extending the elbows through the counter.
    // Lean toward the worktop for the pour-over.
    if(id==='brew'&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),
      -weight*(.23*pulse(t,12.2,16.7,.9)+.22*pulse(t,11.2,13.2,.4)+.22*pulse(t,.5,4.7,.9)+.34*pulse(t,33.1,42.8,.8)+.2*pulse(t,16.6,19.8,.9)
        +.17*pulse(t,12.2,14.4,.6)+.2*pulse(t,17.6,20.8,.7))));
    // At the grinder outlet his left shoulder leads, so the hand gets the cup there.
    if(id==='brew'&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(0,1,0),-.2*weight*pulse(t,17.6,20.6,.7)));
    const juiceWork=id==='juice'?1-(pose.stow==null?0:Math.min(1,pose.stow/STOW)**2*(3-2*Math.min(1,pose.stow/STOW))):1;
    if(id==='juice'&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),
      -weight*juiceWork*(.22-.14*pulse(t,17.5,47,1.5)+.10*pulse(t,17.5,39.5,1.5)
        // The hook is at the back of the worktop: he leans to it to take the bell down and to hang it up.
        +.10*pulse(t,18.6,21.8,.8)+.17*pulse(t,36.6,41,1.2))));
    if(id==='juice'&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(0,1,0).applyQuaternion(root.quaternion),weight*juiceWork*(.23*pulse(t,19,32,2)+.23*pulse(t,38,48,1.5)+.23*pulse(t,49.9,52.8,1))));
    const low0=id==='serve'?serveLow({...pose,fromKitchen:true}):0;
    if(low0&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),-.95*low0*weight));
    if(id==='feed'&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),.12*weight*smooth(t-1.3)));
    // Meet the rising cup halfway, before solving the rim from the lip.
    if(counter&&spine&&ELBOW.coffeeR){
      const nod=.34*weight*pulse(coffeeBeat(pose),1.65,5.45,1.2);
      arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),-nod));
    }
    const drink=prop.mug&&sip?sip(counter?Math.min(6.3,coffeeBeat(pose)):t,points,!!counter):null;
    // After the pour-over there is no saucer to carry: the free hand hangs at his side.
    const free=counter&&pose.fromBrew&&!!drink;
    if(free){points[0]=[-25,4,80];drink.brace=0;}
    // Follow the spout with a small lean before the wrists solve the grip.
    if(id==='balcony'&&watering&&spine){
      const leanIn=.045*weight*pulse(t%14,1.5,13.8,1.1);
      arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),-leanIn));
    }
    const can=watering&&id==='balcony'&&(canGrip??=wateringGrip(T,root,head))(t,arms,weight,points);
    if(id==='brush'&&head){
      const nod=.4*pulse(t%14,9.5,13.8,1.15)*weight;
      arms.turn(head,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),-nod));
    }
    const cleaning=prop.brush&&prop.brush(t,points);
    update?.watch?.(t,arms,weight);
    // At the stove the trunk goes a little with the spoon: round with each stroke, forward as he lifts the pan.
    if(id==='cook'&&update?.watch&&spine){
      const sweep=t*3.1;
      arms.turn(spine,lean.setFromAxisAngle(target.set(0,1,0),.02*Math.sin(sweep)*weight));
      arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),
        -(.005*(1+Math.cos(sweep))+.022*stir(t).lift)*weight));
    }
    const milk=update?.prepare?.(t,points,arms,weight,pose);
    const serving=update?.serve?.(t,points,arms,weight,pose.dining);
    const remote=prop.remote&&prop.remote(pose,points,arms);
    if(remote&&seated?.rests){
      const beat=t%40,u=Math.min(1,Math.max(0,(beat-7.2)/1.5)),
        v=Math.min(1,Math.max(0,(40-beat)/1.5));
      remote.restK=u*u*(3-2*u)*v*v*(3-2*v)*(pose.remoteReturn!=null?1-(Math.min(1,pose.remoteReturn/returnTime)**2*(3-2*Math.min(1,pose.remoteReturn/returnTime))):1);
      if(remote.restK){
        prop.restHands??=restingHands(T,root);
        const hands=prop.restHands(t,seated.restChoice);
        prop.lap??=createLap(T,root);
        for(let i=0;i<2;i++){
          if(prop.lap(i,seated.restChoice,lapAt,hands[i],!!i)){
            const rest=seated.rests[i];rest[0]=lapAt.x;rest[1]=lapAt.y;rest[2]=lapAt.z;
          }
          const [s,h,z]=seated.rests[i],p=points[i],k=remote.restK;
          p[0]+=(s-p[0])*k;p[1]+=(-z-p[1])*k;p[2]+=(h+root.position.y-p[2])*k;
          // The handset rests with the right hand on the thigh. Keep its grip
          // until the original return sequence puts it back on the tray.
          if(i)continue;
          remote.hands[i]??=hands[i].clone();
          remote.hands[i].slerp(hands[i],k);
        }
      }
    }
    if(prop.type&&spine)arms.turn(spine,lean.setFromAxisAngle(target.set(1,0,0).applyQuaternion(root.quaternion),-.09*weight));
    const keys=prop.type?.(pose,points,arms);
    const palms=keys||remote||serving||prop.bite||milk||cleaning||can||drink;
    const page=prop.book&&reading(t);
    if(page)for(const hand of points){
      hand[1]+=11*page.lift;
      hand[2]+=10*page.lift;
    }
    if(prop.dinner)dinner=prop.dinner;
    if(prop.bite)prop.bite.plan(pose,points,arms);
    const plates=dinner&&plateMotion(pose,points);
    const motion=plates||(dinner?bowlMotion(pose,points):null);
    const bowlContact=(motion||prop.bite)&&!plates&&grasp(pose,0,points[0]);
    const pickup=bowlPickup&&dinner&&prop.bite&&bowlContact&&bowlContact.lift<1&&!motion;
    const support=bowlHold&&(motion||pickup)&&!plates&&
      (dinner.support??=bowlSupport(T,root))(pose,motion,prop.bite?.hands[0],bowlContact);
    const finish=dinner&&sinkFinish(pose,points);
    const grip=counter&&grasp(pose,1,points[1]);
    // Approach from the side so the thumb clears the rim before closing.
    if(grip&&drink?.grasp)grip.aim[0]+=3.5*Math.sin(Math.PI*grip.reach);
    // The dispenser waits low and a little beyond a straight arm: he stoops
    // for it, so the hand meets it wherever the idle sway has his shoulders.
    // Bend toward the low dispenser.
    const low=grip||(id==='feed'&&grasp(pose,1,points[1]));
    const bend=low ? (counter ? .44 : .17)*(1-low.lift)*low.reach : finish?.lean??motion?.lean;
    if(spine&&bend){
      target.set(1,0,0).applyQuaternion(root.quaternion);
      arms.turn(spine,lean.setFromAxisAngle(target,-bend*weight));
    }
    if(dinner){
      const {bowl,rice}=dinner;
      const drying=dryDishes&&pose.washBowl;
      if(drying)prop.rack??=makeDrain(T,group);
      if(drying&&loadPlates){
        prop.drainPlates??=plateSlots(T,prop.rack,left.getObjectByName('life-wash-plate'));
        prop.drainPlates(t,weight);
      }
      if(prop.rack){
        prop.rack.visible=!!drying;
        prop.rack.children[0].material.opacity=weight;
      }
      const parked=drying&&t>=releaseAt;
      const parent=parked?prop.rack:motion?left:dinner.left;
      if(bowl.parent!==parent)parent.add(bowl);
      if(parked)bowl.position.set(0,4.5,0);
      else bowl.position.set(5,0,0);
      bowl.rotation.z=parked?Math.PI:motion?.tilt??0;
      bowl.material.opacity=motion?.opacity??weight;
      rice.material.opacity=(motion?.food??1)*weight;
      rice.visible=!parked&&rice.material.opacity>0;
      if(motion?.sponge)points[1]=motion.sponge;
    }
    base.position.set(0,-root.position.y,0);
    if((counter||extra==='dinner')&&Number.isFinite(x)&&Number.isFinite(z)){
      // Furniture stays in the station frame as the body settles.
      root.worldToLocal(base.position.set(x,0,z));
      base.rotation.y=Number.isFinite(yaw)?-yaw-root.rotation.y:0;
    }
    if(id==='juice'&&pose.anchor){
      root.worldToLocal(base.position.set(pose.anchor.x-(pose.sceneOrigin?.x||0),0,pose.anchor.y-(pose.sceneOrigin?.z||0)));
      base.rotation.y=-(pose.anchor.angle||0)-root.rotation.y;
    }
    if(prop.saucer&&!counter)base.rotation.y=0;
    if(extra==='dinner'){
      // Barely there, the table is not drawn: a hand still resting from the last seat is not seen through it.
      base.visible=right.visible=weight>.15;
      // Getting up from it (the scene fading out), the bowl hand draws back over the near edge first.
      if(weight!==prop.was){prop.leaving=weight<prop.was;prop.was=weight;}
      // Fade in at full height instead of growing through the knees.
      for(const part of base.children)part.material.opacity=weight;
    }else base.scale.setScalar(counter||id==='brew'||id==='juice'||id==='bowls'||id==='serve'||id==='fridge'?1:weight);
    for(const [i,side] of ['L','R'].entries()){
      const carrying=!i&&motion;
      if(i)update?.guide?.(t,points,pose);
      if(finish&&i)points[i]=finish.aim;
      const contact=i&&grip?grip:!i&&bowlContact?bowlContact:grasp(pose,i,points[i]);
      const tool=serving?.handle?.(i,contact)??(i?(can?.handle?.(contact)??update?.spatulaGrip?.(t,pose)):update?.panGrip?.(t,contact,pose));
      const [s,f,h]=(!i&&support?.aim)||carrying?.aim||contact?.aim||points[i],p=i?right:left;
      if(extra==='dinner'&&i&&!prop.bite){
        // Rest the chopsticks flat across the plate until the grip closes.
        const rest=1-(contact?.lift??1);
        for(const stick of right.children){
          stick.rotation.x=-.63*(1-rest);
          stick.position.y=-4+.825*rest;
          stick.position.z=-5+11.25*rest;
        }
      }
      root.localToWorld(target.set(s,h-root.position.y,-f));
      // A free hand that has settled somewhere else for a while.
      const rest=!i&&seated?.handK>0?seated.handK:0;
      if(rest){
        const [s,f,h]=seated.handAt;
        target.lerp(root.localToWorld(restAt.set(s,h+seated.handLift-root.position.y,-f)),rest);
      }
      if(counter&&i&&contact.lift<1){
        const [sx,sf,sh]=contact.start;
        const delta=prop.delta??=new T.Vector3();
        base.localToWorld(delta.set(sx,sh,-sf));
        const raw=prop.raw??=new T.Vector3();
        root.localToWorld(raw.set(sx,sh-root.position.y,-sf));
        target.addScaledVector(delta.sub(raw),1-contact.lift);
      }
      // On the way to and from the brewed mug the fingers pass above the worktop's edge.
      if(free&&i)target.add(restAt.set(0,14,4).applyQuaternion(root.quaternion).multiplyScalar(Math.sin(Math.PI*contact.reach)));
      if((prop.pad||prop.book)&&!i){
        prop.hold??=readingHold(T,root,prop.readerFrame,!!prop.book);
        prop.hands=prop.hold(pose,prop.readTargets??=[new T.Vector3(),new T.Vector3()],page);
      }
      if(prop.hold){
        target.copy(prop.readTargets[i]);
        if(page&&i)prop.book(page,target);

      }
      const handReach=(!i&&support?.reach!=null)?support.reach:contact?.reach;
      let reach=carrying?.reach??(id==='brew'?brewReach(t,weight,i):weight)*(finish?(i?finish.right:finish.left):(handReach??1));
      // The book starts on his lap. Both hands arrive before he lifts it;
      // during release it leaves with the left one.
      if(prop.book) {
        const enter=Math.min(1,Math.max(0,t/1.05)),leave=Math.min(1,Math.max(0,weight/.8));
        reach=enter*enter*(3-2*enter)*leave*leave*(3-2*leave);
      }
      // During the final release, ease the switch hand back toward his side.
      if(id==='brew'&&i&&pose.stow!=null&&t<19)reach*=.9+.1*weight;
      const tray=!i&&id==='eat'&&!motion&&arms.onFeet&&prop.leaving&&weight<1&&base.getObjectByName('life-dinner-top');
      if(tray){
        const near=prop.near??=new T.Vector3(), gone=Math.min(1,(1-weight)/.4), over=gone*gone*(3-2*gone);
        tray.updateWorldMatrix(true,false);
        tray.worldToLocal(near.copy(target)).set(near.x,11,24);
        target.lerp(tray.localToWorld(near),over);
        // It stays up until it is clear of the table, then comes down beside it.
        const up=Math.min(1,weight/.6);
        reach=(handReach??1)*up*up*(3-2*up);
      }
      const holding=!i&&support&&support.weight>0;
      // What he eats with is rigid in the hand, so the hand goes to where its tip is wanted.
      if(i&&prop.bite){
        const lift=contact?.lift??1;
        if(lift>0)target.lerp(prop.bite.wrist(lift,weight,dinner.bowl,prop.wrist??=new T.Vector3()),lift);
      }
      const palmWeight=(holding?support.weight:prop.bite?(contact?.grip??1):remote&&!i?Math.max(remote.brace,remote.restK??0):palms&&!i?palms.brace*(id==='brush'?Math.min(1,Math.max(0,t/1.5))**2:1):remote?.pick??milk?.wrist??milk?.pick??1)
        * ((['tv','feed','coffee','fridge'].includes(id)||id==='wash'&&!pose.washBowl)||palms||holding||tool||id==='fridge'?1:contact?.wrist??1);
      const acrossJar=id==='feed'?(i?.51:.46)*Math.min(1,Math.max(0,(16-(i?s:-s))/12)):0;
      const elbow=ELBOW[i?id+'R':id+'L'];
      // Keep the free elbow in until the palm rotates to support the cup.
      const braceCup=counter&&!i?drink.brace:1;
      const settle=counter&&!i?Math.min(1,Math.max(0,(t-.65)/1.25)):1;
      const wristLimits=id==='brew'||id==='juice'?{fixedGrip:true,rate:3.5,swivel:1.1,flexion:40,extension:40,side:25}:WRIST_LIMITED.has(id)?{flexion:74.5,extension:69.5,side:29.5}:
        id==='balcony'?{fixedGrip:true,swivel:i ? .72 : 1.1}:
        // Keep the pads opposed on the cup. Give the elbow extra swivel only during the sip.
        id==='coffee'&&i?{fixedGrip:true,rate:5.2,flexion:40,extension:40,side:28,swivel:.30+.26*pulse(coffeeBeat(pose),1.65,5.45,1.2)}:
        id==='coffee'?{fixedGrip:true,rate:1.2,swivel:1.7}:
        id==='brush'&&i?{flexion:51.5,extension:69.5,side:48.5}:
        id==='brush'?{fixedGrip:true}:null;
      if(id==='brew'||id==='juice'){
        wristLimits.history=brewTurns[i];
        // The pose clock stops at the end while the exit blend continues.
        const fadeTime=t>=(id==='juice'?52:44)?(1-(.5-Math.sin(Math.asin(1-2*weight)/3)))*.625:0;
        wristLimits.time=t+fadeTime+(pose.stow??0);wristLimits.weight=weight;
        if(t>=(id==='juice'?52:44))wristLimits.rate=3.5+80*(1-weight);
      }
      if(id==='coffee'&&wristLimits?.fixedGrip){
        wristLimits.history=cupTurns[i];
        wristLimits.time=t;
        wristLimits.weight=weight;
      }
      // At the worktop the elbows point down and out; armGuard then clears them.
      const joints=(id==='brew'||id==='juice')&&[arms.sides[side].arm.parent,arms.sides[side].arm,arms.sides[side].fore,arms.sides[side].palm];
      // Once the lid is down, release the left arm over the whole fade.
      // Near idle the wrist solver can choose the opposite elbow swivel.
      const lidRelease=id==='brew'&&!i&&pose.stow!=null&&t>=11.9&&t<12.9;
      const release=lidRelease?1:brewEase;
      const idle=joints&&brewLeaving&&weight<release&&releasePose[i];
      if(idle)for(let n=0;n<4;n++)idle[n].copy(joints[n].quaternion);
      const brewing=id==='brew'||id==='juice'||counter&&pose.fromBrew;
      if(prop.hold)counterPole.set(i?.10:-.10,-1,.20).applyQuaternion(root.quaternion);
      if(remote?.restK)counterPole.set(i?.15:-.15,-1,.20).applyQuaternion(root.quaternion);
      // The supporting watering elbow hangs below the shoulder, close to the ribs.
      if(id==='balcony')counterPole.set(i?.12:-.10,-2,.12).applyQuaternion(root.quaternion);
      if(id==='brush'&&i)brushPole.set(0,-1,0).applyQuaternion(root.quaternion);
      if(brewing){counterPole.set(i?.49:-.29,-1,-.04-Math.min(1,Math.max(0,(15-(i?s:-s))/28))*1.4).applyQuaternion(root.quaternion);wristLimits.swivel=.5;}
      if(id==='juice'){
        const torso=root.getObjectByName('Torso');
        // With nothing in it the left elbow points back, not out.
        if(!i)counterPole.set(1+5*juiceWork,-1-.2*juiceWork,1.2-juiceWork).lerp(new T.Vector3(.6,-.7,-.7),juiceAway(t)).applyQuaternion(torso.getWorldQuaternion(new T.Quaternion()));
        else counterPole.set(.5,-1,-.3).applyQuaternion(root.getWorldQuaternion(new T.Quaternion()));
      }
      if(id==='juice'){
        // Protract the shoulder slightly before solving the elbow toward its own side.
        const arm=arms.sides[side].arm,shoulder=arm.parent;
        const origin=shoulder.getWorldPosition(new T.Vector3());
        const ray=arm.getWorldPosition(new T.Vector3()).sub(origin);
        const pourReach=i?pulse(t,44.5,46.8,.5):0;
        const releaseReach=i?pulse(t,38.5,40.5,.6):0;
        // The right shoulder goes with the hand to the hook at the back of the worktop.
        const hook=i?Math.max(pulse(t,19,22.4,.7),pulse(t,37,40.6,1)):0;
        const outward=new T.Vector3(i?1+.4*pourReach:-1.08-.2*pulse(t,0,6,1),-.15,.45+.3*pourReach-.3*pulse(t,18.3,22.1,.7)-.2*releaseReach-(i?1.2*pulse(t,38,48,1.5)+.9*hook:0)).applyQuaternion(root.quaternion).normalize();
        const follow=new T.Quaternion().setFromUnitVectors(ray.normalize(),outward);
        const turn=2*Math.acos(Math.min(1,Math.abs(follow.w)));
        arms.turn(shoulder,follow,weight*juiceWork*pulse(t,1.6,i?52.6:49.4,.8)*(i?1:1-juiceAway(t))*Math.min(1,(.8+.2*pourReach+.3*hook)/Math.max(.001,turn)));
      }
      if(id==='tv'&&!remote)prop.restHands??=restingHands(T,root);
      arms.reachTo(target,side,{bend:id==='brush'&&i?brushPole:counterPole,bendWeight:id==='balcony'?weight:remote?.restK?weight*remote.restK:prop.hold?weight:id==='brush'&&i?weight:brewing?weight:0,wind:id==='eat'&&!i,hand:remote?.restK?remote.hands[i]:id==='tv'&&!remote?prop.restHands(t,seated?.restChoice??1)[i]:prop.hands?.[i]??(holding?support.hand:tool?tool.hands[i]:free&&!i?null:palms?.hands[i]),palmWeight:tool?((id==='brew'||id==='juice')?(t<.625?Math.min(1,8*weight):weight*weight*weight):tool.weight):cleaning&&i?Math.max(0,2*weight-1):palmWeight,wristLimits,weight:reach,tuck:elbow?weight*elbow[0]:HANDWORK.has(id)||id==='serve'?weight:0,brace:i?(milk?.elbow??0):0,elbowOut:elbow?weight*((elbow[1]+acrossJar-.16*(1-braceCup))*settle-.06*(1-settle)):id==='balcony'?weight*(i?-.08:.04):id==='brew'?(i?0:-.55*(t<.625?weight*weight:2*weight-1)):i?(milk?.outR??0):0,relax:elbow?weight*elbow[2]*braceCup*settle:i?0:(milk?.relaxL??0)});
      if((brewing&&id!=='juice')||id==='bowls')(guard??=armGuard(T,root,arms))(side,pose,update?.limitElbow,cx,cy);
      if(id==='brush'&&!i)(rinseArm??=rinseElbow(T,root,arms,model))(t,weight);
      // Off the lid he has just put on its jar, the hand leaves along the forearm.
      const offLid=id==='brew'&&side==='L'?pose.stow==null?pulse(t,11.8,12.75,.25):t>2.8&&t<12.9?pulse(pose.stow,1.9,4,.25):0:0;
      if(id==='brew'||id==='juice')alignBrewWrist(side,t+(pose.stow??0),weight,(60-45*offLid)*Math.PI/180);
      // At the very end the solved arm gives way to the idle one, so nothing is left to drop.
      if(idle){
        // Keep the last contact orientation while he lowers the arm. Otherwise
        // a second IK solution can flip the elbow midway through the blend.
        const k=weight/release;
        for(let n=0;n<4;n++){
          const q=joints[n].quaternion;
          if(lidRelease&&!lidHeld)lidPose[n].copy(q);
          q.copy(idle[n].slerp(lidRelease?lidPose[n]:q,lidRelease?k:k*k*(3-2*k)));
        }
        if(lidRelease)lidHeld=true;
      }
      if(id==='sleep'||id==='wake')sleeper?.relax(pose,side);
      if(!i&&plates)(prop.orient??=plateGrip(T,root,arms))(plates);
      if(prop.hold)arms.grip(side,weight*(prop.book ? .025+(i?.64*(page?.touch??0):0) : i?.025+.64*(1-smooth((prop.hold.touch-.65)/.35)): .64));
      else if(keys)keys.tap(arms,side,i,weight);
      else if(id==='tv'&&!remote)arms.grip(side,0,2.5,0,0,weight,0,LAP_CURL);
      else if(remote)arms.grip(side,weight*(i?.85:.14)*(contact?.grip??1)*(1-(i&&pose.remoteReturn==null?0:remote.restK||0)),2.5,0,0,weight*(i&&pose.remoteReturn==null?0:remote.restK||0),0,LAP_CURL);
      else if(serving&&!tool)arms.grip(side,weight*.55*(i?(contact?.grip??1):serving.brace));
      else if(i&&milk?.handle){
        arms.grip(side,weight*milk.handle.curl);
        milk.handle.grasp(arms,weight*milk.handle.close);
        handGrip=milk.handle;
      }
      else if(milk){
        arms.grip(side,weight*(i?(milk.curl??.592):.12+.51*(id==='fridge'?milk.capGrip:milk.cap)));
        if(i&&milk.grasp){
          const close=weight*milk.close;
          milk.grasp(arms,close,close,Math.sin(Math.PI*milk.pick));
          handGrip=milk;
        }
      }
      else if(holding)support.grasp(arms,support.grip);
      else if(prop.bite)arms.grip(side,weight*(i?.76:.18)*(contact?.grip??1));
      else if(cleaning)arms.grip(side,weight*(i?.82:.54)*(contact?.grip??1));
      else if(sleeper&&id==='wake')arms.grip(side,weight*.1);
      // The coffee's free hand lies loosely curled; it opens only as it goes under the cup.
      else if(tool?.close!=null)arms.grip(side,weight*(.94*tool.close+.18*(1-tool.weight)),tool.curl??2.5);
      else if(palms)arms.grip(side,weight*(i ? (can ? .62 : .82)*(contact?.grip??1) : id==='coffee'?.26-.13*(drink?.brace??1):.13));
      else arms.grip(side,finish?weight*(i?finish.grip:finish.left*.64):carrying?carrying.grip*.64:weight*(contact?.grip??1)*(extendedLife&&id==='cook'?.94:['desk','stretch','sleep'].includes(id)?.1:.64));
      if(prop.hold)prop.hold.finish(arms,side,weight,page,prop.book?.contact);
      if(id==='wash'&&!pose.washBowl&&!i){
        const {palm,fingers}=arms.sides.L, joint=fingers[2]?.[2];
        if(palm&&joint){
          washAxis.set(1,0,0).applyQuaternion(palm.getWorldQuaternion(washPalm));
          arms.turn(joint,washTurn.setFromAxisAngle(washAxis,.025*weight));
        }
      }
      if(!i&&prop.bite&&bowlHold)cradleThumb(arms,pose,contact,target,lean,support?.transfer);
      if(tool){
        tool.grasp(arms,weight*(tool.close??tool.weight));
        if(i)handGrip=tool;
        else panGrip=tool;
      }
      if(drink?.grasp&&i){
        drink.grasp(arms,weight*(contact?.grip??1),reach);
        handGrip=drink;
      }
      if(remote&&i)remote.thumb(arms);
      const palm=arms.sides[side].palm;
      if(palm)root.worldToLocal(palm.getWorldPosition(p.position));
      if(holding&&support.shift)p.position.add(support.shift);
      if(prop.hold){prop[i?'rightAtStart':'leftAtStart']=contact?.hold===0;prop.readerWeight=weight;}
      if(contact&&contact.hold<1){
        const [x,z,y]=contact.start;
        target.set(x,y-root.position.y,-z);
        if(counter||extra==='dinner')target.set(x,y,-z).applyQuaternion(base.quaternion).add(base.position);
        p.position.lerp(target,1-((!i&&support?support.hold:carrying?.hold)??contact.hold));
      }
      if(i&&prop.bite)prop.bite.place(contact?.lift??1,weight,dinner.bowl,arms.sides.R.palm);
      if(carrying||counter)p.scale.setScalar(1);
      else if(extra==='dinner'){
        for(const part of p.children)if(part.material)part.material.opacity=weight;
      }else p.scale.setScalar(weight);
    }
    if(id==='sleep'||id==='wake'){
      rest.apply(pose);
      sleeper?.support(pose);
      if(id==='wake'){
        greet?.(pose);
        const wakeLimits={L:{fixedGrip:true,swivel:1.8},R:{flexion:74.5,extension:69.5,side:29.5}};
        for(const side of ['L','R']){
          const arm=arms.sides[side];
          if(arm?.palm&&arm.fore&&arm.arm)arms.limitWrist?.(arm,wakeLimits[side]);
        }
      }
      blanket.update(pose);
      for(const side of ['L','R']){
        const palm=arms.sides[side].palm;
        if(palm)root.worldToLocal(palm.getWorldPosition((side==='L'?left:right).position));
      }
    }
    if(support&&!pickup&&dinner.bowl.parent===left)dinner.bowl.position.lerp(support.offset,support.hold);
    if(support && dinner && (!pose.washBowl || pose.t <= 13.6))
      thumbFit=()=>fitBowlThumb(T,root,arms,dinner.bowl,support.grip,pickup);
    if(keys)keys.anchor(pose,x,z,yaw);
    if(remote)remote.settle(pose,x,z,yaw);
    if(prop.reader)prop.reader(pose,arms);
    finishRelease();
    if(update)update(t,weight,motion,pose,plates,finish);
    update?.refine?.();
    if(id==='water')right.rotation.x=-.52-.32*Math.sin(t*2);
    if(id==='coffee'){
      right.rotation.y=counter?(pose.fromBrew?Math.atan2(-Math.sin(pose.yaw-(pose.anchor.angle||0)),-Math.cos(pose.yaw-(pose.anchor.angle||0))):base.rotation.y)*(1-grip.lift):0;
      right.rotation.x=drink?.angle??.55*(.5-.5*Math.cos(t*1.35))**3;
      prop.mug?.(t,right.rotation.x,weight);
      if(counter&&!pose.fromBrew&&pose.coffeeExit?.remaining===0){
        group.updateWorldMatrix(true,false);
        counterWorld.copy(group.matrixWorld);
        parked=group;departure=pose;
      }
    }
  }
  // Reader props have their own frame, shared by both grips.
  animate.followReader=(carry)=>{
    if(!activeReader?.hold)return;
    if(!activeReader.leftAtStart)root.worldToLocal(arms.sides.L.palm.getWorldPosition(activeReader.left.position));
    if(!activeReader.rightAtStart)root.worldToLocal(arms.sides.R.palm.getWorldPosition(activeReader.right.position));
    // Told to stop, he takes it along in his left hand and it shrinks there.
    const size=Math.min(activeReader.readerWeight,activeReader.hold.grow);
    const along=size<1||carry&&activeReader.book?1:activeReader.hold.carry;
    if(along&&activeReader.readerFrame.visible)
      activeReader.hold.follow(root.worldToLocal(arms.sides.L.palm.getWorldPosition(restAt)),size,along);
  };
  animate.fitThumb=()=>thumbFit?.();
  // The tea things stand beside him in the scene, so they go when he is hidden.
  animate.idle=()=>{tea?.idle?.();setBrewMugTaken(false);};
  animate.restore=()=>{tea?.idle?.();facewash?.idle?.();slippers.visible=blanket.mesh.visible=false;handGrip?.restore();panGrip?.restore();handGrip=panGrip=null;daily?.restore();rest.restore();sleeper?.restore();};
  return animate;
}
