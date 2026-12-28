import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCarry,installCarry,kneelClear} from './dog_carry.js';
import {cardActions} from './tap_card.js';
import {makeDogBrain} from './dog_brain.js';
import {makeDogRig} from './dog_rig.js';
import {createBus} from './command_feedback.js';
import {seatPose} from './fpv_seats.js';

const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE to a Three.js module path';
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const ID=['狗-1','狗-2'];
// The page draws around the middle of the plan: scene = plan - (CX, CY).
const CX=600,CY=280;
let loaded;
async function assets(){
  if(loaded)return loaded;
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar,THREE:T}=await load();
  const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
  const glb={};
  for(const [id,name] of [['狗-1','maji'],['狗-2','sara']]){
    const data=readFileSync(new URL('./assets/dogs/'+name+'-sculpt-v5.glb',import.meta.url));
    glb[id]=()=>new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  }
  return loaded={T,avatar,glb};
}
// The real brain, dog rigs and owner; he walks at 100 cm/s. Frames run as on the page.
async function world(seats='daybed',crowded=false,furnished=false){
  const {T,avatar,glb}=await assets();
  const brain=makeDogBrain(model,model.furniture.map(f=>({...f})));brain.setLivingRoom({hour:10});
  const groups=new Map(),rigs=new Map();
  for(const id of ID){
    const d=makeDogRig(T,{id});d.root.userData.mountSculpt(await glb[id]());
    groups.set(id,d.root);rigs.set(id,d);
  }
  const owner={x:760,y:330,yaw:0};
  let goal=null,gesture=null,seated=false,sitting=null,activity=null,walking=false;
  const fpv={active:true,get playOwner(){return {...owner};},get walkPath(){return goal?[goal]:null;},get avatarRoot(){return avatar.root;},
    get ownerActivity(){return activity;},get seated(){return seated;},ownerSettling:null,
    walkOwner(p){goal={...p};return ()=>{goal=null;};},placeOwner(p){Object.assign(owner,p);goal=null;},
    // Standing up puts him back where he was before he sat (fpv_events standUp).
    releaseOwner(){if(seated&&sitting)Object.assign(owner,sitting.safe);seated=false;sitting=null;},setPlayActor(a){gesture=a?.gesture??null;},
    sitAt(item){
      // Where the page sits him (fpv_seats.js), after walking there.
      const at=seatPose(item,0,0,owner);goal={x:at.x,y:at.y};sitting={...at,safe:{x:item.x-item.w/2-20,y:item.y}};return true;}};
  const free=p=>{const q=brain.playPoint(p);return !!q&&Math.hypot(q.x-p.x,q.y-p.y)<22;};
  const carry=createCarry({T,fpv,brain:()=>brain,groups,cx:CX,cy:CY,items:furnished?()=>model.furniture:undefined,free:p=>free(p)&&!(crowded&&Math.hypot(p.x-owner.x,p.y-owner.y)>90),sofa:()=>model.furniture.find(f=>f.category===seats)});
  let walked=0;
  const tick=(dt=1/30)=>{
    brain.update(dt);
    for(const p of brain.poses){rigs.get(p.id).update(dt,{...p});groups.get(p.id).position.set(p.x-CX,p.elevation||0,p.y-CY);}
    carry.tick(dt);
    walking=false;
    if(goal){
      const dx=goal.x-owner.x,dy=goal.y-owner.y,n=Math.hypot(dx,dy);
      if(n<100*dt){Object.assign(owner,goal);goal=null;if(sitting){seated=true;owner.yaw=sitting.yaw;}}
      else{owner.x+=dx/n*100*dt;owner.y+=dy/n*100*dt;owner.yaw=Math.atan2(dx,-dy);walked+=100*dt;walking=true;}
    }
    avatar.update({x:owner.x-CX,y:seated?sitting.seatOffset+40:0,seatOffset:seated?sitting.seatOffset:0,z:owner.y-CY,yaw:gesture?.turn?.(owner.yaw,dt)??owner.yaw,visible:true,dt,dogs:[],play:gesture,walking,walkDistance:walked,seated});
    carry.render();
  };
  tick();
  return {T,carry,brain,owner,tick,groups,fpv,free,get gesture(){return gesture;},get seated(){return seated;},
    walk(p){goal={...p};},act(a){activity=a;}};
}
const until=(w,phase,each)=>{for(let i=0;i<900&&w.carry.phase!==phase;i++){w.tick();each?.();}assert.equal(w.carry.phase,phase);};
const run=(w,s,each)=>{for(let i=0;i<s*30;i++){w.tick();each?.();}};
const dogAt=(w,id)=>w.groups.get(id).position;

