import test from 'node:test';
import assert from 'node:assert/strict';
import {houseLife} from './life_house_fx.js';
import {setClock} from './jrt_voice.js';
import {createWander} from './owner_wander.js';
import {parse} from './nl_grammar.js';

const at=(day,h=12)=>Date.UTC(2026,0,day,h-8);
function moves(dog,h=12){
  setClock(()=>new Date(at(1,h)));
  const sent=[];
  const brain={poses:[{id:'狗-1',x:740,y:160,...dog}],guiding:false,isPlaying:()=>false,
    ownsMove:()=>false,playMove:(id)=>{sent.push(id);return true;},playEnd(){}};
  const fx=houseLife({sound:{stop(){}}});
  try{fx.tick(.1,{id:'wipe',weight:1,stops:[{end:{x:700,y:200}}]},brain);}
  finally{setClock();}
  return sent.length;
}
test('2 awake lying dogs leave the table, sleeping and seated dogs stay',()=>{
  const n=moves({state:'down'});
  console.log('2 awake lying moves',n);
  assert.equal(n,1);
  assert.equal(moves({state:'down',activity:'sleep'}),0);
  assert.equal(moves({state:'down',sofa:'sleep'}),0);
  assert.equal(moves({state:'sit',sofa:'street'}),0);
  for(const h of [0,5,21,23])assert.equal(moves({state:'down'},h),0);
});
test('3 an owner-requested wipe counts for the day',()=>{
  let now=at(1);
  const w=createWander({select:()=>[10,'tv','TV'],clock:()=>now,random:()=>0});
  w.done('wipe');w.begin('wipe');
  const choices=[];
  for(let i=0;i<14;i++){choices.push(w.item.id);w.done(w.item.id);}
  console.log('3 choices after requested wipe',choices);
  assert.ok(!choices.includes('wipe'));
  now=at(2);w.stop();w.begin('tv');
  const tomorrow=[];
  for(let i=0;i<14;i++){tomorrow.push(w.item.id);w.done(w.item.id);}
  assert.ok(tomorrow.includes('wipe'));
});
test('4 a completed wipe is a statement',()=>{
  const kind=s=>parse(s).steps?.[0]?.kind;
  console.log('4 statement',kind('桌子擦乾淨了'));
  assert.notEqual(kind('桌子擦乾淨了'),'wipe');
  for(const s of ['把桌子擦乾淨','桌子擦乾淨'])assert.equal(kind(s),'wipe',s);
});
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('1 stopping a wipe keeps hands clear and continuous',{skip:!three},async()=>{
 const {setup,stopFrames}=await import('../tools/stop_motion_fixture.mjs');
 const {s,step,wrist,fadeOut,wipeClearance}=await setup('wipe');
 let jump=0,depth=0,flex=0,side=0,cloth=0,deepAt,clothAt;
 for(let leg=0;leg<s.stops.length;leg++){
  const stop=s.stops[leg];
  const times=process.env.STOP_GRID?Array.from({length:Math.round(((s.stops[leg+1]?.at??s.lasts)-stop.at)*10)},(_,i)=>(i+1)/10):[6.9];
  for(const local of times){
  const t=stop.at+local;
  const base={...s,id:'wipe',choreography:true,leg,t,weight:1};
  let prev;
  step(Object.assign(base,{t:0}));
  for(let f=12;f>=0;f--) {base.t=t-f/60;prev=step(base,stop);}
  for(const pose of stopFrames(base,2.2,fadeOut)){
   const next=step(Object.assign(base,pose),stop);
   jump=Math.max(jump,...next.map((p,i)=>p.distanceTo(prev[i])));
   const [penetration,hits]=wipeClearance(next);
   if(penetration>depth){depth=penetration;deepAt=[leg,local,pose.stow,pose.weight];} if(hits){cloth+=hits;clothAt??=[leg,local,pose.stow,pose.weight];}
   const w=wrist('l');flex=Math.max(flex,Math.abs(w[0]));side=Math.max(side,Math.abs(w[1]));
   prev=next;
  }
  }
 }
 console.log('1 step/depth/flex/side/cloth',...[jump,depth,flex,side].map(x=>x.toFixed(2)),cloth,deepAt,clothAt);
 assert.ok(jump<=8&&depth<=.5&&flex<=75&&side<=30&&cloth===0);
});
test('3 ordinary choices retain their 200-day frequencies',()=>{
 let now=0,seed=127;const counts={};
 const w=createWander({select:()=>[12,'tv','TV'],clock:()=>now,
  random:()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)});
 for(let d=1;d<=200;d++){
  now=Date.UTC(2026,0,d,4);w.stop();w.begin('tv');
  for(let j=0;j<20;j++){const id=w.item.id;counts[id]=(counts[id]??0)+1;w.done(id);}
 }
 console.log('3 ordinary 200-day counts',JSON.stringify(counts));
 assert.deepEqual(counts,{coffee:416,drink:401,eat:200,music:405,pad:389,phone:398,read:398,tidy:386,tv:399,vacuum:408,wipe:200});
});
