import { readFileSync, writeFileSync } from 'node:fs';
import { load } from './motion_fixture.mjs';
import { station } from '../docs/owner_life.js';
import { createNav } from '../docs/fpv_nav.js';
import { SERVE_FROM } from '../docs/life_brew_schedule.js';
import { seatPose } from '../docs/fpv_seats.js';

const model = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const { THREE: T, avatar, bone } = await load();
const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z);
const names = ['upperlegl','upperlegr','lowerlegl','lowerlegr','footl','footr','palml','palmr','torso','neck','head','abdomen'];
const joints = Object.fromEntries(names.map(n => [n,bone(n)]));
for (const n of names) if (!joints[n]) throw Error('Missing '+n);
const at = n => joints[n].getWorldPosition(V());
const quat = n => joints[n].getWorldQuaternion(new T.Quaternion());
const dt=1/60;
const configs = [['sofa TV','tv'],['reading chair / reading','read'],['dining chair','eat'],['desk chair','desk'],['bed edge / wake','wake'],['kneel pet','pet'],['feed / low stance','feed']];
const data = {revision:process.env.HOME3D_PROBE_REVISION || 'working tree based on b6d20ee580d16671a3e9e32cba5c06c7dedb0f0e',hz:60,cases:[]};
const deg = r=>r*180/Math.PI;
const round = n=>Number(n.toFixed(4));
const arr = v=>v.toArray().map(round);
for(const [label,id] of configs){
  const feed=id==='feed', kneel=id==='pet';
  const st=kneel?null:station(id,model.furniture,nav,nav.spawn(),feed?{fromKitchen:true}:{});
  const selected={tv:'客廳-2',read:'客廳-1',eat:'客廳掃描-5',desk:'客廳掃描-9',wake:'客廳-2'}[id];
  const item=model.furniture.find(i=>i.id===selected);
  const seat=kneel||feed?null:seatPose(item,0,0,nav.spawn());
  if(!kneel&&!feed&&!seat) throw Error('No actual seat for '+id);
  if(feed&&!st?.end)throw Error('No feed station');
  const yaw=seat?.yaw??(feed?st.yaw:0);
  const f=V(Math.sin(yaw),0,-Math.cos(yaw)), side=V(Math.cos(yaw),0,Math.sin(yaw));
  const origin=V(seat?.x??(feed?st.end.x:0),0,seat?.y??(feed?st.end.y:0));
  const frontExtent=item ? Math.abs(f.x*Math.cos(item.angle||0)+f.z*Math.sin(item.angle||0))*item.w/2+
    Math.abs(-f.x*Math.sin(item.angle||0)+f.z*Math.cos(item.angle||0))*item.d/2 : null;
  const frontPlane=item ? V(item.x,0,item.y).dot(f)+frontExtent : null;
  // seatPose places the hip 20 cm behind root in the facing direction.
  const hipSeat=origin.clone().addScaledVector(f,-20);
  // Explicit target for kneeling gestures, in scene/world cm.
  const target=V(f.x*55+side.x*12,35,f.z*55+side.z*12);
  const frames=[];
  let headReference=null;
  avatar.hide();
  const base={x:origin.x,z:origin.z,yaw,visible:true,dt};
  const stand=origin.clone().addScaledVector(f,45);
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
  function update(t,down,phase){
    const seated=!kneel&&!feed && (phase==='down'||phase==='hold');
    const k=phase==='hold'?1:phase==='pre'?0:down?smooth(t/.9):1-smooth(t/.8);
    const pos=seated||feed?origin:stand;
    const play=kneel?{phase:id,age:phase==='down'?t:phase==='hold'?2+t:phase==='up'?3.5+t:0,bend:k,weight:k,hand:k,target,normal:id==='pet'?V(0,1,0):null,face:yaw,knelt:true,look:{x:target.x,y:target.z},reaches:[]}:undefined;
    // Life activities are the actual station objects; weight ramps after sitting.
    // Activity poses can override the neutral chair pose. Only use the
    // station choreography for the matching actual station.
    const activityWeight=phase==='hold'?1:phase==='down'?smooth((t-.72)/.8):phase==='up'?1-smooth(t/.8):0;
    const feedTime=phase==='down'?SERVE_FROM+t:phase==='up'?11.1+t:phase==='hold'?10.6:SERVE_FROM;
    const life=feed?{...st,id:'feed',fromKitchen:true,t:feedTime,weight:1,choreography:true}:st&&id!=='wake'&&activityWeight>0 ?
      {...st,seat,yaw,end:{x:origin.x,y:origin.z},id,t:2+t,weight:activityWeight,choreography:true,
        extra:st.itemId===selected?st.extra:undefined}:undefined;
    avatar.update({...base,x:pos.x,z:pos.z,seated,seatOffset:seat?.seatOffset??0,seatArms:seat?.arms,play,life});
    avatar.root.updateMatrixWorld(true);
    const p=Object.fromEntries(names.map(n=>[n,at(n)]));
    const hip=p.upperlegl.clone().add(p.upperlegr).multiplyScalar(.5);
    const trunk=p.neck.clone().sub(hip);
    if(!headReference)headReference=quat('head');
    const headUp=V(0,1,0).applyQuaternion(quat('head').multiply(headReference.clone().invert()));
    const lean=deg(Math.atan2(trunk.dot(f),trunk.y));
    const headTilt=deg(Math.atan2(headUp.dot(f),headUp.y));
    const angle=(a,b)=>deg(Math.acos(Math.max(-1,Math.min(1,a.clone().normalize().dot(b.clone().normalize())))));
    const jointAngles=['l','r'].map(s=>{
      const thigh=p['lowerleg'+s].clone().sub(p['upperleg'+s]);
      const shin=p['foot'+s].clone().sub(p['lowerleg'+s]);
      return {knee:round(180-angle(thigh,shin)),hip:round(angle(thigh.clone().negate(),trunk))};
    });
    const feet=['footl','footr'].map(n=>p[n]);
    const hands=['palml','palmr'].map((n,i)=>{
      const h=p[n], h0=p[i?'upperlegr':'upperlegl'], k0=p[i?'lowerlegr':'lowerlegl'];
      const line=new T.Line3(h0,k0), near=line.closestPointToPoint(h,true,V());
      const gap=h.distanceTo(near);
      const local=h.clone().sub(origin);
      const lateral=local.dot(side), forward=local.dot(f);
      const armGap=item?.category==='armchair' ?
        Math.hypot(Math.abs(lateral)-item.w*.42,h.y-(item.h+Number(item.elev||0)),forward) : null;
      return {at:arr(h),thighGap:round(gap),armrestApproxGap:armGap===null?null:round(armGap),
        classification:armGap!==null&&armGap<12?'near armrest':gap<17?'near thigh/knee':'free or reaching'};
    });
    return {t:round(t),phase,jointAngles,hip:arr(hip),lean:round(lean),headTilt:round(headTilt),
      feet:feet.map(arr),knees:[arr(p.lowerlegl),arr(p.lowerlegr)],hands,
      kneeApart:round(Math.abs(p.lowerlegl.clone().sub(p.lowerlegr).dot(side))),
      hipSeatDistance:seat?round(hip.clone().sub(hipSeat).dot(f)):null,
      distanceBehindSeatFront:seat?round(frontPlane-hip.dot(f)):null,
      feetBehindSeatFront:seat?feet.map(p=>round(frontPlane-p.dot(f))):null};
  }
  for(let i=0;i<90;i++)update(0,false,'pre');
  frames.push(update(0,true,'pre'));
  // For seats the host switches the target immediately; for kneeling the
  // actual gesture uses a smooth bend over .9 s down / .8 s up.
  for(let i=0;i<=120;i++) frames.push(update(i*dt,true,'down'));
  for(let i=0;i<90;i++)frames.push(update(i*dt,true,'hold'));
  for(let i=0;i<=90;i++)frames.push(update(i*dt,false,'up'));
  function summarize(phase){
    const a=frames.filter(v=>v.phase===phase);
    const first=frames.indexOf(a[0]);
    const previous=frames[first-1];
    if(previous)a.unshift({...previous,t:0});
    let peak=0,jumps=0,peakAt=0,slide=0,swing=0,plantN=0;
    for(let i=1;i<a.length;i++){
      const d=Math.hypot(...a[i].hip.map((v,j)=>v-a[i-1].hip[j]));
      if(d/dt>peak){peak=d/dt;peakAt=a[i].t}
      if(d>1)jumps++;
      for(let s=0;s<2;s++){
        const prev=a[i-1].feet[s],cur=a[i].feet[s];
        const dx=Math.hypot(cur[0]-prev[0],cur[2]-prev[2]);
        // Approximate ankle contact, calibrated to rig ANKLE_Y=4.72 cm.
        if(prev[1]<=5.72&&cur[1]<=5.72){slide+=dx;plantN++} else swing+=dx;
      }
    }
    const maxLean=a.reduce((x,y)=>y.lean>x.lean?y:x);
    // Seat contact is a socket-height proxy, not mesh contact.
    const contact=seat?a.find(v=>v.hip[1]<=seat.height+8.4+1):null;
    const end=a.at(-1);
    const moving=a.slice(1).map((v,i)=>Math.hypot(...v.hip.map((x,j)=>x-a[i].hip[j]))/dt);
    const lastMotion=moving.findLastIndex(v=>v>1);
    const touch=seat?(phase==='down'?contact:a.find(v=>v.hip[1]>seat.height+9.4)):null;
    return {durationSampled:round((a.length-1)*dt),motionEndAbove1CmS: lastMotion<0?0:round(a[lastMotion+1].t),
      peakHipCmS:round(peak),peakAt:round(peakAt),
      jumpsOver1cm:jumps,leanStart:a[0].lean,leanEnd:end.lean,maxLean:maxLean.lean,maxLeanAt:maxLean.t,
      seatContactProxyAt:touch?.t??null,leanAtContactOrRelease:touch?.lean??null,
      contactMinusMaxLeanSeconds:touch?round(touch.t-maxLean.t):null,
      plantedSlideCm:round(slide),swingHorizontalCm:round(swing),plantedSamples:plantN,
      kneeApartEnd:end.kneeApart,headTiltEnd:end.headTilt,handsEnd:end.hands.map(h=>h.classification),
      ankleEnd:end.feet,hipSeatDistanceEnd:end.hipSeatDistance,
      distanceBehindSeatFront:end.distanceBehindSeatFront,feetBehindSeatFront:end.feetBehindSeatFront};
  }
  data.cases.push({label,id,seat:seat??null,item:item?{id:item.id,name:item.name,category:item.category,w:item.w,d:item.d,h:item.h,angle:item.angle}:null,
    wiring:{yaw,origin:arr(origin),standing:arr(stand),target:kneel?arr(target):null,scene:st?{id:st.id,itemId:st.itemId,end:st.end,extra:st.extra}:null},
    summary:{down:summarize('down'),up:summarize('up')},frames});
}
const out=process.argv[2];
if(!out)throw Error('Pass output JSON path');
writeFileSync(out,JSON.stringify(data));
console.log(data.cases.map(c=>[c.label,c.item?.id,c.summary.down.peakHipCmS,c.summary.up.peakHipCmS]));