test('carry uses inward support and height-aware attention through repeated putdown requests',{skip},async()=>{
  for(const id of ID){
    const w=await world();
    for(let cycle=0;cycle<2;cycle++){
      assert.equal(w.carry.start(id),null);
      until(w,'held');
      const g=w.gesture, p=dogAt(w,id);
      assert.equal(g.reaches.length,2);
      assert.ok(g.reaches.every(r=>r.style==='carry'&&r.weight===1));
      assert.ok(Math.abs(g.look.height-(p.y+16))<2,'attention follows the lifted head');
      assert.ok(Math.abs(g.gazeWeight-1)<1e-6);
      const f=follow(w,id);
      assert.equal(w.carry.down(),null);
      assert.equal(w.carry.down(),null);
      until(w,'idle',f.each);
      assert.ok(f.most.up<9&&f.most.step<14,'putdown must remain continuous');
      onFloor(w,id);
    }
  }
});

test('carry keeps both wrist joints within the anatomical bound during lift and release',{skip},async()=>{
  for(const id of ID){
    const w=await world(),bones={};
    w.fpv.avatarRoot.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]??=n;});
    const refs=['l','r'].map(s=>bones['palm'+s].quaternion.clone());
    let checked=0;
    const check=()=>{
      if(!['rise','held','lower','release'].includes(w.carry.phase))return;
      checked++;
      for(const [j,s] of ['l','r'].entries()){
        const angle=bones['palm'+s].quaternion.angleTo(refs[j])*180/Math.PI;
        assert.ok(angle<62,id+' '+w.carry.phase+' '+s+' wrist '+angle.toFixed(1));
      }
    };
    w.carry.start(id);until(w,'held',check);w.carry.down();until(w,'idle',check);
    assert.ok(checked>20);
  }
});
function onFloor(w,id){
  const d=w.brain.poses.find(p=>p.id===id);
  assert.ok(!w.brain.isPlaying(id),id+' still held');
  assert.ok(w.free(d),id+' off open floor at '+Math.round(d.x)+','+Math.round(d.y));
  assert.ok(Math.abs(dogAt(w,id).y)<.5,id+' left at height '+dogAt(w,id).y.toFixed(1));
  assert.ok(Math.abs(w.groups.get(id).rotation.z)<.01,'left tipped');
}
// Distance from each palm's contact point to the nearest point of her coat.
function gap(w,id){
  const T=w.T,v=new T.Vector3(),c=w.carry.contacts(),best={left:1e9,right:1e9};
  w.groups.get(id).updateMatrixWorld(true);
  w.groups.get(id).traverse(m=>{
    if(!m.isMesh||m.isInstancedMesh||!m.visible||!m.layers.mask)return;
    const p=m.geometry.attributes.position,index=m.geometry.index,n=index?index.count:p.count;
    const tri=new T.Triangle(),near=new T.Vector3();
    for(let i=0;i<n;i+=3){
      for(const [j,q] of [tri.a,tri.b,tri.c].entries())q.fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(m.matrixWorld);
      for(const side of ['left','right']){
        v.copy(c[side]);
        if(tri.a.distanceToSquared(v)>900)continue;
        const d=tri.closestPointToPoint(v,near).distanceTo(v);if(d<best[side])best[side]=d;
      }
    }
  });
  return best;
}

