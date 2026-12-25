import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {sofaSeats,beginVisit,visitPose} from './dog_sofa.js';
import {createDogPlay} from './dog_play.js';

function setup(tv=false){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const b=makeDogBrain(m,m.furniture),room={hour:14,tv};
  b.setLivingRoom(room);
  return {b,room,seats:sofaSeats(m.furniture.find(f=>f.category==='daybed'))};
}
// Both dogs on the sofa usually takes about 410 s of dog life (20 of 24 starting positions before the gate
// change, too); 240 held only for one lucky order of errands.
function until(b,check,seconds=480){
  for(let i=0;i<seconds*20;i++)if(check(b.update(.05)))return;
  assert.fail('expected dog activity within '+seconds+' s');
}
const asleep=ps=>ps.every(p=>p.sofa==='sleep');
test('cushions rotate with the movable sofa and stay between the arms',()=>{
  const f={category:'sofa',id:'S',angle:Math.PI/2,w:200,d:90,h:82,elev:3,x:15,y:25};
  const slots=sofaSeats(f);
  assert.equal(slots.length,2);
  for(const s of slots){
    assert.equal(s.height,44);
    assert.ok(Math.abs(s.seat.x-3.75)<.01);
    assert.ok(Math.abs(s.seat.y-f.y)+32<f.w*.42);
  }
  assert.deepEqual(sofaSeats({...f,visible:false}),[]);
});
test('two dogs turn, sleep on distinct blanket tops with TV off and wake on recall',()=>{
  const {b,seats}=setup(),seen=new Set();
  until(b,ps=>{
    for(const p of ps){seen.add(p.sofa);assert.notEqual(p.sofa,'watch');}
    return asleep(ps);
  });
  for(const phase of ['crouch','jump','turn'])assert.ok(seen.has(phase));
  assert.deepEqual(b.poses.map(p=>p.elevation).sort(),[42,43]);
  for(const s of seats)assert.ok(b.poses.some(p=>p.x===s.seat.x&&p.y===s.seat.y&&p.elevation===s.height));
  const game=createDogPlay();
  assert.ok(game.start(b,null,'meal'));
  b.update(.1);assert.ok(b.poses.every(p=>p.sofa==='downhill'&&p.elevation>0));
  until(b,ps=>ps.every(p=>!p.sofa&&p.elevation===0),1.15);
  assert.ok(Math.hypot(b.poses[0].x-b.poses[1].x,b.poses[0].y-b.poses[1].y)>30);
  until(b,()=>{game.tick(.05,b,null,true);return game.phase==='meal';},30);
});
test('guidance and outdoor travel prevent new visits',()=>{
  const {b,room}=setup();
  b.pauseDog(b.poses[0].id);
  for(let i=0;i<400;i++){b.update(.5);assert.ok(!b.onSofa);}
  b.resumeDog(b.poses[0].id);room.busy=true;
  for(let i=0;i<400;i++){b.update(.5);assert.ok(!b.onSofa);}
});
test('watch faces the screen, leaves when off; no TV cannot choose watch',()=>{
  const slot=setup().seats[0],tv={x:slot.seat.x-250,y:slot.seat.y};
  const v=beginVisit(slot,slot.approach,()=>0,true,tv);
  let p;
  for(let i=0;i<140;i++)p=visitPose(v,.05,false,true);
  assert.equal(p.sofa,'watch');assert.ok(Math.cos(p.heading)<-.99);
  assert.equal(visitPose(v,.05,false,false).sofa,'downhill');
  assert.equal(beginVisit(slot,slot.approach,()=>0,false,tv).watch,false);
});
test('owner proximity wakes the dogs, descent ends on the grid',()=>{
  const {b,room}=setup();until(b,asleep);
  room.owner={x:b.poses[0].x,y:b.poses[0].y};
  assert.equal(b.update(.05)[0].sofa,'downhill');
  until(b,ps=>!ps[0].sofa&&ps[0].elevation===0,1.4);
});
test('a guide command interrupts sleep before following the route',()=>{
  const {b}=setup();until(b,asleep);
  const id=b.poses[0].id;
  const start=b.poses[0];
  b.setGuideRoute(id,[{x:start.x,y:start.y},{x:start.x-60,y:start.y+60}],60);
  assert.equal(b.update(.05)[0].sofa,'downhill');
  b.setGuideProgress(id,200);
  until(b,ps=>!ps[0].sofa&&ps[0].state==='walk',1.15);
  assert.equal(b.poses[0].elevation,0);
});
test('flight clears the front edge and the two resting phases last 60–180 game seconds',()=>{
  for(const r of [.1,.8]){
    const s=setup().seats[1],v=beginVisit(s,s.approach,()=>r,true,{x:0,y:0});
    let peak=0,seconds=0;
    for(let i=0;i<4000;i++){
      const p=visitPose(v,.05,false,true);
      if(!p)break;
      if(p.sofa==='jump')peak=Math.max(p.elevation,peak);
      if(p.sofa==='watch'||p.sofa==='sleep')seconds+=.05;
    }
    assert.ok(peak>s.height+5&&peak<s.height+20);
    assert.ok(seconds>=60&&seconds<=180);
  }
});

