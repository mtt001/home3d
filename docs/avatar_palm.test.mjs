// Sample finger direction relative to the actual palm, not an authored pose.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createExercise,FITNESS} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const skip=!(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const spread=values=>Math.max(...values)-Math.min(...values);
const stepChange=values=>Math.max(...values.slice(1).map((n,i)=>Math.abs(n-values[i])));
async function probes() {
  const {avatar,bone,THREE:T}=await load();
  const aim=node=>new T.Vector3(0,1,0).applyQuaternion(node.getWorldQuaternion(new T.Quaternion()));
  const readers=['l','r'].map(side=>{
    const wrist=bone('palm'+side), finger=bone('fseg-'+side+'-1-c');
    return ()=>aim(wrist).angleTo(aim(finger))*180/Math.PI;
  });
  avatar.hide();
  return (dt,t,extra)=>{
    avatar.update({visible:true,dt,time:t,x:0,z:0,yaw:0,...extra});
    return readers.map(read=>read());
  };
}

test('jogging has a loose, alternating hand shape and blends into rest without a one-frame release', {skip},async t=>{
  for(const hz of [30,60,120]){
    const sample=await probes(),dt=1/hz;
    const coach=createExercise({routine:FITNESS,coached:true});
    coach.start();assert.ok(coach.goTo('jog-set'));
    const a=[],b=[],exit=[];
    for(let f=-hz;f<hz*5;f++){
      if(f===hz*3)coach.stop();
      const state=coach.update(dt);
      const [l,r]=sample(dt,(f+hz)*dt,{exercise:state.active?state:null});
      if(f>=0 && f<hz*3){a.push(l);b.push(r)}
      if(f>=2*hz)exit.push(l);
    }
    for(const hand of [a,b]){
      assert.ok(Math.min(...hand)>93 && Math.max(...hand)<146,'loose fingers around the palm');
      assert.ok(spread(hand)>8 && spread(hand)<30,'subtle changes of tension');
    }
    const sums=a.map((n,i)=>n+b[i]);
    assert.ok(spread(sums)<1,'opposite arm swing');
    assert.ok(stepChange(exit)*hz<500,'no reopening on the last frame');
    assert.ok(exit.at(-1)>35 && exit.at(-1)<50,'back at natural rest '+exit.at(-1).toFixed(1));   // 12/24: a looser curl, no hook
    t.diagnostic(hz+' Hz, peak change '+stepChange(exit).toFixed(2)+'°');
  }
});

test('a hand on a leash keeps its grip while the free fingers move with the walking arm', {skip},async()=>{
  const sample=await probes(),held=[],free=[];
  for(let f=0;f<185;f++){
    const [l,r]=sample(1/60,f/60,{walking:true,z:-2*f,walkDistance:2*f,holdLeash:[1,0]});
    if(f>59){held.push(l);free.push(r)}
  }
  assert.ok(spread(held)<.1,'handle must stay secure');
  assert.ok(spread(free)>6&&spread(free)<19,'free grip should relax');
  assert.ok(stepChange(free)<1.6);
});

test('pausing freezes the hands and switching to pushups opens both support palms', {skip},async()=>{
  const sample=await probes(),dt=1/60;
  const coach=createExercise({routine:FITNESS,coached:true});coach.start();
  assert.ok(coach.goTo('jog-set'));
  const frame=i=>sample(dt,i*dt,{exercise:coach.update(dt)});
  for(let i=0;i<83;i++)frame(i);
  assert.ok(coach.coach('pause'));
  const held=[];
  for(let i=83;i<123;i++)held.push(frame(i)[0]);
  assert.ok(spread(held)<.05);
  assert.ok(coach.coach('pause'));
  assert.ok(coach.goTo('fitness-set'));
  assert.ok(coach.goTo('pushup'));
  const support=[];
  for(let i=123;i<423;i++){
    const curls=frame(i);
    if(coach.state.pose.hands.every(hand=>hand.floor>=.999))support.push(...curls);
  }
  assert.ok(support.length>50);
  assert.ok(support.every(a=>a<28),'palms stay open for floor support');
});