test('pick up, hold, walk, sit on the sofa with her and put her down: both dogs',{skip},async()=>{
  for(const id of ID){
    const w=await world(),last=dogAt(w,id).clone();
    let jump=0,dy=0,high=0;
    const watch=()=>{const p=dogAt(w,id);jump=Math.max(jump,p.distanceTo(last));dy=Math.max(dy,Math.abs(p.y-last.y));last.copy(p);};
    last.copy(dogAt(w,id));
    assert.equal(w.carry.start(id),null);
    until(w,'held',watch);run(w,1.5,watch);
    high=dogAt(w,id).y;
    assert.ok(high>85&&high<125,'held at his chest: '+high);
    for(const [side,g] of Object.entries(gap(w,id)))assert.ok(g<3,id+' held, '+side+' hand '+g.toFixed(1)+' cm off');
    // He walks a few steps with her.
    w.walk({x:w.owner.x-60,y:w.owner.y+40});run(w,1.2,watch);
    assert.equal(w.carry.phase,'held');
    assert.ok(Math.hypot(dogAt(w,id).x+CX-w.owner.x,dogAt(w,id).z+CY-w.owner.y)<50,'she comes with him');
    for(const g of Object.values(gap(w,id)))assert.ok(g<3,'walking, hand '+g.toFixed(1)+' cm off');
    run(w,1);
    last.copy(dogAt(w,id));
    assert.equal(w.carry.sit(),null);
    // Both hands stay on her all the way down and for as long as he sits.
    let frame=0;
    const onHer=()=>{watch();if(frame++%6)return;
      for(const [side,g] of Object.entries(gap(w,id)))assert.ok(g<4,id+' '+w.carry.phase+', '+side+' hand '+g.toFixed(1)+' cm off');};
    until(w,'lap',onHer);run(w,15,onHer);
    const lap=dogAt(w,id).y;
    assert.ok(lap>35&&lap<80,'on his lap: '+lap);
    assert.equal(w.carry.down(),null);
    until(w,'idle',watch);
    assert.ok(dy<9&&jump<14,id+' jumped '+jump.toFixed(1)+' ('+dy.toFixed(1)+' up)');
    run(w,.3);
    onFloor(w,id);
    assert.equal(w.gesture,null);
  }
});

test('cancel at five moments leaves her on open floor and him free',{skip},async()=>{
  for(const [moment,id] of [['walk','狗-1'],['kneel','狗-2'],['rise','狗-1'],['held','狗-2'],['lower','狗-1'],['lap','狗-2']]){
    const w=await world();
    assert.equal(w.carry.start(id),null);
    if(moment==='walk')run(w,.2);
    else if(moment==='lower'){until(w,'held');assert.equal(w.carry.down(),null);until(w,'lower');run(w,.5);}
    else if(moment==='lap'){until(w,'held');w.carry.sit();until(w,'lap');run(w,.5);}
    else{until(w,moment);run(w,.4);}
    w.carry.cancel();
    assert.equal(w.carry.active,false,moment);
    run(w,1);
    onFloor(w,id);
    assert.equal(w.gesture,null,moment);
  }
});

test('放下 while he is still on his way, and another command, both let her go',{skip},async()=>{
  const w=await world();
  w.carry.start('狗-1');run(w,.3);assert.equal(w.carry.down(),null);run(w,1);onFloor(w,'狗-1');
  w.carry.start('狗-1');until(w,'held');w.act({id:'coffee'});run(w,1);
  assert.equal(w.carry.active,false);onFloor(w,'狗-1');
  w.act(null);w.carry.start('狗-2');until(w,'held');w.brain.playMove('狗-2',{x:700,y:300});run(w,.1);
  assert.equal(w.carry.active,false,'the other command keeps her');
});

test('one dog at a time, and the tap card offers 抱起 or 放下',()=>{
  const dog={category:'dog'};
  assert.equal(cardActions(dog)[0][0],'抱起');
  assert.equal(cardActions(dog,{holding:true})[0][0],'放下');
});

// Follows one dog frame by frame: the largest step she takes, and the largest step up or down.
function follow(w,id){
  const last=dogAt(w,id).clone(),most={step:0,up:0};
  return {most,each(){const p=dogAt(w,id);most.step=Math.max(most.step,p.distanceTo(last));most.up=Math.max(most.up,Math.abs(p.y-last.y));last.copy(p);}};
}

test('a dog on a seat gets down first and does not jump back to it',{skip},async()=>{
  const w=await world(),id='狗-1';
  w.brain.requestSofa(id);
  const her=()=>w.brain.poses.find(p=>p.id===id);
  for(let i=0;i<1800&&!(her().elevation>20);i++)w.tick();
  assert.ok(her().elevation>20,'she got on the seat');
  run(w,1);
  const f=follow(w,id);
  assert.equal(w.carry.start(id),null);
  assert.equal(w.carry.phase,'getdown');
  until(w,'held',f.each);run(w,1,f.each);
  // Her own hop off the seat is about 10 cm a frame; going back up to it would be the whole 40.
  assert.ok(f.most.up<12&&f.most.step<14,'jumped '+f.most.step.toFixed(1)+' ('+f.most.up.toFixed(1)+' up)');
});

