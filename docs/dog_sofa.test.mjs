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
function until(b,check,seconds=240){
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
  b.update(.5);b.update(.15);assert.ok(b.poses.every(p=>!p.sofa&&p.elevation===0));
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
  until(b,ps=>!ps[0].sofa&&ps[0].elevation===0,2);
});
test('a guide command interrupts sleep before following the route',()=>{
  const {b}=setup();until(b,asleep);
  const id=b.poses[0].id;
  b.setGuideRoute(id,[{x:780,y:180},{x:780,y:240}],60);
  assert.equal(b.update(.05)[0].sofa,'downhill');
  until(b,ps=>!ps[0].sofa&&ps[0].state==='walk',2);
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
    assert.ok(peak>s.height+15);
    assert.ok(seconds>=60&&seconds<=180);
  }
});

test('a visit loads the hindquarters before push-off and follows a continuous arc',()=>{
  const s=setup().seats[0],v=beginVisit(s,s.approach,()=>.7,false,null);
  const poses=Array.from({length:48},()=>visitPose(v,.025,false,false));
  assert.ok(poses[12].load>.8&&poses[0].load<.2);
  const flight=poses.filter(p=>p.sofa==='jump');
  assert.ok(flight[0].flight===0&&flight.at(-1).flight>.95);
  assert.ok(flight.every((p,i)=>!i||p.flight>flight[i-1].flight));
  assert.ok(flight[13].elevation>s.height+15);
});
