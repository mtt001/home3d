import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createCarry,installCarry} from './dog_carry.js';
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
async function world(seats='daybed',crowded=false){
  const {T,avatar,glb}=await assets();
  avatar.setOutfit('day');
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
  const carry=createCarry({T,fpv,brain:()=>brain,groups,cx:CX,cy:CY,free:p=>free(p)&&!(crowded&&Math.hypot(p.x-owner.x,p.y-owner.y)>90),sofa:()=>model.furniture.find(f=>f.category===seats)});
  let walked=0,measure=false,carryMs=0,measured=0;
  const tick=(dt=1/30)=>{
    brain.update(dt);
    for(const p of brain.poses){rigs.get(p.id).update(dt,{...p});groups.get(p.id).position.set(p.x-CX,p.elevation||0,p.y-CY);}
    let start=measure?performance.now():0;
    carry.tick(dt);
    if(measure)carryMs+=performance.now()-start;
    walking=false;
    if(goal){
      const dx=goal.x-owner.x,dy=goal.y-owner.y,n=Math.hypot(dx,dy);
      if(n<100*dt){Object.assign(owner,goal);goal=null;if(sitting){seated=true;owner.yaw=sitting.yaw;}}
      else{owner.x+=dx/n*100*dt;owner.y+=dy/n*100*dt;owner.yaw=Math.atan2(dx,-dy);walked+=100*dt;walking=true;}
    }
    avatar.update({x:owner.x-CX,y:seated?sitting.seatOffset+40:0,seatOffset:seated?sitting.seatOffset:0,z:owner.y-CY,yaw:gesture?.turn?.(owner.yaw,dt)??owner.yaw,visible:true,dt,dogs:[],play:gesture,walking,walkDistance:walked,seated});
    start=measure?performance.now():0;
    carry.render();
    if(measure){carryMs+=performance.now()-start;measured++;}
  };
  tick();
  return {T,carry,brain,owner,tick,groups,fpv,free,outfit:name=>avatar.setOutfit(name),get gesture(){return gesture;},get seated(){return seated;},
    measureCarry(){measure=true;carryMs=measured=0;},carryCost(){measure=false;return {msPerFrame:carryMs/measured,frames:measured};},
    walk(p){goal={...p};},act(a){activity=a;}};
}
const until=(w,phase,each)=>{for(let i=0;i<900&&w.carry.phase!==phase;i++){w.tick();each?.();}assert.equal(w.carry.phase,phase);};
const run=(w,s,each)=>{for(let i=0;i<s*30;i++){w.tick();each?.();}};
const dogAt=(w,id)=>w.groups.get(id).position;

test('repeated render and consecutive carries do not accumulate joint offsets',{skip},async()=>{
  const w=await world();
  for(const id of ID){
    w.carry.start(id);until(w,'held');
    const root=w.groups.get(id),body=root.getObjectByName('body'),hip=root.getObjectByName('front-near-hip');
    const a=[body.rotation.z,body.position.x,body.position.y,hip.rotation.z,hip.position.y,hip.position.z];
    w.carry.render();w.carry.render();
    const b=[body.rotation.z,body.position.x,body.position.y,hip.rotation.z,hip.position.y,hip.position.z];
    a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-8,'repeat render '+i));
    w.carry.cancel();run(w,1);
    assert.ok(Math.abs(body.rotation.z)<.2,'body released');
    onFloor(w,id);
  }
});

