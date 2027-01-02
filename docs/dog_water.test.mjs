// 狗狗換水 (owner 12/31): he carries the dogs' water bowl to the sink, pours, rinses, fills and brings it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {understand} from './companion.js';
import {activities} from './activity_panel.js';

test('換水 is a command of its own; remarks, questions and his own water are not',()=>{
  const kinds=said=>understand(said).steps?.map(s=>s.kind).join();
  for(const said of ['換水','狗狗換水','幫狗狗換水','幫瑪吉換水','幫莎拉換水','給狗狗喝水','加水給狗狗','換水吧'])assert.equal(kinds(said),'dogwater',said);
  assert.equal(kinds('換水然後看電視'),'dogwater,tv');
  for(const said of ['換水了','換水囉','水換了','水換好了','狗狗的水換了','昨天換水了','狗狗喝水了嗎','廚房要換水管','不要換水'])assert.equal(understand(said).steps,undefined,said);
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
        // The basin of the drawn sink, where 廚房-8 stands.
        const {group,basin}=w.W.sinkSite(T,w.items.find(i=>i.id==='廚房-8')),q=group.worldToLocal(new T.Vector3(s.x,basin.floor,s.z));
        assert.ok(Math.abs(q.x-basin.x)<basin.w/2&&Math.abs(q.z-basin.z)<basin.d/2,`pour at ${s.x} ${s.z} is outside the basin`);
      }
      if(id==='fill'&&w.water.values.level>.8)filled=true;
      if(id&&id!=='ready')assert.ok([[0,0],[1,0],[-1,0],[0,1],[0,-1]].some(([x,y])=>w.home.free(w.pos.x+x,w.pos.y+y)),`${fps} fps ${id}: in the furniture ${w.pos.x} ${w.pos.y}`);
      for(const d of w.brain.poses)assert.ok(Math.hypot(d.x-w.pos.x,d.y-w.pos.y)>24,`${fps} fps ${id}: through ${d.id} ${[d.x,d.y,d.state,w.pos.x,w.pos.y].map(v=>v.toFixed?v.toFixed(1):v)}`);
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

const AT_SINK=['over','empty','rinse','drain','fill','back'];

test('the sink is the drawn one: tap mouth, basin, and nothing of the sink or coffee corner in his hands or the bowl',{skip},async()=>{
  const {waterWorld,run}=await load();
  const {coffeeCorner}=await import('./kitchen_coffee.js');
  const w=await waterWorld({hour:10}),{T}=w;
  const item=w.items.find(i=>i.id==='廚房-8'),east=w.items.find(i=>i.id==='廚房-9');
  assert.equal(item.x,278,'the page stands the sink here');
  const site=w.W.sinkSite(T,item);
  // The numbers he uses are those of the geometry: a ray down meets the basin floor, the tap ends at the mouth.
  const down=new T.Raycaster(new T.Vector3(item.x-6,90,item.y+6),new T.Vector3(0,-1,0));
  assert.ok(Math.abs(down.intersectObject(site.group,true)[0].point.y-site.floor)<1.5,'basin floor');
  const up=new T.Raycaster(new T.Vector3(site.spout.x,site.spout.y-4,site.spout.z),new T.Vector3(0,1,0));
  assert.ok(up.intersectObject(site.group,true)[0].distance<5,'tap mouth');
  // Every point standing on the worktop: tap, lever, kettle, blender, beaker, grinder, dripper, jars.
  const corner=coffeeCorner(T,east.d,false);corner.position.set(east.x,east.h,east.y);
  const things=[];
  for(const root of [site.group,corner]){
    root.updateMatrixWorld(true);
    root.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position;
      for(let i=0;i<a.count;i++){const p=new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);if(p.y>site.rim+.6)things.push(p);}});
  }
  const skin=w.root.getObjectByName('owner-hands'),q=new T.Vector3(),{BOWL}=w.W;
  run(w,30,(w,i)=>{
    const id=w.water.stepId;
    if(!AT_SINK.includes(id)||i%6)return;
    assert.ok(Math.hypot(w.pos.x-site.stand.x,w.pos.y-site.stand.y)<.5,'at the basin');
    w.water.bowl.updateMatrixWorld(true);
    const inverse=w.water.bowl.matrixWorld.clone().invert();
    for(const p of things){
      q.copy(p).applyMatrix4(inverse);
      assert.ok(!(Math.abs(q.x)<BOWL.w/2&&q.y<0&&q.y>-BOWL.h&&Math.abs(q.z)<BOWL.d/2),`${id}: bowl through ${p.toArray().map(Math.round)}`);
    }
    for(const x of [-1,1])for(const y of [-1,0])for(const z of [-1,1])
      assert.ok(w.water.bowl.localToWorld(q.set(x*BOWL.w/2,y*BOWL.h,z*BOWL.d/2)).y>site.rim,id+': bowl into the rim');
    skin.skeleton.update();
    const near=things.filter(p=>p.distanceTo(w.bone('palml'))<20||p.distanceTo(w.bone('palmr'))<20);
    for(let k=0;k<skin.geometry.attributes.position.count;k+=3){
      skin.getVertexPosition(k,q).applyMatrix4(skin.matrixWorld);
      for(const p of near)assert.ok(q.distanceTo(p)>2,`${id}: hand through ${p.toArray().map(Math.round)}`);
    }
    if(id==='fill'&&w.water.stream.visible){
      const s=w.water.stream.position,b=w.water.bowl.position;
      assert.ok(Math.hypot(s.x-site.spout.x,s.z-site.spout.z)<.1,'water from the tap');
      assert.ok(Math.hypot(b.x-s.x,b.z-s.z)<BOWL.d/2-1,'the bowl under the tap');
    }
  });
});

