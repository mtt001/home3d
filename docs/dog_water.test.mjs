// 狗狗換水 (owner 12/31): he carries the dogs' water bowl to the sink, pours, rinses, fills and brings it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {activities} from './activity_panel.js';

test('換水 is a command of its own; remarks, questions and his own water are not',()=>{
  const kinds=said=>understand(said).steps?.map(s=>s.kind).join();
  for(const said of ['換水','狗狗換水','幫狗狗換水','幫瑪吉換水','幫莎拉換水','給狗狗喝水','加水給狗狗'])assert.equal(kinds(said),'dogwater',said);
  assert.equal(kinds('換水然後看電視'),'dogwater,tv');
  for(const said of ['昨天換水了','狗狗喝水了嗎','廚房要換水管','不要換水'])assert.equal(understand(said).steps,undefined,said);
  assert.equal(kinds('喝水'),'drink');
});

test('the dogs panel has 換水 beside 餵飯, and 上沙發 for both',()=>{
  const dogs=activities.filter(a=>a.group==='dogs'),at=dogs.findIndex(a=>a.key==='meal');
  const water=dogs[at+1],sofa=dogs.find(a=>a.key==='sofa');
  assert.deepEqual([water.icon,water.zh,water.en,water.text],['💧','換水','Fresh water','換水']);
  assert.deepEqual(understand(sofa.text).steps.map(s=>s.kind+s.dog),['sofa2']);
});

const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
const load=async()=>(await import('../tools/dog_water_measure.mjs'));
const CARRIED=['up','toSink','over','empty','rinse','drain','fill','back','toFloor','set'];
const PLANTED=['down','grab','up','over','empty','rinse','drain','fill','back','set','let','rise'];

test('the whole act: hands on the rim, level on the way, planted feet, no jumps, then a dog drinks',{skip},async()=>{
  const {waterWorld,run}=await load();
  for(const fps of [30,60,120]){
    const w=await waterWorld({hour:10}),{T}=w,up=new T.Vector3(),last=new T.Vector3(),feet={};
    let seen=false,drank=false,poured=false,filled=false;
    const out=run(w,fps,(w,i)=>{
      const id=w.water.stepId,bowl=w.water.bowl,p=bowl.position;
      if(seen)assert.ok(p.distanceTo(last)<3,`${fps} fps ${id}: bowl moved ${p.distanceTo(last)}`);
      last.copy(p);seen=true;
      if(['up','toSink','toFloor','set'].includes(id)){
        up.set(0,1,0).applyQuaternion(bowl.quaternion);
        assert.ok(Math.acos(Math.min(1,up.y))*180/Math.PI<4,`${fps} fps ${id}: tilt`);
      }
      if(PLANTED.includes(id)){
        const now=[w.bone('footl'),w.bone('footr')],first=feet[id]??=now;
        now.forEach((q,k)=>assert.ok(Math.hypot(q.x-first[k].x,q.z-first[k].z)<2,`${fps} fps ${id}: foot slid`));
      }
      if(CARRIED.includes(id)&&i%(fps/10)===0)for(const [k,c] of w.contact().entries()){
        assert.ok(c.gap<1.5,`${fps} fps ${id}: hand ${k} off the bowl ${c.gap}`);
        assert.ok(c.depth<=.8,`${fps} fps ${id}: hand ${k} inside the bowl ${c.depth}`);
      }
      if((id==='empty'||id==='drain')&&w.water.stream.visible){
        const s=w.water.stream.position;poured=true;
        assert.ok(s.x>284.5&&s.x<331.5&&s.z>633&&s.z<669,`pour at ${s.x} ${s.z} is outside the basin`);
      }
      if(id==='fill'&&w.water.values.level>.8)filled=true;
      if(id&&id!=='ready')assert.ok([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([x,y])=>w.home.free(w.pos.x+x,w.pos.y+y)),`${fps} fps ${id}: in the furniture ${w.pos.x} ${w.pos.y}`);
      for(const d of w.brain.poses)assert.ok(Math.hypot(d.x-w.pos.x,d.y-w.pos.y)>24,`${fps} fps ${id}: through ${d.id}`);
      if(id==='drink')for(const d of w.brain.poses)if(d.id===w.water.dog&&d.state==='eat')drank=true;
    });
    assert.equal(out.ticket.state,'done',out.ticket.detail);
    assert.ok(poured&&filled&&drank,`${fps} fps poured ${poured} filled ${filled} drank ${drank}`);
    assert.ok(out.seconds<60,'takes '+out.seconds);
    home(w);
  }
});

function home(w){
  const p=w.water.bowl.position,at=w.W.WATER.bowl;
  assert.ok(Math.hypot(p.x-at.x,p.z-at.y)<.1&&Math.abs(p.y-w.W.BOWL.h)<.1,'the bowl is in its place');
  assert.equal(w.play?.gesture?.carrying??false,false,'his hands are empty');
  assert.equal(w.water.stream.visible,false);
}

test('at night the dogs sleep on',{skip},async()=>{
  const {waterWorld,run}=await load();
  const w=await waterWorld({hour:23});
  const out=run(w,30,w=>assert.equal(w.water.dog,null));
  assert.equal(out.ticket.state,'done');home(w);
});

test('stopped at any moment, the bowl is back and his hands empty within 2.6 s',{skip},async()=>{
  const {waterWorld}=await load();
  const w=await waterWorld({hour:10});
  const ends={stop:()=>w.water.cancel(),command:()=>{w.fpv.ownerActivity={id:'tv'};},walk:()=>{w.fpv.walkPath=[{x:0,y:0}];}};
  for(const stage of ['toBowl','down','up','toSink','empty','fill','toFloor','set','drink'])for(const [name,end] of Object.entries(ends)){
    w.fpv.ownerActivity=w.fpv.walkPath=null;w.pos={x:600,y:420,yaw:0};
    for(let i=0;i<90;i++)w.step(1/30);
    const ticket={state:'running',progress(){},done(){this.state='done';},fail(){this.state='fail';},cancel(){this.state='cancel';}};
    assert.equal(w.water.start(ticket),'');
    for(let i=0;i<30*60&&w.water.stepId!==stage;i++)w.step(1/30);
    assert.equal(w.water.stepId,stage);
    for(let i=0;i<9;i++)w.step(1/30);
    end();
    const last=w.water.bowl.position.clone();
    for(let i=0;i<30*2.6;i++){
      w.step(1/30);
      const seen=w.water.bowl.children[0].material.opacity;
      if(seen>.05)assert.ok(w.water.bowl.position.distanceTo(last)<3,`${stage} ${name}: the bowl jumps`);
      last.copy(w.water.bowl.position);
    }
    assert.equal(w.water.active||w.water.busy,false,stage+' '+name);
    assert.equal(ticket.state,'cancel');home(w);
  }
});