test('another command while he holds her: she comes down, she is not dropped a metre at once',{skip},async()=>{
  const w=await world(),id='狗-1';
  w.carry.start(id);until(w,'held');run(w,1);
  const f=follow(w,id);
  w.carry.cancel();
  const d=w.brain.poses.find(p=>p.id===id);
  w.brain.playMove(id,w.brain.playPoint({x:d.x-80,y:d.y}),90);
  run(w,1.5,f.each);
  assert.ok(f.most.up<14,'dropped '+f.most.up.toFixed(1)+' cm in one frame');
  assert.ok(Math.abs(dogAt(w,id).y)<.5,'left at height '+dogAt(w,id).y.toFixed(1));
});

test('picking one up at night leaves the other alone',{skip},async t=>{
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-25T23:00:00+08:00')});
  const w=await world();
  w.carry.start('狗-1');until(w,'held');run(w,3);
  assert.ok(!w.brain.isPlaying('狗-2'),'莎拉 was woken');
});

test('asked to pick her up while his own game is starting: the game ends and she is carried',{skip},async()=>{
  const w=await world(),id='狗-1';
  // His own throw, as it starts: on the way (nothing thrown yet), then both dogs in the game.
  let task=true,dropped=0;
  const play={game:{phase:'',stop(){if(this.phase)w.brain.playEnd();this.phase='';}},giveWay(){task=false;this.game.stop();}};
  w.fpv.dropOwnPlay=()=>{dropped++;};
  const carry=installCarry({T:w.T,host:{},groups:w.groups,cx:CX,cy:CY,fpv:w.fpv,play,brain:()=>w.brain,items:()=>model.furniture,free:w.free}).carry;
  play.game.phase='come';w.brain.playMove(id,w.brain.playPoint({x:800,y:300}),90);
  assert.equal(carry.start(id),null);
  assert.ok(dropped&&!task&&!play.game.phase,'his game gave way');
  for(let i=0;i<900&&carry.phase!=='held';i++){w.tick();if(task)play.game.stop();carry.tick(1/30);carry.render();}
  assert.equal(carry.phase,'held');
});

test('every carry phase releases both dogs on cancel and replacement, also with no frame in between',{skip},async()=>{
  const phases=['getdown','walk','face','kneel','abort','rise','held','toSofa','lap','standing','lower','release'];
  const actions=['cancel','replace'];
  for(const id of ID)for(const phase of phases)for(const action of actions){
    const w=await world();
    if(phase==='getdown'){
      w.brain.requestSofa(id);
      for(let i=0;i<1800&&!w.brain.poses.find(p=>p.id===id).sofa;i++)w.tick();
    }
    assert.equal(w.carry.start(id),null);
    if(phase==='abort'){until(w,'kneel');w.carry.down();}
    else if(phase==='toSofa'||phase==='lap'||phase==='standing'){
      until(w,'held');w.carry.sit();
      if(phase!=='toSofa')until(w,'lap');
      if(phase==='standing'){w.carry.down();until(w,'standing');}
    }else if(phase==='lower'||phase==='release'){
      until(w,'held');w.carry.down();until(w,phase);
    }else until(w,phase);
    if(action==='cancel')w.carry.cancel();
    if(action==='replace'){w.carry.cancel();assert.equal(w.carry.start(id),null,id+' at once '+phase);w.carry.cancel();}
    run(w,1);
    assert.equal(w.carry.active,false,id+' '+phase+' '+action);
    assert.ok(!w.brain.isPlaying(id),id+' still owned: '+phase+' '+action);
    const p=dogAt(w,id);
    assert.ok(p.y<.5||w.brain.poses.find(d=>d.id===id).sofa,id+' suspended: '+phase+' '+action+' '+p.y);
    assert.equal(w.carry.start(id),null,id+' retry '+phase+' '+action);
    w.carry.cancel();
  }
});