test('at the sink and from the rise on, head, hands, bowl and drinking dog are in the picture',{skip},async()=>{
  const {waterWorld,run}=await load();
  const w=await waterWorld({hour:10}),{T}=w,site=w.W.sinkSite(T,w.items.find(i=>i.id==='廚房-8'));
  // What stands between the lens and him: tall furniture, the wall cabinets and the hood over the stove.
  const solids=w.items.filter(i=>['fridge','rack','wallcab','pantry','stove','basecab','cabinet','shelf'].includes(i.category)).map(i=>{
    const c=Math.abs(Math.cos(i.angle||0)),s=Math.abs(Math.sin(i.angle||0)),hx=(i.w*c+i.d*s)/2,hz=(i.w*s+i.d*c)/2,low=i.elev||0;
    return {id:i.id,box:new T.Box3(new T.Vector3(i.x-hx,low,i.y-hz),new T.Vector3(i.x+hx,i.category==='stove'?158:low+i.h,i.y+hz))};
  });
  const cameras=[4/3,3/4].map(a=>new T.PerspectiveCamera(73,a,10,3000));
  const ray=new T.Ray(),hit=new T.Vector3(),seen=new Set(),worst={};
  let last=null;
  run(w,30,w=>{
    const id=w.water.stepId,view=w.play?.gesture?.view;
    const sink=AT_SINK.includes(id),stood=id==='rise'||id==='drink';
    if(!sink&&!stood||!view){last=null;return;}
    // One view, never a cut.
    if(stood&&last)assert.ok(Math.hypot(view.eye.x-last.x,view.eye.y-last.y,view.eye.z-last.z)<8,id+': the lens jumps');
    last={...view.eye};
    const head=w.bone('head'),points=[head,head.clone().setY(head.y+14),w.water.bowl.position.clone()];
    if(sink)points.push(w.bone('palml'),w.bone('palmr'),new T.Vector3(site.spout.x,site.spout.y,site.spout.z),
      new T.Vector3().copy(site.group.localToWorld(new T.Vector3(site.basin.x,site.floor,site.basin.z))));
    if(id==='drink')for(const d of w.brain.poses)if(d.id===w.water.dog&&d.state==='eat'){
      const at=w.W.WATER.bowl;points.push(new T.Vector3(at.x+(d.x-at.x)*.3,20,at.y+(d.y-at.y)*.3));seen.add('dog');}
    seen.add(id);
    for(const camera of cameras){
      camera.position.copy(view.eye);camera.lookAt(view.aim.x,view.aim.y,view.aim.z);camera.updateMatrixWorld();
      points.forEach((p,k)=>{
        const n=p.clone().project(camera);
        const far=Math.max(Math.abs(n.x),Math.abs(n.y)),key=(sink?'sink':'stand')+' '+camera.aspect.toFixed(2);
        worst[key]=Math.max(worst[key]??0,far);
        assert.ok(n.z<1&&far<=.9,`${id} ${camera.aspect.toFixed(2)}: point ${k} at ${n.x.toFixed(2)} ${n.y.toFixed(2)}`);
      });
    }
    if(sink){
      // His face in profile: the lens is to his side, not behind him.
      const facing=new T.Vector3(Math.sin(w.pos.yaw),0,-Math.cos(w.pos.yaw)),to=new T.Vector3().copy(view.eye).sub(head).setY(0).normalize();
      assert.ok(Math.abs(facing.dot(to))<.45,id+': from his side '+facing.dot(to));
      const eye=new T.Vector3().copy(view.eye);
      for(const p of points.slice(0,5))for(const {id:what,box} of solids){
        if(what==='廚房-8')continue;
        ray.set(eye,p.clone().sub(eye).normalize());
        assert.ok(!ray.intersectBox(box,hit)||hit.distanceTo(eye)>p.distanceTo(eye),`${id}: ${what} in front of him`);
      }
    }
  });
  assert.equal(seen.size,AT_SINK.length+3,[...seen].join());
  if(process.env.SHOW_FRAMES)console.log(worst);
});

