import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {load} from '../tools/motion_fixture.mjs';
import {station,fadeOut} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {BREW_STOW as STOW,MORNING_BREW_SECONDS as LENGTH} from './life_brew_schedule.js';

const skip=!(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};

// Runs the brew (stopped at `stop` seconds, or whole) at 60 fps and hands each frame to `see`.
async function brew(see,stop){
 const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
 applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('brew',model.furniture,nav,nav.spawn());
 const {avatar,bone,THREE:T}=await load();
 const life={...spot,id:'brew',choreography:true};
 const frame=()=>{
  avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life});
  avatar.root.updateMatrixWorld(true);
  see({avatar,life,T,at:n=>bone(n).getWorldPosition(new T.Vector3())});
 };
 for(let i=0;i<30;i++)avatar.update({x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60,life:null});
 for(let i=0;i<=Math.round((stop??LENGTH)*60);i++){life.t=i/60;life.weight=Math.min(1,life.t*1.6);frame();}
 if(stop===undefined)return;
 for(life.stow=0;life.stow<STOW;){life.stow=Math.min(STOW,life.stow+1/60);frame();}
 const rate=fadeOut(life);
 for(let k=1-rate/60;k>0;k-=rate/60){life.weight=ease(k);frame();}
}

// Closest distance between the two forearm centre lines (elbow to wrist), and the biggest elbow step.
function meter(){
 const m={closest:Infinity,step:0};
 let last;
 m.see=({at,life})=>{
  const l=at('lowerarml'),r=at('lowerarmr'),lp=at('palml'),rp=at('palmr');
  const a=l.clone(),b=l.clone();
  for(let j=0;j<=24;j++)for(let k=0;k<=24;k++){
   const d=a.copy(l).lerp(lp,j/24).distanceTo(b.copy(r).lerp(rp,k/24));
   if(d<m.closest){m.closest=d;m.where=[life.t,life.stow??null];}
  }
  if(last)m.step=Math.max(m.step,l.distanceTo(last[0]),r.distanceTo(last[1]));
  last=[l,r];
 };
 return m;
}

test('the two forearms never pass through each other, all through the brew',{skip},async t=>{
 const m=meter();
 await brew(m.see);
 t.diagnostic('closest forearm centre lines cm '+m.closest.toFixed(2)+' at '+m.where+'; elbow step '+m.step.toFixed(2));
 assert.ok(m.closest>6,'forearms should have room for their thickness');
 assert.ok(m.step<8,'elbow jumped');
});

test('the two forearms stay apart when he is told to stop',{skip},async t=>{
 for(const stop of [1.5,3,4,5,7,9,10.5,11.2,12,13,14.2,16,30]){
  const m=meter();
  await brew(m.see,stop);
  t.diagnostic('stop '+stop+': forearms '+m.closest.toFixed(2)+' cm, elbow step '+m.step.toFixed(2));
  assert.ok(m.closest>6,'stopped at '+stop+': forearms '+m.closest.toFixed(2)+' cm at '+m.where);
  assert.ok(m.step<8,'stopped at '+stop+': elbow jumped '+m.step.toFixed(2));
 }
});

// The biggest there-and-back of a series: a rise that falls again, or a fall that rises again.
function swing(y){
 let most=0;
 for(let j=1;j<y.length-1;j++){
  const before=y.slice(0,j),after=y.slice(j+1);
  most=Math.max(most,Math.min(y[j]-Math.min(...before),y[j]-Math.min(...after)),
   Math.min(Math.max(...before)-y[j],Math.max(...after)-y[j]));
 }
 return most;
}
test('the right elbow does not flap while the cup crosses to the filter',{skip},async t=>{
 const y=[];
 await brew(({at,life})=>{if(life.stow==null&&life.t>=12.5&&life.t<=15.5)y.push(at('lowerarmr').y);},15.5);
 const most=swing(y);
 t.diagnostic('right elbow there-and-back '+most.toFixed(2)+' cm');
 assert.ok(most<4,'up and down by '+most.toFixed(1)+' cm');
});

// The lid is a few cm across and the wrist sits about 10 cm behind the finger tips.
test('the jar lid moves only in a hand, and ends on its jar',{skip},async t=>{
 for(const stop of [undefined,1.5,3,4,5,7,9,10.5,11.2,12,14.2]){
  let last,far=0,where,home,end;
  await brew(({avatar,at,life,T})=>{
   const o=avatar.root.getObjectByName('life-brew-lid');
   if(!o||!(life.weight>0))return;
   const p=o.getWorldPosition(new T.Vector3());
   home??=p.clone();
   if(last&&p.distanceTo(last)>.05){
    const d=Math.min(at('palml').distanceTo(p),at('palmr').distanceTo(p));
    if(d>far){far=d;where=[life.t,life.stow??null];}
   }
   last=end=p;
  },stop);
  t.diagnostic('stop '+stop+': lid moving, furthest from a wrist '+far.toFixed(2)+' cm');
  assert.ok(far<15,'stopped at '+stop+': the lid moves '+far.toFixed(1)+' cm from either wrist at '+where);
  assert.ok(end.distanceTo(home)<.5,'stopped at '+stop+': lid left '+end.distanceTo(home).toFixed(1)+' cm off its jar');
 }
});