test('the lap requests a front view even while seated',{skip},async()=>{
  for(const id of ID)for(const crowded of [false,true]){   // the chair and the tree stand before the sofa
    const w=await world('daybed',crowded);w.carry.start(id);until(w,'held');w.carry.sit();until(w,'lap');run(w,1);
    const v=w.gesture.view,forward={x:Math.sin(w.owner.yaw),y:-Math.cos(w.owner.yaw)};
    assert.ok(v?.cut,'seated view takes over');
    const dot=(v.eye.x-w.owner.x)*forward.x+(v.eye.z-w.owner.y)*forward.y;
    assert.ok(dot>0,'camera behind the owner: '+dot);
    assert.equal(w.gesture.reaches.length,2,'both hands visible on her');
    w.carry.cancel();
  }
});

test('after sitting on the sofa and putting her down both dogs reach the window without crossing the folding chair',{skip},async()=>{
  const {createWindowTogether,PLACES}=await import('./window_together.js');
  const {windowGeometry,WINDOW_SPECS}=await import('./window_lean.js');
  const spec=WINDOW_SPECS['客廳臨街窗'],g=windowGeometry(model.openings.find(o=>o.name==='客廳臨街窗'),spec);
  const chair=model.furniture.find(f=>f.id==='客廳-3');
  function under(p,f){
    const a=f.angle||0,dx=p.x-f.x,dy=p.y-f.y;
    return Math.abs(dx*Math.cos(a)+dy*Math.sin(a))<f.w/2-2&&Math.abs(-dx*Math.sin(a)+dy*Math.cos(a))<f.d/2-2;
  }
  for(const id of ID){
    const w=await world();w.carry.start(id);until(w,'held');w.carry.sit();until(w,'lap');
    w.carry.down();until(w,'idle');run(w,1);
    const view=createWindowTogether({T:w.T,g,brain:()=>w.brain,groups:w.groups,cx:CX,cy:CY});
    assert.equal(view.begin(),true);assert.equal(view.count,2);
    for(let i=0;i<450;i++){
      w.tick();view.tick(1/30);view.update(1/30,{phase:'look'},{reaches:[]},w.owner);
      for(const p of w.brain.poses)assert.ok(!under(p,chair),p.id+' crossed folding chair');
    }
    for(const p of PLACES){
      const d=w.brain.poses.find(q=>q.id===p.id),to=g.plan(p.along,p.inset);
      assert.ok(Math.hypot(d.x-to.x,d.y-to.y)<12,p.id+' did not arrive');
      assert.equal(d.state,'sit');
    }
    view.end(true);
  }
});

test('after a long pause he still holds her',{skip},async()=>{
  for(const at of ['rise','held','lap']){
    const w=await world();w.carry.start(ID[0]);
    if(at==='lap'){until(w,'held');w.carry.sit();}
    until(w,at);const y=w.carry.at.y;
    w.carry.tick(3600);
    assert.equal(w.carry.active,true,at);
    assert.ok(Math.abs(w.carry.at.y-y)<12,at+' jumped '+(w.carry.at.y-y));
    run(w,3);assert.ok(['held','lap'].includes(w.carry.phase),at+' -> '+w.carry.phase);
  }
});

test('asked for again while she is held: that request ends too, and 放下 leaves nothing running',{skip},async()=>{
  const w=await world(),ticket=()=>({state:'running',progress(){},done(){this.state='done';},cancel(){this.state='cancel';}});
  const first=ticket(),second=ticket();
  w.carry.start('狗-1',{ticket:first});until(w,'held');
  assert.equal(w.carry.start('狗-1',{ticket:second}),null);
  assert.deepEqual([first.state,second.state],['done','done']);
  assert.equal(w.carry.phase,'held');
});

test('up from the sofa and away: she comes from his lap back into his arms',{skip},async()=>{
  for(const id of ID){
    const w=await world();
    w.carry.start(id);until(w,'held');w.carry.sit();until(w,'lap');run(w,2);
    const low=dogAt(w,id).y;
    w.fpv.releaseOwner();until(w,'held');run(w,1);
    assert.ok(dogAt(w,id).y>low+20,id+' still at his thighs: '+dogAt(w,id).y.toFixed(1));
    for(const g of Object.values(gap(w,id)))assert.ok(g<4,'hand '+g.toFixed(1)+' cm off');
  }
});

