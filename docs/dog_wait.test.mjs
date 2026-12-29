import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createDogSocial} from './dog_social.js';
const model=()=>JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const owner={x:810,y:180,yaw:-Math.PI/2};
const sofa={...owner,id:'tv',itemId:'客廳-2'};
function fixture(){
  const m=model(),dogs=m.furniture.filter(f=>f.category==='dog');
  Object.assign(dogs[0],{x:770,y:200,angle:0});
  Object.assign(dogs[1],{x:750,y:300,angle:0});
  const b=makeDogBrain(m,m.furniture);
  for(const p of b.poses)b.playHold(p.id,0,'stand');
  b.playEnd();
  return b;
}
function frames(b,n){for(let i=0;i<n*10;i++)b.update(.1);}
function segment(p,a,b){
  const x=b.x-a.x,y=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)));
  return Math.hypot(p.x-a.x-t*x,p.y-a.y-t*y);
}
for(const lead of [0,1])test('the other dog joins a call or pet, role '+lead,()=>{
  const owner={x:715,y:285,yaw:0};
  const b=fixture(),first=b.poses[lead],other=b.poses[1-lead];
  b.setLivingRoom({life:true,hour:12,owner});
  assert.ok(b.playHold(first.id,0,'sit'));
  b.setSocialScene(owner,first.id);
  frames(b,20);
  assert.equal(other.state,'sit');
  assert.ok(dist(other,owner)>=100&&dist(other,owner)<=150);
  assert.ok(segment(other,owner,first)>=46);
  assert.ok((other.x-owner.x)*(first.x-owner.x)+(other.y-owner.y)*(first.y-owner.y)<=.5*dist(other,owner)*dist(first,owner));
  b.setSocialScene(null,'');frames(b,4);
  assert.notEqual(other.activity,'tvSide');
  b.playEnd();
});
test('daytime sofa companions choose separate floor spots and leave after their stay',()=>{   // not at the TV: there one hops up
  const b=fixture();
  b.setLivingRoom({life:true,needs:true,hour:12,owner,ownerActivity:{...sofa,id:'read'}});
  frames(b,10);
  for(const p of b.poses){
    assert.ok(dist(p,owner)>=80&&dist(p,owner)<=180,JSON.stringify(p));
    assert.ok(['sit','down'].includes(p.state),JSON.stringify(p));
    assert.ok(segment(p,owner,{x:608,y:171})>=58);
  }
  assert.ok(dist(...b.poses)>=60);
  frames(b,65);
  assert.ok(b.poses.every(p=>p.activity!=='tvSide'));
});
test('night does not wake dogs for a sofa pastime',()=>{
  const b=fixture();
  b.setLivingRoom({life:true,needs:true,hour:22,owner,ownerActivity:sofa});
  frames(b,12);
  assert.ok(b.poses.every(p=>p.activity!=='tvSide'));
});
test('direct command immediately takes over a companion',()=>{
  const b=fixture();b.setLivingRoom({life:true,needs:true,hour:12,owner,ownerActivity:sofa});
  frames(b,2);
  const id=b.poses[0].id;
  assert.ok(b.playHold(id,0,'sit'));
  b.update(.1);
  assert.notEqual(b.poses[0].activity,'tvSide');
  assert.ok(b.isPlaying(id));
});
test('eating and drinking finish before a call companion starts',()=>{
  for(const state of ['eat','drink']){
    const a={item:{id:'other',x:0,y:0},state:'eat',clock:0,path:[],pathIndex:0};
    const first={item:{id:'first',x:0,y:0}};
    let starts=0;
    const social=createDogSocial([a,first],()=>{starts++;return {goal:{x:120,y:0},path:[]}},
      ()=>true,()=>{},null,[]);
    social.call({x:0,y:0},'first');
    social.tick(.1,{hour:12},false);
    assert.equal(starts,0,state);
    a.state='stand';social.tick(.1,{hour:12},false);
    assert.equal(starts,1,state);
  }
});
test('each sofa pastime brings free dogs from the dining area within ten seconds',()=>{
  for(const id of ['tv','read','pad','music','coffee']){
    const m=model(),dogs=m.furniture.filter(f=>f.category==='dog');
    Object.assign(dogs[0],{x:750,y:400,angle:0});
    Object.assign(dogs[1],{x:800,y:550,angle:0});
    const b=makeDogBrain(m,m.furniture);
    for(const p of b.poses)b.playHold(p.id,0,'stand');
    b.playEnd();
    b.setLivingRoom({life:true,needs:true,hour:12,owner,ownerActivity:{...sofa,id}});
    const last=b.poses.map(p=>({...p}));
    for(let i=0;i<100;i++){
      b.update(.1);
      b.poses.forEach((p,k)=>{
        assert.ok(dist(p,last[k])<(p.sofa?32:14),id+' continuous step');   // a leap is faster than a walk
        Object.assign(last[k],p);
      });
    }
    const up=id==='tv'?b.poses.filter(p=>p.sofa):[];
    assert.equal(up.length,id==='tv'?1:0,id+' one hops up beside him, only at the TV');
    for(const p of b.poses){
      if(up.includes(p))continue;
      assert.equal(p.activity,'tvSide',id+' '+p.id);
      assert.ok(['sit','down'].includes(p.state),id+' '+p.state);
      assert.ok(dist(p,owner)>=80&&dist(p,owner)<=180);
    }
    if(!up.length)assert.ok(dist(...b.poses)>=60);
  }
});
test('a naturally ended call leaves both dogs nearby for different bounded stays',()=>{
  const b=fixture(),him={x:715,y:285,yaw:0},first=b.poses[0];
  b.setLivingRoom({life:true,needs:true,hour:12,owner:him});
  b.playHold(first.id,0,'sit');b.setSocialScene(him,first.id);
  frames(b,8);
  b.finishSocialScene();b.playEnd();b.setSocialScene(null,'');
  frames(b,8);
  for(const p of b.poses){
    assert.ok(dist(p,him)>=60&&dist(p,him)<=170,p.id);
    assert.ok(['sit','down'].includes(p.state),p.id+' '+p.state);
  }
  const ended=[null,null];
  for(let i=0;i<500;i++){
    b.update(.1);
    b.poses.forEach((p,k)=>{if(ended[k]===null&&!['tvSide','scratch'].includes(p.activity))ended[k]=i/10+8;});
  }
  assert.ok(ended.every(t=>t!==null&&t>=20&&t<=45),String(ended));
  assert.notEqual(ended[0],ended[1]);
});
test('TV intent sends one dog to the floor before the owner sits, the other is kept for the sofa',()=>{
  const b=fixture(),intent={x:810,y:180};
  b.setLivingRoom({life:true,needs:true,hour:12,owner:{x:700,y:350},seatIntent:intent});
  frames(b,8);
  assert.equal(b.poses.filter(p=>p.activity==='tvSide'&&dist(p,intent)<=150).length,1);
});

