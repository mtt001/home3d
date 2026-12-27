import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {sofaSeats,beginVisit,beginBedVisit,visitPose} from './dog_sofa.js';
import {bedPlace} from './life_night.js';

// The jump on and off the furniture (owner 12/24: 「跳到沙發上的動作姿態要再改善，更自然些」), with the real rigs.
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE,skip=!modulePath&&'no Three.js';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))),DT=1/60;
const item=id=>model.furniture.find(f=>f.id===id),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

async function film(dog,kind,dir){
  const T=await import(pathToFileURL(modulePath).href),{makeDogRig}=await import('./dog_rig.js');
  const {root,update}=makeDogRig(T,dog),body=root.getObjectByName('body'),head=root.getObjectByName('head');
  let v,from,seat,height,lip;
  if(kind==='bed'){
    const place=bedPlace(item('客廳-2'),0);
    ({takeoff:from,seat,height}=place);v=beginBedVisit(place,from,{key:'bed:0'});lip=place.lip;
  }else{
    const slot=sofaSeats(item(kind==='chair'?'客廳-1':'客廳-2'),model.version)[0];
    ({approach:from,seat,height}=slot);v=beginVisit(slot,from,()=>.7,false,null);lip=42;
  }
  v.careful=dog.id==='狗-2';
  const D=Math.hypot(seat.x-from.x,seat.y-from.y),dx=(seat.x-from.x)/D,dy=(seat.y-from.y)/D;
  const edge=D*lip/v.run;
  // The live room is centred in the renderer, while the brain uses floor-plan coordinates.
  const rigOrigin={x:731,y:147};
  let p={x:from.x,y:from.y,heading:v.landing,state:'stand',elevation:0,speed:0};
  const feed=()=>{root.position.y=p.elevation||0;root.userData.airborne=!!p.airborne;update(DT,{...p,x:p.x-rigOrigin.x,y:p.y-rigOrigin.y,rigOrigin});root.updateMatrixWorld(true);};
  for(let i=0;i<60;i++)feed();
  if(dir==='down'){for(let i=0;i<900&& !['sleep','perch','watch'].includes(v.phase);i++){p=visitPose(v,DT,false,false);feed();}
    for(let i=0;i<120;i++){p=visitPose(v,DT,false,false);feed();}v.leaving=true;}
  const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
  assert.ok(hips.every(Boolean));
  // The hip joints must stay attached to the torso throughout each leap.
  const hipAnchors=hips.map(hip=>hip.position.clone());
  const point=new T.Vector3(),last=[],stepLast=[],previous=[],r={under:0,slide:0,stepSlide:0,delta:0,bodyDelta:0,turn:0,rate:0,settle:0,pitch:[0,0],lead:[],rise:0};
  let before=null,yaw=null,bodyBefore=null,torsoBefore=null,finished=null;
  for(let k=0;k<400;k++){
    const next=visitPose(v,DT,false,false);
    if(next)p=next;else p={...p,sofa:undefined,state:'stand',airborne:false,elevation:0,jump:null,feet:null,steps:null,speed:0};
    if(finished===null&&(!next||['perch','sleep','watch'].includes(p.sofa)))finished=(k+1)*DT;
    feed();r.settle=finished??(k+1)*DT;r.rise=Math.max(r.rise,p.elevation);
    // The body group is anchored at the floor. Measure the spine centre,
    // the pivot about which the torso pitches.
    const bodyPoint=body.localToWorld(new T.Vector3(0,dog.h*.52,0));
    if(bodyBefore&&bodyPoint.distanceTo(bodyBefore)>r.bodyDelta){r.bodyDelta=bodyPoint.distanceTo(bodyBefore);r.bodyFrame=[k,p.sofa,p.x,p.y,p.elevation,bodyPoint.toArray(),bodyBefore.toArray()];}
    bodyBefore=bodyPoint;
    const torso=[-.3,.3].map(x=>body.localToWorld(new T.Vector3(x*dog.h,dog.h*.52,0)));
    if(torsoBefore)for(let i=0;i<torso.length;i++){
      const delta=torso[i].distanceTo(torsoBefore[i]);
      if(delta>r.torsoDelta||r.torsoDelta===undefined){r.torsoDelta=delta;r.torsoFrame=[k,i,p.sofa];}
    }
    torsoBefore=torso;
    const j=p.jump;
    if(j||p.feet)hips.forEach((hip,i)=>{
      assert.ok(hip.position.distanceTo(hipAnchors[i])<=8.5+1e-6,
        'hip detached from torso at frame '+k+' leg '+i);
    });
    if(j&&j.fore.free>.5&&j.hind.free>.5){if(yaw!==null)r.turn+=Math.abs(wrap(p.heading-yaw));yaw=p.heading;}else yaw=null;
    if(j){r.pitch=[Math.min(r.pitch[0],body.rotation.z),Math.max(r.pitch[1],body.rotation.z)];
      // which pair comes off, and which comes down, first
      for(const [n,leg] of [['fore',j.fore],['hind',j.hind]]){
        if(leg.free>.5&&!r.lead.includes(n+' off'))r.lead.push(n+' off');
        if(leg.free<.01&&r.lead.includes(n+' off')&&!r.lead.includes(n+' down'))r.lead.push(n+' down');}}
    const joints=[body.rotation.z,...hips.map(h=>h.rotation.z),head.rotation.z];
    if(before)joints.forEach((a,i)=>{const rate=Math.abs(a-before[i])/DT;if(rate>r.rate){r.rate=rate;r.rateFrame=[k,i,p.sofa,a,before[i]];}});
    before=joints;
    hips.forEach((hip,i)=>{
      // Every vertex of the leg: never under the floor, nor inside the seat past its edge.
      hip.traverse(m=>{if(!m.isMesh)return;const at=m.geometry.attributes.position;
        for(let n=0;n<at.count;n++){point.fromBufferAttribute(at,n).applyMatrix4(m.matrixWorld);
          const along=(point.x+rigOrigin.x-from.x)*dx+(point.z+rigOrigin.y-from.y)*dy;
          const under=along>edge+4&&point.y<height?height-point.y:along<edge-4?-point.y:0;
          if(under>r.under){r.under=under;r.underFrame=[k,i,p.sofa,along,edge,point.y,height];}}});
      const planted=j&&j.w>.99&&(i<2?j.fore:j.hind).free<.01;
      const pad=new T.Vector3((dog.id==='狗-1'?24:23)*(i<2?.045:-.023),-dog.h*.401,0).applyMatrix4(hip.matrixWorld);
      let stepPlanted=false;
      if(p.steps){
        const {from,to,progress}=p.steps;
        const count=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/14),
          Math.ceil(Math.abs(to.heading-from.heading)/(Math.PI/6)));
        const phase=Math.min(1,Math.max(0,progress))*count,whole=Math.min(count-1,Math.floor(phase));
        const start=i===0||i===3?0:.5,t=Math.min(1,Math.max(0,(phase-whole-start)*2));
        stepPlanted=t===0||t===1;
      }
      if(stepPlanted&&stepLast[i])r.stepSlide=Math.max(r.stepSlide,Math.hypot(pad.x-stepLast[i].x,pad.z-stepLast[i].z));
      stepLast[i]=stepPlanted?pad:null;
      if(previous[i]&&pad.distanceTo(previous[i])>r.delta){
        r.delta=pad.distanceTo(previous[i]);r.padFrame=[k,i,p.sofa,!!p.feet,!!p.steps,j?.w,(i<2?j?.fore:j?.hind)?.free];
      }
      previous[i]=pad;
      if(planted&&last[i])r.slide=Math.max(r.slide,Math.hypot(pad.x-last[i].x,pad.z-last[i].z));
      last[i]=planted?pad:null;
    });
    if(finished!==null&&(k+1)*DT>=finished+1.5)return {...r,height};
  }
  assert.fail(kind+' '+dir+' never settled');
}

