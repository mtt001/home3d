import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {station} from './owner_life.js';
import {createNav} from './fpv_nav.js';

for(const id of ['tv','read','pad'])for(const order of [[0,1],[1,0]])for(const blocked of [false,true])test(id+' day seats '+order+' blocked '+blocked,()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=m.furniture.map(f=>({...f,visible:true})),nav=createNav(m,()=>items);
  if(blocked)for(const f of items)if(f.category==='armchair')f.visible=false;
  const st=station(id,items,nav,nav.spawn()),b=makeDogBrain(m,items,{seed:1,storage:null});
  const tick=()=>{b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tuckIn:true,hour:15,
    owner:st.end,ownerActivity:{...st.seat,yaw:st.yaw,id,itemId:st.itemId,t:20,weight:1},
    ownerScene:id,seatItemId:st.itemId});return b.update(1/30);};
  for(let n=0;n<30;n++)tick();
  for(const i of order){
    const job=b.requestSofa('狗-'+(i+1));
    assert.ok(job);
    for(let n=0;n<1800&&job.state==='running';n++)tick();
    assert.equal(job.state,'done','dog '+i);
    tick();
    assert.equal(job.destination,i===order[0]?'沙發':blocked?'地板':'扶手椅',id+' dog '+i+' order '+order);
    if(blocked&&i===order[1])assert.equal(b.poses[i].state,'down');
  }
});

for(const id of ['tv','read','pad'])test(id+' clears the second place during the owner approach',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=m.furniture.map(f=>({...f,visible:true})),nav=createNav(m,()=>items);
  const st=station(id,items,nav,nav.spawn()),b=makeDogBrain(m,items,{seed:1,storage:null});
  let approach=false;
  const tick=()=>{b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tuckIn:true,hour:15,
    owner:{x:600,y:420,yaw:0},ownerActivity:null,ownerScene:approach?id:null,
    seatIntent:approach&&id==='tv'?st.seat:null,seatItemId:null});return b.update(1/60);};
  for(let n=0;n<30;n++)tick();
  for(const key of ['狗-1','狗-2']){
    const job=b.requestSofa(key);
    for(let n=0;n<3000&&job?.state==='running';n++)tick();
    assert.equal(job?.state,'done');
  }
  assert.ok(b.poses.some(p=>p.seatKey===st.itemId+':1'));
  approach=true;
  for(let n=0;n<480;n++)tick();
  for(const p of b.poses)assert.notEqual(p.seatKey,st.itemId+':1');
});

test('a pending sofa trip keeps the second dog out of the reading lap',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=m.furniture.map(f=>({...f,visible:true})),nav=createNav(m,()=>items);
  const st=station('read',items,nav,nav.spawn()),b=makeDogBrain(m,items,{seed:1,storage:null});
  let t=15;
  const tick=()=>{b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tuckIn:true,hour:15,
    owner:st.end,ownerActivity:{...st.seat,yaw:st.yaw,id:'read',itemId:st.itemId,t:t+=1/60,weight:1},
    ownerScene:'read',seatItemId:st.itemId});return b.update(1/60);};
  for(let n=0;n<30;n++)tick();
  const job=b.requestSofa('狗-1');
  for(let n=0;n<3000&&job.state==='running';n++){
    const p=tick()[1];
    if(!p.sofa)assert.ok(!(p.elevation>1),'unrequested lap jump during trip');
  }
  assert.equal(job.state,'done');
});

test('sofa completion reports the place each dog reached',async()=>{
  const {dogTrip}=await import('./nl_actions.js');
  for(const destination of ['扶手椅','地板']){
    const b={poses:[{id:'狗-1'},{id:'狗-2'}],isHeld:()=>false,
      requestSofa:id=>({state:'done',destination:id==='狗-1'?'沙發':destination})};
    const ticket={state:'running',progress(){}};
    await new Promise((resolve,reject)=>{
      Object.assign(ticket,{done:resolve,fail:reject});
      dogTrip({kind:'sofa',dog:2},{brain:()=>b},ticket);
    });
    assert.equal(ticket.reply,'完成　瑪吉 → 沙發，莎拉 → '+destination);
  }
});

test('the floor place remains his beside the reader after the command finishes',()=>{
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const items=m.furniture.map(f=>({...f,visible:f.category!=='armchair'})),nav=createNav(m,()=>items);
  const st=station('read',items,nav,nav.spawn()),b=makeDogBrain(m,items,{seed:1,storage:null});
  let t=20;
  const tick=()=>{b.setLivingRoom({life:true,needs:true,dogLife:true,dogPair:true,tuckIn:true,hour:15,
    owner:{...st.end,yaw:st.yaw},ownerActivity:{...st.seat,yaw:st.yaw,id:'read',itemId:st.itemId,t:t+=1/60,weight:1},
    ownerScene:'read',seatItemId:st.itemId});return b.update(1/60);};
  for(let n=0;n<30;n++)tick();
  for(const id of ['狗-2','狗-1']){
    const job=b.requestSofa(id);
    for(let n=0;n<3000&&job.state==='running';n++)tick();
    assert.equal(job.state,'done');
    if(id==='狗-1')assert.equal(job.destination,'地板');
  }
  const {x,y}=b.poses[0];
  for(let n=0;n<300;n++){
    const p=tick()[0];
    assert.equal(p.state,'down');
    assert.ok(Math.hypot(p.x-x,p.y-y)<1);
  }
});