test('a dog that is only walking to the bowl can still be asked to join',()=>{
  const a={item:{id:'other',x:0,y:0},state:'walk',nextAction:'eat',clock:0,path:[{x:9,y:9}],pathIndex:0};
  const first={item:{id:'first',x:200,y:0},state:'sit',play:'sit',clock:0,path:[],pathIndex:0};let starts=0;
  const social=createDogSocial([a,first],()=>{starts++;return {goal:{x:120,y:0},path:[]};},()=>true,()=>{},null,[]);
  social.call({x:180,y:0},'first');social.tick(.1,{owner:{x:180,y:0}},false);
  assert.equal(starts,1);
});
test('at the TV one is up beside him within sixteen seconds from anywhere in the flat, also when she was on her way to the bowl',()=>{
  let tried=0;const late=[];
  for(let seed=0;seed<30;seed++){
    const m=model(),b=makeDogBrain(m,m.furniture,{seed});
    // Whatever they were at when he sits down.
    b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,hour:12,owner:{x:780,y:330}});frames(b,5+seed*3);
    const eating=b.poses.some(p=>p.state==='eat'||p.sofa);
    b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tv:true,hour:12,owner:sofa,ownerActivity:sofa,seatItemId:sofa.itemId});
    let at=0,games=false;for(let i=0;i<400&&!b.poses.some(p=>p.sofa);i++){b.update(.05);at=i*.05;games||=b.poses.some(p=>p.state==='chase'||p.state==='eat');}
    if(games)continue;   // a chase of their own or a meal ends first
    tried++;
    if(at>16&&!eating)late.push(`seed ${seed}: ${at.toFixed(1)} s`);
  }
  assert.ok(tried>=15,tried+' tried');
  assert.ok(late.length<=1,late.join(', '));   // one may have the whole flat to cross
});
