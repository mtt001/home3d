// 現在做 for every row of the day, on the real day list, plan runner, command bus, life day and nav.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startRow,blocked,nameOf,listing} from './day_view.js';
import {storyDay,storyAt,station,createLife} from './owner_life.js';
import {createNav} from './fpv_nav.js';
import {travelSpeed} from './life_transition.js';
import {createPlans} from './activity_plan.js';
import {understand} from './companion.js';
import {command} from './command_feedback.js';
import {applyKitchenPhoto} from './kitchen_photo.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav=createNav(M,()=>M.furniture);
const skip=!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
const rows=[...new Map(storyDay.filter(r=>!r[3]?.alone).map(r=>[r[1],r])).values()];

function home(clock){
  let point=nav.spawn(),route=[],speed=0;
  const life=createLife({host:{append(){},dataset:{}},select:storyAt,...(clock&&{clock}),stop(){route=[];},begin(id){
    const at=station(id,M.furniture,nav,point);
    if(at)route=at.path;   // the same list, eaten as he walks, as fpv.js does
    return at;
  }});
  const fpv={active:true,setActive(){},holdLife(){},stopOwner(){life.cancel();},
    get ownerScene(){return life.active?life.scene:null;},
    get ownerActivity(){return life.activity?{id:life.activity.id}:null;},
    get ownerHeading(){return life.heading;},
    // As fpv.js does it.
    startScene(id,label){return command('scene-'+id,'主人 → '+label,t=>{if(!life.ask(id))return t.fail('主人走不到那裡');t.done();});},
    runOwnerCommand(kind){life.ask(kind);return command('already-'+kind,'主人看電視',t=>t.done());}};
  const ctx={fpv,stage:{dataset:{}},allowed:()=>true,play:{game:{}}};
  const plans=createPlans(ctx,{every:()=>1,stopEvery(){}});
  ctx.runActivity=text=>plans.go(understand(text).steps);
  // Walk as fpv.js does: at most travelSpeed along the queued points.
  const walk=(limit=90)=>{
    for(let t=0;t<limit;t+=1/30){
      if(!life.holding&&route.length){
        speed=travelSpeed(speed,point,route,1/30);
        let left=speed/30;
        while(route.length&&left>0){
          const q=route[0],d=Math.hypot(q.x-point.x,q.y-point.y);
          if(d<=left){point=route.shift();left-=d;}
          else{point={x:point.x+(q.x-point.x)*left/d,y:point.y+(q.y-point.y)*left/d};left=0;}
        }
      }
      life.tick(1/30,true,!!route.length);
      if(life.activity)return t;
    }
    return null;
  };
  return {ctx,life,fpv,walk};
}

test('現在做 starts every row, says where he is going at once, and he gets there',{skip},()=>{
  globalThis.document={createElement:()=>({style:{}})};
  globalThis.window={addEventListener(){}};
  const took=[];
  try{
    for(const row of rows){
      // At noon: the wash goes out by day only, whatever hour the test runs at.
      const h=home(()=>Date.parse('2026-12-24T04:00:00Z')),id=row[1];
      const ticket=startRow(h.ctx,{id,label:nameOf(row[2])});
      assert.ok(ticket&&ticket.state!=='fail',id+': '+ticket?.detail);
      // The dogs' meal begins at the kitchen counter.
      assert.equal(h.life.scene,id==='feed'?'bowls':id,id+' starts its own scene');
      assert.ok(h.fpv.ownerHeading,id+' says where he is going before he moves');
      const s=h.walk();
      assert.notEqual(s,null,id+' arrives');
      assert.equal(h.fpv.ownerHeading,null,id);
      took.push(id+' '+s.toFixed(1));
    }
  }finally{delete globalThis.document;delete globalThis.window;}
  console.log('seconds to get there:',took.join(', '));
});
test('a meal that goes on to the washing-up is done in the list',{skip},()=>{
  globalThis.document={createElement:()=>({style:{}})};
  globalThis.window={addEventListener(){}};
  const NOW=Date.parse('2026-12-24T11:10:00Z');   // 19:10 in Taipei, in the dinner row
  try{
    const h=home(()=>NOW),state=()=>listing(NOW,h.fpv.ownerScene,h.life.ate).find(r=>r.id==='eat').state;
    assert.equal(state(),'due');
    startRow(h.ctx,{id:'eat',label:'晚餐'});
    h.walk();
    assert.equal(state(),'now');
    for(let t=0;t<90&&h.life.scene==='eat';t+=1/30)h.life.tick(1/30,true,false);
    assert.equal(h.life.scene,'wash','the dishes go to the sink');
    assert.equal(state(),'past');
  }finally{delete globalThis.document;delete globalThis.window;}
});
test('it says why when nothing can start',()=>{
  assert.match(blocked({},{body:{classList:{contains:()=>true}}}),/散步/);
  // The shape installCare() returns (dog_care.js).
  const care=(washing,kneeling)=>({care:{care:{active:washing||kneeling},bath:{bath:{active:washing}}}});
  assert.match(blocked(care(false,true),null),/照顧/);
  assert.match(blocked(care(true,false),null),/洗澡/);
  assert.equal(blocked(care(false,false),null),'');
});