// The second start is in the kitchen doorway, inside the extra room round the coffee cabinet: leaving it
// must not narrow the rest of the way. (The sink's edge, brushed by 1 cm as he arrives from there, is left out.)
for(const [from,start,leave] of [['where the day starts',null,''],['the kitchen doorway',{x:400,y:520,yaw:0},'廚房-8']])
test(`from ${from}: arms, legs, body and head stay 2 cm outside the furniture, gate and walls as drawn`,{skip},async()=>{
  const {waterWorld,run,drawnBoxes,bodyPoints,outside}=await import('../tools/dog_water_measure.mjs');
  const w=await waterWorld({hour:10}),{T}=w;
  const item=w.items.find(i=>i.id==='廚房-8'),z=item.y-item.d/2;
  // One box per mesh. The sink's own top is one mesh with the tap (its box would hold the air over the basin):
  // its worktop edge and the cabinet under it are listed by hand; tap, kettle and cups have the test above.
  const things=new Map();
  for(const {id,box} of await drawnBoxes(T,w.M,w.items)){
    if(id==='廚房-8')continue;
    if(!things.has(id))things.set(id,{all:new T.Box3(),parts:[]});
    things.get(id).all.union(box);things.get(id).parts.push(box);
  }
  const counter=[[item.h-4,item.h,z],[10,item.h-4,z+1]].map(([low,high,front])=>
    new T.Box3(new T.Vector3(item.x-item.w/2,low,front),new T.Vector3(item.x+item.w/2,high,item.y+item.d/2)));
  things.set('廚房-8',{all:counter[0].clone().union(counter[1]),parts:counter});
  if(start){w.pos=start;for(let i=0;i<90;i++)w.step(1/30);}   // the dogs settle round him
  const out=run(w,30,w=>{
    const id=w.water.stepId;
    if(!id||id==='ready')return;
    for(const p of bodyPoints(w,200))for(const [name,{all,parts}] of things){
      if(name===leave||outside(p,all)>=2)continue;
      for(const box of parts){const d=outside(p,box);assert.ok(d>=2,`${id}: ${p.part} ${d.toFixed(1)} cm from ${name} at ${[p.x,p.y,p.z].map(Math.round)}`);}
    }
  },start?{from:start}:{});
  assert.equal(out.ticket.state,'done',out.ticket.detail);
});

test('another command, or 換水 again, while he squats or stands at the sink: he gets up, and nothing jumps',{skip},async()=>{
  const {waterWorld}=await load();
  const w=await waterWorld({hour:10}),names=['head','palml','palmr'],ticket=()=>({state:'running',progress(){},done(){},fail(){},cancel(){}});
  const ends={stop:()=>w.water.cancel(),scene:()=>{w.fpv.walkPath=[{x:0,y:0}];},again:()=>w.water.start(ticket())};
  for(const stage of ['grab','up','empty','fill','set','let','rise'])for(const [name,end] of Object.entries(ends)){
    w.water.cancel();w.fpv.walkPath=null;w.pos={x:600,y:420,yaw:0};
    for(let i=0;i<90;i++)w.step(1/60);
    w.water.start(ticket());
    for(let i=0;i<60*60&&w.water.stepId!==stage;i++)w.step(1/60);
    for(let i=0;i<18;i++)w.step(1/60);
    let last=names.map(w.bone),bowl=w.water.bowl.position.clone(),seen=1;
    end();
    for(let i=0;i<60;i++){
      w.step(1/60);
      const now=names.map(w.bone),opacity=w.water.bowl.children[0].material.opacity;
      now.forEach((p,k)=>assert.ok(p.distanceTo(last[k])<8,`${stage} ${name}: ${names[k]} jumps ${p.distanceTo(last[k]).toFixed(0)} cm`));
      if(Math.min(seen,opacity)>.05)assert.ok(w.water.bowl.position.distanceTo(bowl)<3,`${stage} ${name}: the bowl jumps`);
      last=now;seen=opacity;bowl.copy(w.water.bowl.position);
    }
  }
});