test('jog faces relaxed palms inwards, tucks each thumb and gives control back on stop', {skip},async()=>{
  const {avatar,bone,THREE:T}=await load(), mesh=avatar.root.getObjectByName('outfit-baked');
  const coach=createExercise({routine:FITNESS,coached:true});
  const probe=['l','r'].map((s,i)=>{
    const palm=bone('palm'+s), thumb=bone('thumb1'+s), rest=thumb.position.clone();
    const part=name=>mesh.userData.parts.find(p=>p.name==='outfit-'+name);
    const nail=part('nail-'+s+'-thumb'), sleeve=part('continuous-sleeve-'+s), hand=part('smooth-hand-'+s);
    const v=new T.Vector3(),normal=new T.Vector3(),q=new T.Quaternion(),mx=new T.Matrix4();
    const pt=(n,out)=>mesh.getVertexPosition(n,out).applyMatrix4(mx);
    return (inStride,stopped)=>{
      palm.getWorldQuaternion(q);
      mx.copy(palm.matrixWorld).invert().multiply(mesh.matrixWorld);
      if (inStride) {
        assert.ok(normal.set(0,0,-1).applyQuaternion(q).x*(i?-1:1)>.93,'socket facing in');
        const center=new T.Vector3();
        for(let j=0;j<nail.vertexCount;j++)center.add(pt(nail.vertexStart+j,v));
        center.multiplyScalar(1/nail.vertexCount);
        assert.ok(center.z<-.042 && center.z>-.10 && Math.abs(center.x)<.11,'thumb resting toward index');
      }
      // Independently skinned surfaces should meet even mid-transition.
      for(let j=0;j<18;j++) {
        const a=pt(sleeve.vertexStart+sleeve.vertexCount-18+j,v);
        const b=pt(hand.vertexStart+j,normal);
        assert.ok(a.distanceTo(b)<1e-5,'hole between palm and forearm');
      }
      if (stopped) assert.ok(thumb.position.distanceTo(rest)<1e-6,'unmodified bind position on exit');
    };
  });
  coach.start();assert.ok(coach.goTo('jog-set'));
  for(let frame=0;frame<180;frame++){
    if(frame===128)coach.stop();
    const state=coach.update(1/60);
    avatar.update({x:0,z:0,time:frame/60,visible:true,yaw:0,dt:1/60,exercise:state.active?state:null});
    avatar.root.updateMatrixWorld(true);
    for (const read of probe)read(frame>=65&&frame<128,frame===179);
  }
});

test('the forearm taper stays above the floor from push-up entry through the final rep', {skip},async()=>{
  const {avatar,THREE:T}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
  const sides=['l','r'].map(side=>mesh.userData.parts.find(p=>p.name==='outfit-continuous-sleeve-'+side));
  const coach=createExercise({routine:FITNESS}),v=new T.Vector3();
  coach.start();assert.ok(coach.goTo('pushup'));
  let supported=0;
  for(let f=0;f<60*40;f++){
    const state=coach.update(1/60);
    if(!state.active || (!state.preparing && state.move!=='pushup'))break;
    avatar.update({x:0,z:0,time:f/60,visible:true,yaw:0,dt:1/60,exercise:state});
    avatar.root.updateMatrixWorld(true);
    const loaded=state.pose.hands.every(h=>h.floor>=.999);
    if(loaded)supported++;
    for(const s of sides){
      let y=Infinity;
      for(let i=s.vertexStart+s.vertexCount-6*18;i<s.vertexStart+s.vertexCount;i++)
        y=Math.min(y,mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y);
      assert.ok(y>=-.01 && (!loaded || y<.55),s.name+' support at '+y+' cm on frame '+f);
    }
  }
  assert.ok(supported>600);
});

test('a hand bent back on the floor keeps the wrist open: no ring closes to a point', {skip},async()=>{
  const {avatar,THREE:T}=await load(),mesh=avatar.root.getObjectByName('outfit-baked');
  const sleeves=['l','r'].map(side=>mesh.userData.parts.find(p=>p.name==='outfit-continuous-sleeve-'+side));
  const p=new T.Vector3();
  // How thick each of the last forearm rings is at its thinnest, in centimetres.
  const rings=()=>sleeves.map(part=>{
    const out=[],count=part.vertexCount/18;
    for(let r=count-9;r<count;r++){
      const at=Array.from({length:18},(_,j)=>mesh.localToWorld(mesh.getVertexPosition(part.vertexStart+r*18+j,p).clone()));
      let width=Infinity;for(let j=0;j<9;j++)width=Math.min(width,at[j].distanceTo(at[j+9]));
      out.push(width);
    }
    return out;
  });
  const coach=createExercise({routine:FITNESS});
  for(let f=0;f<180;f++)avatar.update({x:0,z:0,time:f/60,visible:true,yaw:0,dt:1/60,exercise:null});   // upright, whatever came before
  avatar.root.updateMatrixWorld(true);const rest=rings();
  coach.start();assert.ok(coach.goTo('pushup'));
  let least=1,floor=0;
  for(let f=0;f<60*12;f++){
    const state=coach.update(1/60);
    avatar.update({x:0,z:0,time:f/60,visible:true,yaw:0,dt:1/60,exercise:state});
    if(!state.pose?.hands.every(h=>h.floor===1)||f%5)continue;
    floor++;avatar.root.updateMatrixWorld(true);
    rings().forEach((side,i)=>side.forEach((r,k)=>{least=Math.min(least,r/rest[i][k]);}));
  }
  assert.ok(floor>20);
  assert.ok(least>.85,'wrist keeps only '+least.toFixed(2)+' of its width');
});
