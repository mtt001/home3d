import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function setup(){
  const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(model,()=>model.furniture);
  const brain=makeDogBrain(model,model.furniture);
  const tv=station('tv',model.furniture,nav,nav.spawn());
  const owner={...tv.seat,id:'tv',itemId:tv.itemId,yaw:tv.yaw};
  const room={life:true,dogLife:true,dogPair:true,needs:true,owner,ownerActivity:owner,
    seatItemId:owner.itemId,tv:true,hour:20};
  brain.exploreLounge();
  brain.setLivingRoom(room);
  return {brain,owner,room};
}
const atFeet=p=>p.activity==='tvSide';
const settled=p=>atFeet(p)&&['sit','down'].includes(p.state);
const onBed=p=>['sleep','watch'].includes(p.sofa);

test('TV from the living room gives the second dog a clear mat, never the occupied cushion',()=>{
  const {brain,owner}=setup();
  let paired=0,chewing=0,previous,landing;
  const floorStates=new Set();
  for(let i=0;i<900;i++){
    const all=brain.update(.1);
    const side=all.find(atFeet),mate=all.find(onBed);
    if(i>200&&all.some(p=>p.state==='eat'))chewing++;
    if(side&&previous){
      const last=previous.find(p=>p.id===side.id);
      assert.ok(distance(last,side)<14,'no jump from the bowl');
    }
    if(side&&settled(side))floorStates.add(side.state);   // she may be down before the other has settled
    if(side&&settled(side)&&mate){
      paired++;
      assert.notEqual(side.id,mate.id);
      assert.ok(!side.sofa);
      assert.ok(distance(mate,owner)>=54);
      assert.ok(distance(side,owner)>=56&&distance(side,owner)<=135);
      assert.ok(distance(side,mate)>60);
      assert.ok(distance(side,brain.playPoint(side))<.01);
      if(landing&&landing.id===side.id)assert.ok(distance(side,landing)<.1);
      landing={...side};
    }
    previous=all.map(p=>({...p}));
  }
  assert.ok(paired>=600,'expected a shared minute, got '+paired/10+' seconds');
  assert.deepEqual([...floorStates],['sit','down']);
  assert.equal(chewing,0);
});

test('the companion yields to a guide, owner departure, needs switch, workout or dinner',()=>{
  for(const interrupt of ['guide','leave','needs','workout','meal','move']){
    const {room,owner,brain}=setup();
    for(let i=0;i<480&&!brain.poses.some(settled);i++)brain.update(.1);
    const side=brain.poses.find(settled);
    assert.ok(side,interrupt);
    const start={...side};
    if(interrupt==='guide')brain.pauseDog(side.id);
    if(interrupt==='leave')room.ownerActivity=null;
    if(interrupt==='move')room.ownerActivity={...owner,id:'desk'};
    if(interrupt==='needs')room.needs=false;
    if(interrupt==='workout')room.workout=()=>({active:true,x:725,y:350,yaw:0,move:'squat',space:{behind:35,ahead:185,half:50}});
    if(interrupt==='meal')brain.setRoutine(new Date('2026-12-20T18:00:00+08:00'));
    const poses=brain.update(.1);
    assert.ok(!poses.some(atFeet),interrupt);
    assert.ok(distance(start,poses.find(p=>p.id===start.id))<20,interrupt);
  }
});

test('real kitchen, dining and desk reserve two separate spots, turn first and settle without retries',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const nav=createNav(m,()=>m.furniture),brain=makeDogBrain(m,m.furniture);
  let end=nav.spawn();
  for(const id of ['cook','eat','desk']){
    const s=station(id,m.furniture,nav,end);
    end=s.end;
    const viewer={...(s.seat||end),id,itemId:s.itemId,yaw:s.yaw};
    brain.setLivingRoom({life:true,needs:true,dogPair:true,dogLife:true,owner:viewer,ownerActivity:viewer});
    let last,count=0,glance=0,lowest=Infinity,highest=-Infinity;
    for(let frame=0;frame<60*40;frame++){
      const poses=brain.update(1/60),kind=id==='desk'?'desk':'beg';
      for(const d of poses){
        const prev=last?.find(p=>p.id===d.id);
        if(prev?.activity!==kind||d.activity!==kind)continue;
        const angle=d.heading-prev.heading;
        assert.ok(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.074,id+' smooth arrival');
      }
      if(poses.every(d=>d.activity===kind&&d.state===(id==='desk'?'down':'sit'))){
        count++;
        if(count>2){
          const [left,right]=poses.map(d=>d.focus?.height);
          assert.ok(Number.isFinite(left)&&Number.isFinite(right));
          lowest=Math.min(lowest,left);
          highest=Math.max(highest,left);
          glance=Math.max(glance,Math.abs(left-right));
        }
        assert.ok(distance(...poses)>=58,id+' room for both dogs');
        for(const d of poses){
          assert.ok(distance(d,viewer)>=52&&distance(d,viewer)<=135);
          const heading=Math.atan2(viewer.y-d.y,viewer.x-d.x);
          assert.ok(Math.cos(heading-d.heading)>.999);
          for(const offset of [-14,20]){
            const x=d.x+Math.cos(heading)*offset,y=d.y+Math.sin(heading)*offset;
            for(const f of brain.toyGrid.active){
              const a=f.angle||0,dx=x-f.x,dy=y-f.y;
              assert.ok(Math.abs(dx*Math.cos(a)+dy*Math.sin(a))>=f.w/2+11||
                Math.abs(dy*Math.cos(a)-dx*Math.sin(a))>=f.d/2+11,f.id+' clearance');
            }
          }
        }
      }else if(count)assert.fail(id+' was restarted once settled');
      last=poses.map(d=>({...d}));
    }
    assert.ok(count>=20*60,id+' at least 20 seconds together');
    assert.ok(glance>24,'independent glances');
    if(id==='desk')assert.ok(highest<=61&&lowest<27,'quietly resting at the desk');
    else assert.ok(highest>100&&lowest<48,'look up for food, then relax');
  }
});