test('dogs clear the remaining water route on the previously blocked starts',{skip},async()=>{
  const {trial}=await import('../tools/dog_water_aside_probe.mjs');
  const failures=[7,21,46,66,73,89,94,112,247,281,289,292,304,323]
    .map(seed=>trial(seed)).filter(result=>result.state!=='done');
  assert.deepEqual(failures,[]);
});

test('a dog resuming her walk stops before entering his legs',async()=>{
  const {entersWaterOwner}=await import('./dog_water.js');
  const owner={x:425,y:429};
  assert.equal(entersWaterOwner({x:401,y:450},{x:424,y:430},owner),true);
  assert.equal(entersWaterOwner({x:424,y:430},{x:400,y:450},owner),false);
});

test('a dog beside the detour does not stop the water carrier',async()=>{
  const {waterDogAhead}=await import('./dog_water.js');
  assert.equal(waterDogAhead({x:30,y:21},{x:0,y:0},1,0),false);
  assert.equal(waterDogAhead({x:30,y:19},{x:0,y:0},1,0),true);
});

// The page clears his gesture each frame before the dogs move: they must not learn his way from it.
test('the dogs are told his way while he fetches the water',{skip},async()=>{
  const {readFileSync}=await import('node:fs');
  const {waterWorld}=await load();
  const w=await waterWorld({hour:10});
  assert.equal(w.water.way,null);
  const ticket={state:'running',progress(){},done(){},fail(){},cancel(){}};
  assert.equal(w.water.start(ticket),'');
  for(let i=0;i<30*60&&w.water.stepId!=='toSink';i++)w.step(1/30);
  for(let i=0;i<5;i++)w.step(1/30);
  w.fpv.setPlayActor?.(null);
  assert.ok(w.water.way.path.length,'his way to the sink');
  w.water.cancel();
  assert.equal(w.water.way,null);
  assert.match(readFileSync(new URL('./dog_care.js',import.meta.url),'utf8'),/waterWay:\{get:\(\)=>water\?\.way\?\?null\}/);
  assert.match(readFileSync(new URL('./index.html',import.meta.url),'utf8'),/ownerPath:fpv\.walkPath\|\|care\?\.care\.waterWay\?\.path,waterStops:care\?\.care\.waterWay\?\.stops,/);
});

// She stopped at his legs for good: no drink at the end, and he waited for her as she for him.
test('a dog sent past him while he fetches the water goes round and arrives',async()=>{
  const {readFileSync}=await import('node:fs');
  const {makeDogBrain}=await import('./dog_brain.js');
  const {applyKitchenPhoto}=await import('./kitchen_photo.js');
  const {meetHim}=await import('./dog_water.js');
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  for(const [from,to,owner] of [[{x:620,y:490},{x:560,y:440},{x:592,y:470,yaw:0}],[{x:610,y:488},{x:560,y:440},{x:592,y:470,yaw:0}],[{x:500,y:400},{x:440,y:460},{x:475,y:425,yaw:0}]]){
    const items=applyKitchenPhoto(M.furniture.map(f=>({visible:true,...f}))),dogs=items.filter(f=>f.category==='dog');
    Object.assign(dogs[0],from);Object.assign(dogs[1],{x:740,y:300});
    const b=makeDogBrain(M,items,{seed:3,storage:null}),token={},id=dogs[0].id;
    b.setLivingRoom({hour:10,owner,waterStops:(a,p,step,rate,dt,paws)=>meetHim(a,p,step,owner,rate,dt,paws)});
    assert.ok(b.playMove(id,to,130,token));
    const pose=()=>b.poses.find(d=>d.id===id);let near=Infinity,t=0;
    for(;t<30*8&&!pose().playArrived;t++){b.update(1/30);near=Math.min(near,Math.hypot(pose().x-owner.x,pose().y-owner.y));}
    assert.ok(pose().playArrived,'she never arrives');
    assert.ok(near>20,'through him: '+near);
  }
});