test('carry uses inward support and height-aware attention through repeated putdown requests',{skip},async()=>{
  for(const id of ID){
    const w=await world();
    for(let cycle=0;cycle<2;cycle++){
      assert.equal(w.carry.start(id),null);
      until(w,'held');
      const g=w.gesture, p=dogAt(w,id);
      assert.equal(g.reaches.length,2);
      assert.ok(g.reaches.every(r=>r.style==='carry'&&r.weight===1));
      const head=w.groups.get(id).getObjectByName('head').getWorldPosition(new w.T.Vector3());
      assert.ok(Math.abs(g.look.height-head.y)<.01,'attention follows the raised head');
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

test('cradle folds the front paws and haunches for both dogs and releases them',{skip},async()=>{
  for(const id of ID){
    const w=await world();
    w.carry.start(id);until(w,'held');w.measureCarry();run(w,1);
    console.log(id,'carry tick + render cost',w.carryCost());
    const root=w.groups.get(id);
    const hips=['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip'].map(n=>root.getObjectByName(n).rotation.z);
    const T=w.T,shoulders=['upperarml','upperarmr'].map(n=>{
      let bone;w.fpv.avatarRoot.traverse(b=>{if(b.isBone&&b.name.toLowerCase()===n)bone??=b;});
      return bone.getWorldPosition(new T.Vector3());
    });
    const shoulder=shoulders[0].lerp(shoulders[1],.5);
    const center=root.localToWorld(new T.Vector3(0,21,0));
    const shirt=w.fpv.avatarRoot.getObjectByName('outfit-baked');
    w.fpv.avatarRoot.updateMatrixWorld(true);root.updateMatrixWorld(true);
    const points=[],v=new T.Vector3(),q=new T.Vector3();
    for(let i=0;i<shirt.geometry.attributes.position.count;i+=24){
      shirt.getVertexPosition(i,v);v.applyMatrix4(shirt.matrixWorld);
      if(v.distanceTo(center)<45)points.push(v.clone());
    }
    let clearance=Infinity;
    root.getObjectByName('sculpt-body')?.traverse(m=>{
      if(!m.isMesh)return;
      const p=m.geometry.attributes.position;
      for(let i=0;i<p.count;i+=24){
        q.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
        for(const x of points)clearance=Math.min(clearance,q.distanceTo(x));
      }
    });
    console.log(id,'hip pitch rad',hips,'center to shoulder cm',center.distanceTo(shoulder),
      'sampled coat/shirt surface distance cm',clearance);
    assert.ok(Number.isFinite(clearance),'sampled coat and shirt surfaces');
    assert.ok(hips[0]>.5&&hips[0]<.7&&hips[1]>.5&&hips[1]<.7&&hips[2]>.7&&hips[3]>.7,'supported folded pose');
    const torso=root.getObjectByName('sculpt-body').children[0],tp=torso.geometry.attributes.position;
    const samples=[];
    for(let i=0;i<tp.count;i+=8)samples.push(new T.Vector3().fromBufferAttribute(tp,i).applyMatrix4(torso.matrixWorld));
    for(const name of ['front-near-hip','front-far-hip','rear-near-hip','rear-far-hip']){
      const leg=root.getObjectByName('sculpt-'+name).children[0],lp=leg.geometry.attributes.position,v=new T.Vector3();
      let nearest=Infinity;
      for(let i=0;i<lp.count;i+=8){
        v.fromBufferAttribute(lp,i).applyMatrix4(leg.matrixWorld);
        for(const q of samples)nearest=Math.min(nearest,v.distanceToSquared(q));
      }
      assert.ok(Math.sqrt(nearest)<2,name+' detached '+Math.sqrt(nearest));
    }
    w.carry.down();until(w,'idle');run(w,.3);
    assert.ok(Math.abs(root.getObjectByName('front-near-hip').rotation.z-hips[0])>.25,'front leg unfolds');
  }
});

test('cradle angle and signed sampled coat clearance at different approaches',{skip},async()=>{
  for(const id of ID)for(const [x,y,yaw,outfit] of [[760,330,0,'day'],[795,275,1.2,'sport'],[323,-66,-1.5,'sleep']]){
    const w=await world();w.outfit(outfit);Object.assign(w.owner,{x,y,yaw});
    assert.equal(w.carry.start(id),null);until(w,'held');
    const root=w.groups.get(id),T=w.T;
    const tilt=root.getObjectByName('body').rotation.z;
    assert.ok(tilt>=20*Math.PI/180&&tilt<=30*Math.PI/180,'head raised');
    w.fpv.avatarRoot.updateMatrixWorld(true);root.updateMatrixWorld(true);
    const shirt=w.fpv.avatarRoot.getObjectByName('outfit-baked'),geo=shirt.geometry,idx=geo.index;
    const tris=[],n=idx?idx.count:geo.attributes.position.count;
    for(let i=0;i+2<n;i+=3){
      const tri=new T.Triangle();
      for(const [j,v] of [tri.a,tri.b,tri.c].entries()){
        shirt.getVertexPosition(idx?idx.getX(i+j):i+j,v);v.applyMatrix4(shirt.matrixWorld);
      }
      const normal=tri.getNormal(new T.Vector3());
      if(normal.lengthSq()){
        const weights=shirt.geometry.attributes.skinWeight,indices=shirt.geometry.attributes.skinIndex,score={arm:0,torso:0};
        if(weights&&indices&&shirt.skeleton)for(let j=0;j<3;j++){
          const vi=idx?idx.getX(i+j):i+j;
          for(let k=0;k<4;k++){
            const bone=shirt.skeleton.bones[indices.getComponent(vi,k)];
            score[/arm|fore|hand|palm|clavicle/i.test(bone?.name||'')?'arm':'torso']+=weights.getComponent(vi,k);
          }
        }
        tris.push({tri,normal,region:score.arm>score.torso?'arm':'torso'});
      }
    }
    let signed=Infinity;const regions={arm:Infinity,torso:Infinity};
    const v=new T.Vector3(),q=new T.Vector3(),d=new T.Vector3();
    root.getObjectByName('sculpt-body').traverse(m=>{
      if(!m.isMesh)return;
      const pos=m.geometry.attributes.position;
      for(let i=0;i<pos.count;i+=96){
        v.fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld);
        let best=Infinity,side=0,region;
        for(const {tri,normal,region:r} of tris){
          tri.closestPointToPoint(v,q);
          const dist=q.distanceToSquared(v);
          if(dist<best){best=dist;side=d.subVectors(v,q).dot(normal);region=r;}
        }
        signed=Math.min(signed,Math.sign(side)*Math.sqrt(best));
        regions[region]=Math.min(regions[region],Math.sign(side)*Math.sqrt(best));
      }
    });
    console.log(id,x,y,'sampled signed shirt clearance cm',signed.toFixed(2),regions);
    assert.ok(regions.torso>1,'solid torso clearance '+regions.torso.toFixed(2)+' cm');
    assert.ok(regions.arm>-.75,'coat compression at sleeve '+regions.arm.toFixed(2)+' cm');
    w.carry.sit();until(w,'lap');run(w,1);w.fpv.releaseOwner();until(w,'held');
    w.carry.down();until(w,'idle');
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
    const heldGap=gap(w,id);
    console.log(id,'held contact cm',heldGap);
    for(const [side,g] of Object.entries(heldGap))assert.ok(g<3,id+' held, '+side+' hand '+g.toFixed(1)+' cm off');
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

test('「不要抱」 while he is lifting her: the new command breaks it off, then 放下 is already done',{skip},async()=>{
  for(const phase of ['walk','kneel','rise']){
    const w=await world();
    w.carry.start('狗-1');until(w,phase);run(w,.4);
    w.carry.cancel();                       // what every new typed or spoken command does first
    assert.equal(w.carry.down(),null,phase);
    run(w,1);
    onFloor(w,'狗-1');
    assert.equal(w.carry.active,false,phase);
    run(w,1);assert.equal(w.carry.down(),'沒有抱著狗狗');
  }
});