for(const id of ['狗-1','狗-2'])for(const kind of ['sofa','bed','chair'])for(const dir of ['up','down']){
  test(`${id} ${dir} ${kind}: paws on the surfaces, no spinning, no snapping`,{skip},async()=>{
    const r=await film(item(id),kind==='sofa'?'sofa':kind,dir),say=JSON.stringify(r);
    assert.ok(r.under<=1,'paws through floor or seat '+say);
    assert.ok(r.delta<=3,'paw moves over 3 cm at 60 fps '+say);
    assert.ok(r.bodyDelta<=3,'body moves over 3 cm at 60 fps '+say);
    assert.ok(r.torsoDelta<=3,'torso ends move over 3 cm at 60 fps '+say);
    assert.ok(r.slide<=2,'planted paw slides '+say);
    assert.ok(r.stepSlide<=2,'planted turning paw slides '+say);
    if(kind!=='chair')assert.ok(r.turn<=Math.PI/4,'turns in the air '+say);
    assert.ok(r.rate<=14,'a joint snaps '+say);
    // The body really tips: nose up to leave the floor, nose down to come onto it.
    if(dir==='up')assert.ok(r.pitch[1]>.35&&r.pitch[0]<-.12,say);
    else assert.ok(r.pitch[0]<-.3,say);
    assert.ok(r.rise<r.height+16,'floats high over the seat '+say);
    // Forepaws leave first and come down first.
    assert.equal(r.lead[0],'fore off',say);
    assert.ok(r.lead.indexOf('fore down')<r.lead.indexOf('hind down'),say);
    assert.ok(r.settle<=(dir==='up'?5:1.4),say);
  });
}

test('莎拉 weighs a jump longer than 瑪吉, and a second dog waits standing, not crouched',()=>{
  const slot=sofaSeats(item('客廳-2'),model.version)[0];
  const takeoff=careful=>{const v=beginVisit(slot,slot.approach,()=>.7,false,null);v.careful=careful;
    let t=0;while(visitPose(v,DT,false,false).sofa==='crouch')t+=DT;return t;};
  assert.ok(takeoff(true)>takeoff(false)+.3);
  const v=beginVisit(slot,slot.approach,()=>.7,false,null);
  let p;for(let i=0;i<90;i++)p=visitPose(v,DT,false,false,true);
  assert.equal(p.sofa,'crouch');assert.equal(p.load,0);assert.equal(p.jump.w,0);
});