test('scheduled feeding preempts the floor and sofa, then reaches both bowls',()=>{
  const {brain}=setup();
  for(let i=0;i<500&&!brain.poses.some(settled);i++)brain.update(.1);
  assert.ok(brain.poses.some(settled));
  brain.setRoutine(new Date('2026-12-20T18:05:00+08:00'));
  const fed=new Set();
  for(let i=0;i<500;i++)for(const p of brain.update(.1)){
    if(p.state==='eat')fed.add(p.id);
    assert.ok(!atFeet(p));
  }
  assert.equal(fed.size,2);
});

test('routes clear the owner and the other dog, including a full sofa handoff',()=>{
  const range=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.elevation||0)-(b.elevation||0));
  for(const continuous of [false,true]){
    let model,brain,nav,end;
    for(const id of ['cook','eat','desk','tv']){
      if(!continuous||!brain){
        model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
        nav=createNav(model,()=>model.furniture);
        brain=makeDogBrain(model,model.furniture);
        brain.exploreLounge();
        end=nav.spawn();
      }
      const s=station(id,model.furniture,nav,end);
      const owner={...(s.seat||s.end),id,itemId:s.itemId,yaw:s.yaw};
      end=s.end;
      brain.setLivingRoom({life:true,needs:true,owner,ownerActivity:owner,
        seatItemId:s.seat?.itemId,hour:20,tv:id==='tv'});
      const rate=continuous?60:30,sofa=new Set();
      let nearest=Infinity,pair=Infinity,sideSeconds=0;
      for(let j=0;j<rate*(id==='tv'?180:70);j++){
        const poses=brain.update(1/rate);
        pair=Math.min(pair,range(...poses));
        for(const d of poses){
          nearest=Math.min(nearest,range(owner,d));
          if(d.activity==='tvSide'&&d.state==='down')sideSeconds+=1/rate;
          if(d.sofa==='sleep'||d.sofa==='watch')sofa.add(d.id);
        }
      }
      const key=id+' at '+rate+' Hz';
      assert.ok(pair>=36,key+' dogs '+pair+' cm apart');
      assert.ok(nearest>=40,key+' owner clearance '+nearest+' cm');
      if(id==='tv'){
        assert.equal(sofa.size,2,key+' each dog gets a turn on the free cushion');
        assert.ok(sideSeconds>130,key+' floor companion stayed nearby');
      }
    }
  }
});

test('the companion camera only changes the group shot, including at replay speed',async()=>{
  const {frame}=await import('./fpv_company.js');
  const v={dx:-68,dz:18,y:127,targetX:3,targetZ:1,targetY:110};
  const open=()=>1,origin={x:10,y:10};
  for(const id of ['cook','desk']){
    const p={id,yaw:0,weight:1,t:2.39,replaying:true};
    const a=frame(v,p,origin,open);
    assert.ok(a!==v&&Math.hypot(a.dx,a.dz)>165,id);
    const b=frame(v,{...p,yaw:Math.PI/2},origin,open);
    assert.ok(Math.abs(a.dx-b.dz)<1e-6&&Math.abs(a.dz+b.dx)<1e-6);
    assert.equal(frame(v,p,origin,()=>.5),v);
    for(const t of [12,18,24,35,43]){
      assert.equal(frame(v,{...p,t,replaying:false},origin,open),v);
      assert.equal(frame(v,{...p,t:t/5},origin,open),v);
    }
    assert.deepEqual(frame(v,p,origin,open,true),frame(v,{...p,t:35},origin,open,true));
    assert.equal(frame(v,{...p,weight:0},origin,open),v);
  }
  // At his meal the director looks at his face and hands (12/24): no group shot from behind.
  for(const id of ['eat','tv','feed','sleep','water']){
    assert.equal(frame(v,{id,t:1,weight:1,yaw:.4},origin,open),v);
  }
});

test('TV companion waits for the remote and the first stride before jumping, unless called',()=>{
  for(const command of [false,true]){
    const {brain,room}=setup();
    for(let i=0;i<450&&!brain.poses.some(onBed);i++)brain.update(.05);
    const dog=brain.poses.find(onBed);
    assert.ok(dog);
    room.tv=false;room.ownerActivity=null;room.stowingRemote=true;
    for(let i=0;i<34;i++){brain.update(.05);assert.ok(onBed(dog));}
    if(command){
      brain.setGuideRoute(dog.id,[{x:780,y:180},{x:780,y:240}],60);
      brain.update(.05);assert.equal(dog.sofa,'downhill');
    }else{
      room.stowingRemote=false;
      for(let i=0;i<24;i++){brain.update(.05);assert.ok(onBed(dog));}
      room.owner={x:550,y:300};
      for(let i=0;i<12&&onBed(dog);i++)brain.update(.05);
      assert.equal(dog.sofa,'downhill');
    }
  }
});
