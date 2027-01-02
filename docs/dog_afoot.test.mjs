import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeDogBrain} from './dog_brain.js';
import {createNav} from './fpv_nav.js';
import {findPath} from './fpv_path.js';
import {applyKitchenPhoto} from './kitchen_photo.js';
import {station} from './owner_life.js';

// Wiping, making juice or washing up he stands where a dog may be: she gives him room, as when he just
// stands. Before, one visit in six had him in a dog, for up to 34 s.
const gap=(p,o)=>{
  const c=Math.cos(p.heading),s=Math.sin(p.heading),t=Math.max(-16,Math.min(24,(o.x-p.x)*c+(o.y-p.y)*s));
  return Math.hypot(o.x-p.x-t*c,o.y-p.y-t*s);
};
function afternoon(afoot){
  const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));applyKitchenPhoto(m.furniture);
  const nav=createNav(m,()=>m.furniture),ids=['wipe','juice','water','cook','drink','tidy'];
  let o={...nav.nearestFree({x:520,y:470}),yaw:0},inDog=0,clock=0;
  const b=makeDogBrain(m,m.furniture,{seed:1,storage:null});
  const tick=more=>{
    b.setLivingRoom({hour:13+clock/3600,life:true,dogLife:true,dogPair:true,needs:b.needs,owner:o,...more});
    clock+=.1;return b.update(.1).some(p=>!p.sofa&&gap(p,o)<12);
  };
  for(let n=0;n<24;n++){
    const id=ids[n*5%6],s=station(id,m.furniture,nav,o);assert.ok(s,id);
    for(const stop of (s.stops??[s]).slice(0,2)){
      const path=[...findPath(nav,o,stop.end)];
      while(path.length){
        let go=9*(b.ownerStride??1);
        while(go>0&&path.length){
          const p=path[0],d=Math.hypot(p.x-o.x,p.y-o.y),k=Math.min(1,go/(d||1));
          o={x:o.x+(p.x-o.x)*k,y:o.y+(p.y-o.y)*k,yaw:d?Math.atan2(p.x-o.x,o.y-p.y):o.yaw};
          go-=d;if(k===1)path.shift();
        }
        tick({ownerPath:path});
      }
      for(let i=0;i<300;i++)if(tick({ownerActivity:{id,afoot,x:o.x,y:o.y,yaw:s.yaw||0,t:i/10,weight:1,itemId:s.itemId}}))inDog+=.1;
    }
  }
  return inDog;
}
test('the dogs give him room while he works on his feet',()=>{
  const free=afternoon(true),seated=afternoon(false);
  assert.ok(free<12&&free<seated/2,`${free.toFixed(1)} s in a dog, ${seated.toFixed(1)} s without the rule`);
});
test('the page tells the dogs when he is on his feet',()=>{
  assert.match(readFileSync(new URL('./fpv.js',import.meta.url),'utf8'),/afoot:!a\.seat&&!\['bowls','feed'\]/);
});

test('beside him at the sink or the table no dog trembles on the spot or stays in his legs, at 60 frames a second',()=>{
  const dt=1/60;
  for(const [id,x,y,seeds] of [['wash',280,600,[921,955]],['wipe',760,200,[71,88]]])for(const seed of seeds){
    const m=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));applyKitchenPhoto(m.furniture);
    const b=makeDogBrain(m,m.furniture,{seed,storage:null}),was={};
    for(let i=0;i<420*60;i++){
      const t=i*dt,on=t>=60,owner=on?{x,y,yaw:0}:{x:780,y:560,yaw:0};
      b.setLivingRoom({hour:10,life:true,dogLife:true,dogPair:true,needs:true,tv:false,owner,ownerPath:null,
        ownerScene:on?id:null,ownerActivity:on?{id,x,y,yaw:0,t:t%30,weight:1,afoot:true}:null,busy:false});
      for(const p of b.update(dt)){
        if(!on)continue;
        const w=was[p.id]??={go:false,flips:0,last:-9,inside:0},go=p.speed>.5;
        if(go!==w.go){w.flips=t-w.last<.6?w.flips+1:0;w.last=t;w.go=go;}
        assert.ok(w.flips<20,`${id} ${seed}: ${p.id} trembles at ${t.toFixed(0)} s`);
        const c=Math.cos(p.heading),s=Math.sin(p.heading),k=Math.max(-16,Math.min(24,(x-p.x)*c+(y-p.y)*s));
        w.inside=!p.sofa&&Math.hypot(x-p.x-k*c,y-p.y-k*s)<12?w.inside+dt:0;
        assert.ok(w.inside<20,`${id} ${seed}: ${p.id} stays in him at ${t.toFixed(0)} s`);
      }
    }
  }
});