test('a visit loads the hindquarters before push-off and follows a continuous arc',()=>{
  const s=setup().seats[0],v=beginVisit(s,s.approach,()=>.7,false,null);
  const poses=Array.from({length:240},()=>visitPose(v,.025,false,false));
  assert.ok(poses[12].load>.8&&poses[0].load<.2);
  const flight=poses.filter(p=>p.sofa==='jump');
  assert.ok(flight[0].flight===0&&flight.at(-1).flight>.95);
  assert.ok(flight.every((p,i)=>!i||p.flight>flight[i-1].flight));
  assert.ok(flight.some(p=>p.elevation>s.height+5));
  assert.ok(flight.every(p=>p.elevation<s.height+20));
});

test('chair tops follow cushions, elevation and the local back direction',()=>{
  for(const [category,h,front] of [['chair',45,1],['woodchair',50.5,-1],['armchair',46,1],['foldchair',53.5,1]]){
    const f={id:'test',category,w:50,d:54,h:84,x:40,y:50,elev:3,angle:Math.PI/2};
    const [slot]=sofaSeats(f);
    assert.equal(slot.height,h+3);
    assert.ok((f.x-slot.approach.x)*front>f.d/2);
    assert.ok(Math.abs(slot.seat.x-f.x)<f.d/2-14);
    const v=beginVisit(slot,slot.approach,()=>.1,true,{x:10,y:5});
    let p;for(let i=0;i<140;i++)p=visitPose(v,.05,false,true);
    assert.equal(p.sofa,'perch');assert.equal(p.state,'sit');
    assert.equal(p.elevation,h+3);
  }
});