// Owner 12/27: 「狗也是, 要自然逼真」. A small dog is not a second off the ground, and its hind paws push
// from where they stand instead of being dragged along the floor after the body.
for(const id of ['狗-1','狗-2'])test(`${id} jumps up quickly, pushing off from planted hind paws`,{skip},async()=>{
  const T=await import(pathToFileURL(modulePath).href),{makeDogRig}=await import('./dog_rig.js');
  const dog=item(id),{root,update}=makeDogRig(T,dog);
  const slot=sofaSeats(item('客廳-2'),model.version)[0],v=beginVisit(slot,slot.approach,()=>.7,false,null);
  v.careful=id==='狗-2';
  const rigOrigin={x:slot.approach.x,y:slot.approach.y};
  let p={...rigOrigin,heading:v.landing,state:'stand',elevation:0,speed:0};
  const feed=()=>{root.position.set(p.x-rigOrigin.x,p.elevation||0,p.y-rigOrigin.y);root.rotation.y=-p.heading;
    root.userData.airborne=!!p.airborne;update(DT,{...p,x:p.x-rigOrigin.x,y:p.y-rigOrigin.y,rigOrigin});root.updateMatrixWorld(true);};
  for(let i=0;i<60;i++)feed();
  const pad=name=>new T.Vector3((id==='狗-1'?24:23)*-.023,-dog.h*.401,0).applyMatrix4(root.getObjectByName(name).matrixWorld);
  const names=['rear-near-hip','rear-far-hip'],start=names.map(pad);
  let drag=0,off=null,down=null,away=false;
  for(let k=0;k<400&&down===null;k++){
    p=visitPose(v,DT,false,false);feed();
    names.forEach((name,i)=>{const at=pad(name);if(at.y>start[i].y+1.5)away=true;
      if(!away)drag=Math.max(drag,Math.hypot(at.x-start[i].x,at.z-start[i].z));});
    if(off===null&&p.jump?.fore.free>.5)off=k;
    else if(off!==null&&p.jump?.fore.free<.01)down=k;
  }
  // Landed: all four paws come down to the seat and none is left hanging over it.
  while(p.sofa==='jump'){p=visitPose(v,DT,false,false);if(p.sofa==='jump')feed();}
  const all=['front-near-hip','front-far-hip',...names].map(name=>{
    const x=(id==='狗-1'?24:23)*(name[0]==='f'?.045:-.023);
    return new T.Vector3(x,-dog.h*.401,0).applyMatrix4(root.getObjectByName(name).matrixWorld).y-slot.height;});
  assert.ok(Math.max(...all)<=1.2,'paws left hanging over the seat '+all.map(y=>y.toFixed(1)).join(' '));
  assert.ok(drag<=6,'hind paws dragged '+drag.toFixed(1)+' cm before leaving the floor');
  assert.ok((down-off)*DT<=.85,'forepaws off the ground for '+((down-off)*DT).toFixed(2)+' s');
});

// Called back just after take-off (to the bed), the body falls behind the leap: no leg may turn over.
for(const id of ['狗-1','狗-2'])test(`${id} called back in mid-leap keeps the legs under the body`,{skip},async()=>{
  const T=await import(pathToFileURL(modulePath).href),{makeDogRig}=await import('./dog_rig.js');
  const bed=model.furniture.find(f=>f.category==='daybed'),place=bedPlace(bed,0),at=place.takeoff;
  for(const call of [.05,.2]){
    const {root,update}=makeDogRig(T,item(id)),v=beginBedVisit(place,{x:at.x,y:at.y},{});
    v.careful=id==='狗-2';
    const hips=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip'].map(n=>root.getObjectByName(n));
    let last=null,turn=0,air=0,p={x:at.x,y:at.y,heading:v.landing,state:'stand',elevation:0,speed:0};
    const feed=()=>{root.position.set(p.x-at.x,p.elevation||0,p.y-at.y);root.rotation.y=-p.heading;root.userData.airborne=!!p.airborne;
      update(DT,{...p,x:p.x-at.x,y:p.y-at.y,rigOrigin:{x:at.x,y:at.y},cameraDistance:300});};
    for(let k=0;k<60;k++)feed();
    for(let k=0;k<400;k++){
      p=visitPose(v,DT,false,false);if(!p)break;
      if(p.sofa==='jump'&&(air+=DT)>=call+DT)v.userExit=true;
      feed();
      const now=hips.map(h=>h.quaternion.clone());
      if(last&&p.sofa==='jump')now.forEach((q,i)=>{turn=Math.max(turn,q.angleTo(last[i]));});
      last=now;
    }
    assert.ok(air>0,'she leaps');
    assert.ok(turn<.5,`a leg turned ${turn.toFixed(2)} rad in one frame, called at ${call} s`);
  }
});