test('「不要抱」 while he is lifting her: the new command breaks it off, and 放下 lowers her from there',{skip},async()=>{
  for(const phase of ['walk','kneel','rise']){
    const w=await world();
    w.carry.start('狗-1');until(w,phase);run(w,.4);
    w.carry.cancel();                       // what every new typed or spoken command does first
    const before=dogAt(w,'狗-1').clone();
    assert.equal(w.carry.down(),null,phase);
    if(phase==='rise')assert.equal(w.carry.phase,'lower','he lowers her, she does not fall');
    w.tick(1/60);assert.ok(dogAt(w,'狗-1').distanceTo(before)<3,phase+': no jump');
    run(w,3);
    onFloor(w,'狗-1');
    assert.equal(w.carry.active,false,phase);
    run(w,1);assert.equal(w.carry.down(),'沒有抱著狗狗');
  }
});

test('held at chest height, set down without a slide, let go of without a flash to the floor',{skip},async()=>{
  for(const id of ID){
    const w=await world();
    w.carry.start(id);until(w,'held');run(w,1.5);
    assert.ok(dogAt(w,id).y>108,'her feet at '+dogAt(w,id).y);
    w.carry.down();
    let last=null,worst=0;
    for(let i=0;i<900&&w.carry.phase!=='idle';i++){
      const was=w.carry.phase;w.tick(1/60);const p=dogAt(w,id).clone();
      if(last&&(was==='lower'||was==='release'))worst=Math.max(worst,Math.hypot(p.x-last.x,p.z-last.z));
      last=p;
    }
    assert.ok(worst<2,'slides '+worst.toFixed(1)+' cm in one frame');
    w.carry.start(id);until(w,'held');run(w,.5);
    const high=dogAt(w,id).y;
    w.carry.cancel();w.carry.render();
    assert.ok(Math.abs(dogAt(w,id).y-high)<1,'drops '+(high-dogAt(w,id).y).toFixed(0)+' cm at once');
  }
});

test('her soft floor shadow stays on the floor while she is in his arms',{skip},async t=>{
  const {createIndoorLight}=await import('./indoor_light.js');
  const w=await world(),T=w.T,old=globalThis.document,canvas=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>canvas})};
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old;});
  const scene=new T.Scene(),renderer={shadowMap:{enabled:false,render(){}}};
  const light=createIndoorLight({T,scene,renderer,sun:new T.DirectionalLight(),hemisphere:new T.HemisphereLight(),M:model,cx:CX,cy:CY});
  const quad=scene.getObjectByName('Indoor foot contacts');
  const shadow=id=>{
    light.update({inside:true,furniture:true,day:1,items:[{id,category:'dog'}],groups:w.groups});
    const m=new T.Matrix4();quad.getMatrixAt(0,m);
    return {y:m.elements[13],wide:Math.hypot(m.elements[0],m.elements[2]),strength:-quad.geometry.getAttribute('contactProfile').getX(0)};
  };
  const id=ID[0],seen=[],see=()=>seen.push(shadow(id));
  const floor=shadow(id);
  assert.equal(floor.strength,1);
  w.carry.start(id);until(w,'held',see);run(w,1,see);
  const held=shadow(id);
  assert.ok(w.groups.get(id).position.y>60);
  assert.ok(Math.abs(held.y-floor.y)<1e-4&&held.strength<.7&&held.strength>.3&&held.wide>floor.wide);
  assert.equal(shadow(ID[1]).strength,1);
  w.carry.down();until(w,'idle',see);see();
  assert.ok(seen.every(q=>q.y-floor.y<1),'never in the air');
  for(let i=1;i<seen.length;i++)assert.ok(Math.abs(seen[i].strength-seen[i-1].strength)<.08,'no jump');
  assert.equal(seen.at(-1).strength,1);
  // Let go in a hurry, and later up on a seat: the shadow is under her there.
  w.carry.start(id);until(w,'held');w.carry.cancel();run(w,1);
  w.groups.get(id).position.y=40;
  assert.ok(Math.abs(shadow(id).y-floor.y-40)<1e-4);
});