function chairRoom(){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  m.furniture=m.furniture.filter(f=>!['sofa','daybed'].includes(f.category));
  const room={hour:14},b=makeDogBrain(m,m.furniture);
  b.setLivingRoom(room);
  return {m,b,room};
}
test('real chair landings are exclusive, at the cushion top, and return to a free grid cell',()=>{
  const {m,b}=chairRoom(),seen=new Set(),takeoffs=new Map();
  for(let i=0;i<6000;i++){
    const poses=b.update(.05),keys=poses.filter(p=>p.sofa).map(p=>p.seatKey);
    assert.equal(new Set(keys).size,keys.length);
    assert.ok(poses.filter(p=>p.airborne).length<=1);
    for(const p of poses){
      if(p.sofa==='crouch'&&!takeoffs.has(p.id))takeoffs.set(p.id,{x:p.x,y:p.y});
      if(p.sofa==='perch'){
        const f=m.furniture.find(f=>f.id+':0'===p.seatKey);
        seen.add(f.category);
        assert.equal(p.elevation,f.category==='armchair'?48.65:53.5);
        assert.ok(Math.hypot(p.x-f.x,p.y-f.y)<=6.01);
        for(const o of m.furniture){
          if(o===f||o.category==='dog'||o.visible===false||o.elev>p.elevation+42||o.h+(o.elev||0)<p.elevation)continue;
          const dx=p.x-o.x,dy=p.y-o.y,a=o.angle||0;
          assert.ok(Math.abs(dx*Math.cos(a)+dy*Math.sin(a))>o.w/2+10||
            Math.abs(dy*Math.cos(a)-dx*Math.sin(a))>o.d/2+10,o.id);
        }
      }
      if(!p.sofa&&takeoffs.has(p.id)){
        assert.equal(p.elevation,0);
        assert.deepEqual(b.playPoint(p),takeoffs.get(p.id));
        takeoffs.delete(p.id);
      }
    }
  }
  assert.ok(seen.has('armchair')&&seen.has('foldchair'));
});
test('a seated person and an elevated object exclude the two available chairs',()=>{
  const {m,b,room}=chairRoom();
  room.seatItemId='客廳-1';
  const f=m.furniture.find(o=>o.id==='客廳-3');
  m.furniture.push({...f,id:'bag',category:'bag',elev:54,w:18,d:20,h:22});
  b.rebuild(m.furniture);
  for(let i=0;i<4000;i++)assert.ok(b.update(.05).every(p=>!['客廳-1:0','客廳-3:0'].includes(p.seatKey)));
});
test('simultaneous recall staggers descents on separated paths',()=>{
  const {b,room}=setup();until(b,asleep);room.busy=true;
  const jumped=new Set();let overlap=false;
  for(let i=0;i<60*1.15;i++){
    const ps=b.update(1/60),air=ps.filter(p=>p.airborne);
    if(air.length>1){
      overlap=true;
      assert.ok(air.every(p=>p.sofa==='downhill'));
      const clearance=Math.hypot(air[0].x-air[1].x,air[0].y-air[1].y);
      assert.ok(clearance>=55,'clearance '+clearance+' frame '+i+' '+JSON.stringify(air.map(p=>[p.x,p.y,p.elevation])));
    }
    if(air.length)jumped.add(air[0].id);
    for(const p of air)jumped.add(p.id);
  }
  assert.equal(jumped.size,2);assert.ok(overlap,'safe stagger overlaps the airborne intervals');
});
test('bedtime 21:00–06:00: both dogs go to the sofa soon and stay asleep until morning (owner 12/21)',()=>{
  const {b,room}=setup();room.hour=22;room.dogLife=true;
  let t=0;
  for(;t<90*20;t++)if(asleep(b.update(.05)))break;
  assert.ok(t<90*20,'both dogs asleep on the sofa within 90 s of bedtime');
  // Daytime visits end after 60–180 s; at night they keep sleeping.
  for(let i=0;i<400*20;i++)assert.ok(asleep(b.update(.05)),'still asleep at '+(i/20).toFixed(1)+' s');
  room.hour=6;
  until(b,ps=>ps.every(p=>!p.sofa),400);
});
test('bedtime with the TV on: nobody sits up to watch, and a watcher lies down',()=>{
  const {b,room}=setup(true);room.hour=22;
  until(b,asleep,120);
  for(let i=0;i<600*20;i++)for(const p of b.update(.05))assert.equal(p.sofa,'sleep');
  const late=setup(true);
  until(late.b,ps=>ps.some(p=>p.sofa==='watch'),900);
  late.room.hour=21;
  assert.ok(late.b.update(.05).every(p=>p.sofa!=='watch'));
});

test('sleep, busy and chase clear visit targets before the next rig frame',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const {makeDogRig}=await import('./dog_rig.js');
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const {b,room}=setup();
  until(b,asleep);
  const rigs=b.poses.map(p=>makeDogRig(T,{id:p.id})),previous=[];
  const feed=ps=>ps.forEach((p,i)=>{
    const rig=rigs[i];rig.root.position.y=p.elevation||0;rig.update(1/60,p);
    rig.root.updateMatrixWorld(true);
    const hip=rig.root.getObjectByName('front-near-hip').getWorldPosition(new T.Vector3());
    if(previous[i])assert.ok(hip.distanceTo(previous[i])<10,'hip displacement '+hip.distanceTo(previous[i])+' '+JSON.stringify([i,p.sofa,p.x,p.y,p.elevation,hip.toArray(),previous[i].toArray()]));
    previous[i]=hip;
  });
  for(let i=0;i<60;i++)feed(b.poses);
  room.busy=true;
  feed(b.update(1/60));
  for(const p of b.poses)b.setChaseTarget(p.id,{x:300,y:300});
  for(let i=0;i<120;i++){
    const ps=b.update(1/60);feed(ps);
    for(const p of ps)if(!p.sofa){
      assert.ok(!p.feet&&!p.steps&&!p.surface&&!p.jump,JSON.stringify(p));
    }
  }
});
