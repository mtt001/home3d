// A dog eating on his way, and a dog hemmed in beside him while he works.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createNav} from './fpv_nav.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {station} from './owner_life.js';
import * as R from './fpv_route.js';
import './life_daily.js';
import './life_house.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const home=()=>applyKitchenPhoto(M.furniture.map(f=>({...f,visible:true})));
const furniture=home(),nav=createNav(M,()=>furniture);
const gap=(p,o)=>{
  const c=Math.cos(p.heading),s=Math.sin(p.heading),t=Math.max(-16,Math.min(24,(o.x-p.x)*c+(o.y-p.y)*s));
  return Math.hypot(o.x-p.x-t*c,o.y-p.y-t*s);
};
function flat(dog,mate,seed){
  const items=home(),dogs=items.filter(f=>f.category==='dog');
  Object.assign(dogs[0],dog);Object.assign(dogs[1],mate);
  return makeDogBrain(M,items,{seed,storage:null});
}

// Where no bend clears her he walked straight through her meal.
test('a dog eating on his way: he goes round, or waits for the meal to end',()=>{
  const at={living:{x:520,y:390},sofa:{x:760,y:200},sink:{x:280,y:600}};
  let waited=0;
  for(const [from,id,f,angle] of [['sink','wipe',.5,0],['sink','wipe',.65,3*Math.PI/4],['sofa','drink',.35,0],['sofa','juice',.5,0]]){
    const s=station(id,furniture,nav,at[from]),path=s.stops?s.stops[0].path:s.path,p=path[Math.floor(path.length*f)];
    const brain=flat({...p,angle},{x:800,y:480},1),meal={};
    assert.ok(brain.playHold(brain.poses[0].id,angle,'eat',false,meal));brain.update(1/30);
    let o={...at[from],yaw:0},t=0,still=0;const route=[...path];
    for(;route.length&&t<20;t+=1/30){
      R.goRound(o,route,brain.ownerBlock,nav.free);
      brain.setLivingRoom({hour:10,owner:o,ownerPath:route});
      const dog=brain.update(1/30)[0],next=route[0],d=Math.hypot(next.x-o.x,next.y-o.y);
      const to=R.consumeRoute(o,route,130/30*brain.ownerStride);
      if(brain.ownerStride<.05)still+=1/30;
      o={x:to.x,y:to.y,yaw:d>.5?Math.atan2(next.x-o.x,o.y-next.y):o.yaw};
      if(dog.state==='eat')assert.ok(gap(dog,o)>=12,`${from}>${id}: through her at ${t.toFixed(1)} s, ${gap(dog,o).toFixed(0)} cm`);
      if(t>=8&&t<8.04)brain.playEnd(meal);
    }
    assert.equal(route.length,0,`${from}>${id}: he never gets there`);
    waited+=still;
  }
  assert.ok(waited>1,'none of these has a way round all the way');
});

// Between him, the furniture and her mate she stood for 14 to 23 s.
test('a dog beside him while he works gets out within a few seconds',()=>{
  for(const [id,stop,x,y,angle,mate,seed,most] of [
    ['trash',0,297,588,Math.PI,null,12,8],
    ['drink',0,233,610,0,null,1,9],
    ['wipe',0,777,190,Math.PI/2,null,12,13],
  ]){
    const s=station(id,furniture,nav,{x:520,y:390}),work=(s.stops??[s])[stop],o={...work.end,yaw:work.yaw};
    // The other one 48 cm off him: the first clear side of the twelve.
    const k=seed-1,beside=mate??[3,-3,2,-2,6,4,-4,1,-1,5].map(j=>({x:o.x+48*Math.cos((k+j)*Math.PI/6),y:o.y+48*Math.sin((k+j)*Math.PI/6)}))
      .find(q=>nav.free(q.x,q.y)&&Math.hypot(q.x-x,q.y-y)>30);
    const brain=flat({x,y,angle},beside,seed),token={};
    brain.playHold(brain.poses[0].id,angle,'stand',false,token);brain.update(1/30);brain.playEnd(token);
    let held=0,longest=0;
    for(let i=0;i<30*50;i++){
      brain.setLivingRoom({hour:10,life:true,dogLife:true,dogPair:true,needs:brain.needs,owner:o,ownerPath:null,ownerScene:id,
        ownerActivity:{id,afoot:true,...o,t:i/30,weight:1},busy:false});
      const dog=brain.update(1/30)[0];
      held=gap(dog,o)<24&&dog.state!=='down'&&!dog.sofa?held+1/30:0;longest=Math.max(longest,held);
    }
    assert.ok(longest<most,`${id}: beside him for ${longest.toFixed(1)} s`);
  }
});

// Leaving him never takes her through the other dog: lines under 7 cm while one of them moves.
test('a dog beside him gets out without walking through her mate',()=>{
  const at=(o,k,r)=>({x:o.x+r*Math.cos(k*Math.PI/6),y:o.y+r*Math.sin(k*Math.PI/6)});
  const line=p=>[-16,0,24].map(t=>({x:p.x+t*Math.cos(p.heading),y:p.y+t*Math.sin(p.heading)}));
  for(const [id,k,h,r,mk,mr,seed] of [['wipe',6,1,14,10,36,5],['juice',9,3,14,6,36,3],['wipe',7,2,26,11,60,5]]){
    const s=station(id,furniture,nav,{x:520,y:390}),work=(s.stops??[s])[0],o={...work.end,yaw:work.yaw},angle=h*Math.PI/2;
    const brain=flat({...at(o,k,r),angle},at(o,mk,mr),seed),token={};
    brain.playHold(brain.poses[0].id,angle,'stand',false,token);brain.update(1/30);brain.playEnd(token);
    let held=0,longest=0,through=0;
    for(let i=0;i<30*40;i++){
      brain.setLivingRoom({hour:10,life:true,dogLife:true,dogPair:true,needs:brain.needs,owner:o,ownerPath:null,ownerScene:id,
        ownerActivity:{id,afoot:true,...o,t:i/30,weight:1},busy:false});
      const [a,b]=brain.update(1/30);
      if([a,b].some(p=>p.speed>5)&&Math.min(...line(a).map(q=>gap(b,q)),...line(b).map(q=>gap(a,q)))<7)through+=1/30;
      held=gap(a,o)<24&&a.state!=='down'&&!a.sofa?held+1/30:0;longest=Math.max(longest,held);
    }
    assert.ok(through<.3,`${id}: through her mate for ${through.toFixed(1)} s`);
    assert.ok(longest<9,`${id}: beside him for ${longest.toFixed(1)} s`);
  }
});
