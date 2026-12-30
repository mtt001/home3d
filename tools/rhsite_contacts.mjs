// Real dog gestures driven by the same controllers as the page. Advance
// the navigator to its destination; do not count teleporting the camera.
import assert from 'node:assert/strict';
import {createCarry,IDS} from '../docs/dog_carry.js';
import {createBath,createBathProps,SPOT} from '../docs/dog_bath.js';
import {makeDogBrain} from '../docs/dog_brain.js';
import {makeDogRig} from '../docs/dog_rig.js';
import {seatPose} from '../docs/fpv_seats.js';
import {createJourney} from '../docs/world/journey.js';
import {journeyLiftState} from '../docs/world/journey_lift.js';

function pair(T,model){
  const room=structuredClone(model),brain=makeDogBrain(room,room.furniture);
  const groups=new Map(IDS.map(id=>[id,makeDogRig(T,{id}).root]));
  return {brain,groups};
}

export function* contactCases(T,model){
  for(const id of IDS){
    const {brain,groups}=pair(T,model),d=brain.poses.find(o=>o.id===id);
    const owner={x:d.x+45,y:d.y+35,yaw:0};
    let seat=null,play=null,settle=0,approach,controller,lap=false;
    const fpv={active:true,playOwner:owner,walkPath:null,
      get seated(){return !!seat},get ownerSettling(){return settle>0},
      setPlayActor(x){play=x?.gesture},placeOwner(p){Object.assign(owner,p);return true},
      walkOwner(p){Object.assign(owner,p);return()=>{}},
      sitAt(s){approach={to:seatPose(s),from:{...owner},t:0};return true},
      releaseOwner(){if(seat){owner.x=seat.x+6.5*Math.sin(seat.yaw);owner.y=seat.y-6.5*Math.cos(seat.yaw);seat=null;settle=1}}};
    const setup=a=>{
      fpv.avatarRoot=a.root;
      controller=createCarry({T,fpv,brain:()=>brain,groups,cx:0,cy:0,free:()=>true,
        sofa:()=>model.furniture.find(f=>f.category==='daybed')});
      assert.equal(controller.start(id),null);
      return ()=>assert.ok(lap,'never reached lap');
    };
    yield ['carry/'+id,15,t=>{
      if(t===5)assert.equal(controller.sit(),null);
      if(t===10)assert.equal(controller.down(),null);
      if(approach){
        const u=Math.min(1,++approach.t/50),k=u*u*(3-2*u),{from,to}=approach;
        owner.x=from.x+(to.x-from.x)*k;owner.y=from.y+(to.y-from.y)*k;
        owner.yaw=from.yaw+Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw))*k;
        if(u===1){seat=to;approach=null}
      }
      settle=Math.max(0,settle-1/30);brain.update(1/30);controller.tick(1/30);
      lap||=controller.phase==='lap';
      return {x:owner.x,z:owner.y,yaw:owner.yaw,play,seated:!!seat,seatOffset:seat?.seatOffset};
    },{},setup,()=>controller.render()];
  }
  for(const kind of ['bath','dry']){
    const {brain,groups}=pair(T,model);
    brain.setLivingRoom({hour:10});
    const owner={...SPOT,yaw:-Math.PI/2};
    let play=null;
    const fpv={playOwner:owner,walkPath:null,setPlayActor(x){play=x?.gesture},
      walkOwner(p){Object.assign(owner,p);return ()=>{}}};
    const props=createBathProps(T,new T.Scene(),0,0);
    const bath=createBath({T,fpv,brain:()=>brain,groups,hour:()=>10},props);
    const steps=new Set();
    const step=()=>{
      play=null;brain.update(1/30);
      for(const dog of brain.poses){
        const o=groups.get(dog.id);
        if(o){o.position.set(dog.x,0,dog.y);o.rotation.y=-dog.heading;o.updateMatrixWorld(true)}
      }
      steps.add(bath.stepId);bath.tick(1/30);
      return {x:owner.x,z:owner.y,yaw:owner.yaw,play};
    };
    assert.equal(bath.start(kind),'');
    for(let n=0;n<1300&&['ready','lead'].includes(bath.stepId);n++)step();
    yield ['care/'+kind,kind==='bath'?31:19,step,{x:owner.x,z:owner.y,yaw:owner.yaw},
      ()=>()=>assert.ok(steps.has(kind==='bath'?'towel':'fluff'),'care ended early')];
  }
  const journey=createJourney({access:'lift',route:{p:[[0,0],[1,0],[0,0]],total:2},
    toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
  for(const segment of journey.segments.filter(s=>s.type==='lift')){
    yield ['elevator/'+segment.start,segment.duration,(t,a)=>{
      const frame=journey.seek(segment.start+t);
      a.root.parent.position.y=journeyLiftState(journey.segments,frame).height;
      return {};
    },{},a=>()=>{a.root.parent.position.y=0}];
  }
}