// A dog put down beside furniture, him coming from further out. Deepest either of them gets into a footprint, cm.
async function beside(furnished,dog,from){
  const w=await world('daybed',false,furnished),token={},p=new w.T.Vector3();
  w.brain.playGo(ID[0],null,[],0,token);w.brain.playCarry(token,{...dog,heading:0});w.brain.playEnd(token);w.tick();
  Object.assign(w.owner,from,{yaw:Math.atan2(dog.x-from.x,from.y-dog.y)});
  const solid=model.furniture.filter(f=>['foldchair','lvtable','daybed'].includes(f.category));
  let deepest=0,frame=0,came=false;
  const see=()=>{
    came||=w.carry.phase==='come';
    if(!['kneel','rise','held','lower','release'].includes(w.carry.phase)||frame++%4)return;
    for(const root of [w.fpv.avatarRoot,w.groups.get(ID[0])])root.traverseVisible(o=>{
      if(!o.isMesh)return;
      for(let i=0;i<o.geometry.attributes.position.count;i+=17){
        o.getVertexPosition(i,p);p.applyMatrix4(o.matrixWorld);
        for(const f of solid){
          const c=Math.cos(f.angle||0),s=Math.sin(f.angle||0),x=p.x+CX-f.x,y=p.z+CY-f.y;
          if(p.y<f.h)deepest=Math.max(deepest,Math.min(f.w/2-Math.abs(x*c+y*s),f.d/2-Math.abs(y*c-x*s)));
        }
      }
    });
  };
  w.carry.start(ID[0]);until(w,'held',see);run(w,1,see);w.carry.down();until(w,'idle',see);
  return {deepest,came};
}

test('beside the chair, table and daybed neither of them goes into the furniture',{skip},async()=>{
  const places=[[{x:820,y:260},{x:820,y:330}],[{x:780,y:260},{x:720,y:290}],[{x:780,y:180},{x:720,y:150}],[{x:740,y:220},{x:790,y:270}],[{x:900,y:280},{x:900,y:350}]];
  assert.ok((await beside(false,...places[0])).deepest>5,'without the footprints he reaches into it');
  let walked=0;
  for(const [dog,from] of places){
    const got=await beside(true,dog,from);walked+=got.came;
    assert.ok(got.deepest<=1,JSON.stringify([dog,got]));
  }
  assert.ok(walked,'with no side clear she comes a few steps first');
  const [chair]=model.furniture.filter(f=>f.id==='客廳-3');
  assert.ok(kneelClear({x:500,y:500},0,[chair]));
  assert.ok(!kneelClear({x:chair.x,y:chair.y+80},0,[chair]));
  assert.ok(kneelClear({x:chair.x,y:chair.y+80},Math.PI,[chair]));
});

test('while she is walking to a clear place: 放下 or another command ends it, and a late dog is picked up where she is',{skip},async()=>{
  async function coming(){
    const w=await world('daybed',false,true),token={};
    w.brain.playGo(ID[0],null,[],0,token);w.brain.playCarry(token,{x:820,y:260,heading:0});w.brain.playEnd(token);w.tick();
    Object.assign(w.owner,{x:820,y:330});w.carry.start(ID[0]);
    assert.equal(w.carry.phase,'come');run(w,.3);
    return w;
  }
  for(const end of [w=>w.carry.down(),w=>w.carry.cancel()]){
    const w=await coming();end(w);
    assert.equal(w.carry.phase,'idle');assert.equal(w.gesture,null);
    run(w,1);assert.equal(dogAt(w,ID[0]).y,0);
  }
  const late=await coming(),move=late.brain.playMove;
  late.carry.cancel();
  late.brain.playMove=(id,p,speed,token)=>move(id,p,1,token);   // she dawdles
  late.carry.start(ID[0]);assert.equal(late.carry.phase,'come');
  run(late,3.8);assert.equal(late.carry.phase,'come');
  until(late,'held');
});

test('standing from the lap keeps the dog in his arms',{skip},async()=>{
 const w=await world();
 w.carry.start(ID[0]);until(w,'held');
 assert.equal(w.carry.sit(),null);until(w,'lap');
 assert.ok(w.carry.stand(),'stand is handled by the carry');
 until(w,'held');
 assert.equal(w.carry.dog,ID[0]);
});

test('resume with a lap dog reacquires the hands without a jump',{skip},async()=>{
 const w=await world(),bones={};
 w.fpv.avatarRoot.traverse(n=>{if(n.isBone)bones[n.name.toLowerCase()]??=n;});
 w.carry.start(ID[1]);until(w,'held');w.carry.sit();until(w,'lap');
 run(w,2);w.tick(.1);
 const palms=()=>['palml','palmr'].map(n=>bones[n].getWorldPosition(new w.T.Vector3()));
 let prev=palms(),peak=0;
 for(let i=0;i<30;i++){w.tick(1/60);const next=palms();peak=Math.max(peak,...next.map((p,j)=>p.distanceTo(prev[j])));prev=next;}
 assert.ok(peak<=8,'resume palm step '+peak.toFixed(1));
});