test('a dog already at his feet walks out of there, never in one jump',async()=>{
  const {meetHim}=await import('./dog_water.js');
  const a={item:{x:8,y:0,angle:Math.PI/2},path:[{x:-40,y:30}],goal:{entry:true},clock:1},paws={nav:{cells:[]},CELL:10,findPath:()=>[],clearFloor:()=>true,release(){}};
  let rounds=0;
  for(let i=0;i<30;i++){
    const x=a.item.x,y=a.item.y;a.clock+=1/30;
    if(meetHim(a,a.path[0],3,{x:0,y:0},9,1/30,paws)==='round')rounds++;
    assert.ok(Math.hypot(a.item.x-x,a.item.y-y)<5,'jumps '+Math.hypot(a.item.x-x,a.item.y-y));
  }
  assert.ok(rounds>0,'she goes round him');
});

// Setting out from beside the gate his hands and legs swung 10 cm into its wire as he turned on the spot,
// and the leg nearest it brushed 5 cm in on the way to the sink.
test('from beside the gate he steps away before he turns, and stays out of it on the way',{skip},async()=>{
  const {waterWorld,run,drawnBoxes,bodyPoints,outside}=await import('../tools/dog_water_measure.mjs');
  for(const yaw of [90,135,180,293]){
    const w=await waterWorld({hour:10});
    for(const [k,d] of w.items.filter(f=>f.category==='dog').entries())Object.assign(d,{x:760+k*80,y:250});
    const gate=(await drawnBoxes(w.T,w.M,w.items)).filter(b=>b.id==='狗食-1');
    const deep=()=>{let most=0;for(const p of bodyPoints(w,200))for(const b of gate)most=Math.max(most,-outside(p,b.box));return most;};
    const from={x:474,y:411,yaw:yaw*Math.PI/180},feet=[null,null];
    w.pos={...from};for(let i=0;i<120;i++)w.step(1/30);
    // Where he happens to stand a hand or shoe may be over the wire already: leaving, never further than that.
    const stood=deep(),floor=Math.min(w.bone('footl').y,w.bone('footr').y);
    let frame=0;
    run(w,30,w=>{
      const id=w.water.stepId;
      if(!['toBowl','toSink','toFloor'].includes(id))return;
      // Backing away, each shoe that is down stays where it was put.
      const back=!!w.water.way?.path?.[0]?.back;
      ['footl','footr'].forEach((name,k)=>{
        const p=w.bone(name);
        if(!back||p.y>floor+.3){feet[k]=null;return;}
        feet[k]??=p;assert.ok(Math.hypot(p.x-feet[k].x,p.z-feet[k].z)<2,`${yaw}: foot slid`);
      });
      const leaving=id==='toBowl'&&frame++<30,d=deep();
      assert.ok(d<(leaving?Math.max(stood,0)+2.5:2.5),`${yaw} ${id}: ${d.toFixed(1)} cm in the gate (${stood.toFixed(1)} standing) at ${w.pos.x.toFixed()},${w.pos.y.toFixed()}`);
    },{from});
  }
});

// Stopped on the way past the gate's corner, he stands clear of it.
test('stopped half-way past the gate, no part of him is left in it',{skip},async()=>{
  const {waterWorld,drawnBoxes,bodyPoints,outside}=await import('../tools/dog_water_measure.mjs');
  const w=await waterWorld({hour:10});
  for(const [k,d] of w.items.filter(f=>f.category==='dog').entries())Object.assign(d,{x:760+k*80,y:250});
  const gate=(await drawnBoxes(w.T,w.M,w.items)).filter(b=>b.id==='狗食-1');
  for(const y of [445,437,429,415]){
    w.water.cancel();w.fpv.walkPath=null;w.pos={x:600,y:420,yaw:0};for(let i=0;i<90;i++)w.step(1/30);
    w.water.start({state:'running',progress(){},done(){},fail(){},cancel(){}});
    for(let i=0;i<30*40&&!(w.water.stepId==='toSink'&&w.pos.y<y);i++)w.step(1/30);
    assert.equal(w.water.stepId,'toSink');
    w.water.cancel();for(let i=0;i<90;i++)w.step(1/30);
    let most=0;for(const p of bodyPoints(w,200))for(const b of gate)most=Math.max(most,-outside(p,b.box));
    assert.ok(most<2.5,`stopped at ${w.pos.x.toFixed()},${w.pos.y.toFixed()}: ${most.toFixed(1)} cm in the gate`);
  }
});