test('a pickup leaves TV before waiting for the avatar',{skip},async()=>{
 const {T}=await assets();let released=0;
 const fpv={active:true,seated:true,ownerActivity:{id:'tv'},releaseOwner(){released++;}};
 const controller=installCarry({T,host:{},fpv,groups:new Map(),brain:()=>null});
 const ticket=controller.run('hold',0);
 assert.equal(released,1);
 ticket.cancel();
});

test('an interrupted rise lowers from the current lift fraction, all the way to the floor', {skip}, async()=>{
  for(const frames of [5,10,30,55]){
    const w=await world();w.carry.start(ID[0]);until(w,'rise');
    for(let i=0;i<frames;i++)w.tick(1/60);
    assert.equal(w.carry.down(),null);
    assert.equal(w.carry.phase,'lower','reverse the lift immediately');
    let previous=dogAt(w,ID[0]).clone(),most=0;
    for(let i=0;i<360&&w.carry.phase!=='idle';i++){
      w.tick(1/60);const next=dogAt(w,ID[0]).clone();
      most=Math.max(most,next.distanceTo(previous));previous=next;
    }
    assert.equal(w.carry.phase,'idle');
    assert.ok(most<5,`put down ${frames} frames into the lift: she jumps ${most.toFixed(1)} cm`);
  }
});

test('a held dog gets an occasional glance and a quiet interval looking ahead',{skip},async()=>{
  const w=await world();w.carry.start(ID[0]);until(w,'held');
  let lo=1,hi=0;
  for(let i=0;i<8*60;i++){
    w.tick(1/60);
    const k=w.gesture?.gazeWeight??0;lo=Math.min(lo,k);hi=Math.max(hi,k);
  }
  assert.ok(lo<.35&&hi>.85,'gaze range '+lo+'–'+hi);
});

test('turning to put her down eases the body around with her',{skip},async()=>{
  const w=await world();w.carry.start(ID[0]);until(w,'held');
  const turn=w.gesture.turn,dt=1/60;
  let last=turn(w.owner.yaw,dt),target=last+1.2,max=0;
  for(let i=0;i<90;i++){
    const next=turn(target,dt);
    max=Math.max(max,Math.abs(Math.atan2(Math.sin(next-last),Math.cos(next-last)))/dt);last=next;
  }
  assert.ok(max<=1.65,'turn rate '+max.toFixed(2)+' rad/s');
  assert.ok(Math.abs(last-target)<.02,'turn did not finish');
});

test('put down where the floor before him is taken: he turns with her first, then lowers her in front of him',{skip},async()=>{
  let far=0;const seen=[];
  for(const at of [{x:760,y:250},{x:570,y:420},{x:880,y:400}])for(let q=0;q<8&&far<3;q++){
    const w=await world('daybed',false,true);w.carry.start(ID[0]);until(w,'held');
    Object.assign(w.owner,at,{yaw:q*Math.PI/4});run(w,3);
    if(w.carry.phase!=='held')continue;
    const asked=w.owner.yaw;w.carry.down();
    let previous=dogAt(w,ID[0]).clone(),most=0;
    for(let i=0;i<900&&w.carry.phase!=='release';i++){w.tick(1/60);const n=dogAt(w,ID[0]);most=Math.max(most,n.distanceTo(previous));previous=n.clone();}
    if(w.carry.phase!=='release')continue;
    const wrap=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
    if(wrap(w.owner.yaw-asked)<2){seen.push(wrap(w.owner.yaw-asked).toFixed(1));continue;}
    far++;
    const d=dogAt(w,ID[0]),x=d.x+CX-w.owner.x,y=d.z+CY-w.owner.y,f={x:Math.sin(w.owner.yaw),y:-Math.cos(w.owner.yaw)};
    const shown=w.gesture.turn(w.owner.yaw,1e-6);
    assert.ok(wrap(shown-w.owner.yaw)<.1,'his body faces her: '+wrap(shown-w.owner.yaw).toFixed(2));
    assert.ok(Math.abs(x*f.y-y*f.x)<4&&x*f.x+y*f.y>20,'she is in front of him');
    assert.ok(most<5,'largest step '+most.toFixed(1));
  }
  assert.ok(far>=2,'far turns met: '+far+' '+seen);
});
