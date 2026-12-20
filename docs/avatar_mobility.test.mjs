import test from 'node:test';
import assert from 'node:assert/strict';
import {createExercise,FITNESS,STRETCH,MOBILITY,makePose,movePose,standPose,footU} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';
const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
const at=(id,t)=>movePose(makePose(),MOBILITY.find(m=>m.id===id),t);
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' expected near '+b);
const timeStep=1/60;

test('new stretch block has its own countdown, side labels, transitions and loop',()=>{
 const ex=createExercise({routine:FITNESS,coached:true});
 ex.start();assert.ok(ex.goTo('stretch-set'));
 assert.equal(ex.routine,STRETCH);
 assert.equal(STRETCH.length,6);
 assert.equal(ex.update(timeStep).series,'stretch');
 assert.ok(ex.goTo('mobility-set'));
 const stages=[], sides=new Set();
 for(let i=0;i<120*60;i++){
   const s=ex.update(timeStep);
   assert.equal(s.program,'stretch');
   assert.equal(s.series,'mobility');
   if(stages.at(-1)!==s.move)stages.push(s.move);
   assert.ok(s.tip);
   if(s.direction)sides.add(s.move+s.direction);
   if(s.move==='triceps'&&s.seconds>4&&s.seconds<5)assert.equal(s.count,12);
 }
 assert.equal(ex.state.loops,1);
 assert.deepEqual(stages,['upperBack','triceps','adductor','hipFront','upperBack']);
 assert.equal(sides.size,6);
 assert.ok(ex.goTo('stretch-set'));assert.equal(ex.update(timeStep).series,'stretch');
 assert.ok(ex.goTo('jog-set'));assert.equal(ex.update(timeStep).series,null);
 ex.stop();for(let n=0;n<140;n++)ex.update(timeStep);
 ex.start();assert.equal(ex.update(timeStep).program,'fitness');
});
test('both arms release between sides; the active hand passes behind the crown and the other above',()=>{
 for(const i of [0,1]){
   const p=at('triceps',i*16+5);
   assert.ok(p.hands[i].f<0&&p.hands[i].u>=140);
   assert.ok(p.hands[1-i].u>160&&p.hands[1-i].s*(i?-1:1)>0);
   const q=at('triceps',i*16+1.6);
   assert.ok(q.hands.every(h=>h.u>182));
 }
 for(const m of MOBILITY.filter(m=>m.paired)){
   const p=at(m.id,m.seconds/2), stand=standPose();
   for(const key of ['pu','pf','shift','overhead','armArc']) near(p[key],stand[key]);
   for(let i=0;i<2;i++){
     for(const k of ['s','u','f'])near(p.hands[i][k],stand.hands[i][k]);
     for(const k of ['s','f','toe'])near(p.feet[i][k],stand.feet[i][k]);
   }
 }
});
test('widen in two steps, descend between planted shoes and keep the trailing toe fixed in hip extension',()=>{
 for(let side=0;side<2;side++){
   const time=side*16;
   const p=at('adductor',time+6);
   assert.ok(p.shift*p.feet[side].s<0);
   assert.ok(p.feet.every(f=>Math.abs(f.s)>35&&f.u<=footU(f.toe)));
   const start=at('hipFront',time);
   for(let frame=0;frame<16*60;frame++){
     const t=time+frame/60;
     for(const id of ['hipFront','adductor']){
       const p=at(id,t);
       assert.ok(p.feet.some(f=>f.u<=footU(f.toe)+1e-4));
       assert.ok(p.feet.every(f=>Math.abs(f.s)<=42&&f.f<80));
     }
     const f=at('hipFront',t).feet[side];
     near(f.f+19*Math.cos(f.toe)-6.3*Math.sin(f.toe),start.feet[side].f+19);
     near(f.u,footU(f.toe));
   }
 }
});
test('interrupting or retapping during a triceps hold unwinds above the head before bringing the arms down',()=>{
 for(const coached of [true,false])for(const dest of ['squat','pushup','stop','jog-set']){
   const ex=createExercise({routine:FITNESS,coached});
   ex.start();ex.goTo('mobility-set');ex.goTo('triceps');
   for(let j=0;j<350;j++)ex.update(timeStep);
   const go=()=>{
     if(dest==='stop')return ex.stop();
     if(dest==='squat'||dest==='pushup')ex.goTo('fitness-set');
     if(dest!=='jog-set'||ex.state.program!=='jog')assert.ok(ex.goTo(dest));
   };
   go();let last=ex.snapshot().hands.map(h=>({...h})),cleared=false;
   for(let j=0;j<190;j++){
    if(j===29&&dest!=='stop')go();
    const s=ex.update(timeStep);
    if(s.pose.hands.every(h=>h.u>181))cleared=true;
    if(!cleared)assert.ok(s.pose.hands[0].u>139);
    if(!s.pose.armArc&&cleared)break;
    for(let i=0;i<2;i++){
     const h=s.pose.hands[i],g=last[i];
     assert.ok(Math.hypot(h.s-g.s,h.u-g.u,h.f-g.f)<4,dest);
     Object.assign(g,h);
    }
   }
   assert.ok(cleared);
   for(let i=0;i<480;i++)ex.update(timeStep);
   assert.equal(ex.state.pose.overhead,0);
   if(dest==='stop')assert.ok(!ex.running);
 }
});

test('loaded avatar plants the support foot and guides the raised arms smoothly on both sides', {skip}, async t=>{
 const {avatar,THREE,bone}=await load();
 const joints=['l','r'].map(s=>['foot','lowerleg','upperleg','palm','lowerarm','upperarm'].map(n=>bone(n+s)));
 const yaw=-.93,dt=1/30,base=new THREE.Vector3(81,0,-113);
 const F=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
 const X=new THREE.Vector3(-F.z,0,F.x);
 const pose=makePose();
 const pos=b=>b.getWorldPosition(new THREE.Vector3());
 const rotation=b=>b.getWorldQuaternion(new THREE.Quaternion());
 const angle=(a,b,c)=>a.clone().sub(b).angleTo(c.clone().sub(b))*180/Math.PI;
 let drift=0,turn=0,reach=0,straight=180,loadKnee=0,clearance=Infinity;
 let lateral=0,high=0,low=Infinity,wristBend=0,freeTilt=0;
 for(const m of MOBILITY)for(let side=0;side<(m.paired?2:1);side++){
   avatar.hide();
   const last=[];
   for(let i=-21;i<=114;i++){
     movePose(pose,m,(m.paired?side*16:0)+Math.max(0,i)*dt);
     avatar.update({x:base.x,z:base.z,yaw,dt,time:(i+21)*dt,visible:true,exercise:{pose}});
     if(i<0)continue;
     const pts=joints.map(group=>group.map(pos));
     for(let leg=0;leg<2;leg++){
       const foot=pose.feet[leg];
       const q=rotation(joints[leg][3]);
       if(last[leg])turn=Math.max(turn,last[leg].angleTo(q)*180/Math.PI);
       last[leg]=q;
       if(foot.u-footU(foot.toe)<.05){
         const rel=pts[leg][0].clone().sub(base);
         drift=Math.max(drift,Math.hypot(rel.dot(X)+foot.s,rel.dot(F)-foot.f));
       }
     }
     if(m.id==='triceps'){
       // Sample the whole forearm, not just the end points. Both wrist and
       // elbow can clear the crown while the sleeve clips the forehead.
       const h=pos(bone('head'));h.y+=9;
       const arm=pts[1-side];
       const axis=new THREE.Line3(arm[3],arm[4]);
       clearance=Math.min(clearance,axis.closestPointToPoint(h,true,new THREE.Vector3()).distanceTo(h));
     }
     if(i<105)continue;
     const a=pts[side],b=pts[1-side];
     if(m.id==='triceps'){
       assert.ok(a[4].y>pos(bone('head')).y+6,'elbow is raised');
       assert.ok(a[3].clone().sub(a[4]).dot(F)<-12,'stretch hand is behind the shoulder');
       reach=Math.max(reach,a[4].distanceTo(b[3]));
       // Palm Y points to the fingers. Use the knuckle area rather
       // than wrist-to-elbow distance alone to measure actual support.
       const palmDir=i=>new THREE.Vector3(0,1,0).applyQuaternion(rotation(joints[i][3]));
       const dir=palmDir(1-side);
       const offset=b[3].clone().addScaledVector(dir,8.6).sub(a[4]);
       lateral=Math.max(lateral,Math.hypot(offset.x,offset.z));
       high=Math.max(high,offset.y);low=Math.min(low,offset.y);
       wristBend=Math.max(wristBend,dir.angleTo(b[3].clone().sub(b[4]))*180/Math.PI);
       freeTilt=Math.max(freeTilt,palmDir(side).angleTo(new THREE.Vector3(0,-1,0))*180/Math.PI);
     }else if(m.id==='upperBack'){
       assert.ok(a[3].distanceTo(b[3])<11);
       assert.ok(pts.every(g=>g[3].clone().sub(g[5]).dot(F)>46));
     }else{
       straight=Math.min(straight,angle(...a));
       loadKnee=Math.max(loadKnee,angle(...b));
     }
   }
 }
 t.diagnostic(JSON.stringify({drift,turn,reach,straight,loadKnee,clearance,lateral,high,low,wristBend,freeTilt}));
 assert.ok(lateral<2.5&&low>3.25&&high<6.75,'palm rests over the raised sleeve on both sides');
 assert.ok(wristBend<45&&freeTilt<42,'hands curve without pointing out behind the back');
 assert.ok(drift<.5,'stance shoe contacts its target');
 assert.ok(turn<20,'no wrist flip at the crown');
 assert.ok(clearance>12.5,'guide the sleeve around the face');
 assert.ok(reach<13,'support hand reaches across to the raised elbow');
 assert.ok(straight>148&&loadKnee<145,'open the trailing knee and flex the loaded knee');
});

test('lead-in and release captions agree with the action and opposite support side',()=>{
 const p=createExercise({routine:FITNESS,coached:true});
 p.start();p.goTo('mobility-set');
 const at=t=>{for(let n=0;n<2300;n++){
   const state=p.update(timeStep);if(state.seconds>=t)return state;
 }throw Error('no cue at '+t);};
 p.goTo('triceps');p.update(0);
 assert.match(at(.8).tip,/向上舉/);assert.match(at(2.5).tip,/左手掌/);
 assert.match(at(13.3).tip,/伸直/);assert.match(at(15).tip,/放下/);
 assert.match(at(18.5).tip,/右手掌/);
 p.goTo('adductor');p.update(0);
 assert.match(at(2.4).tip,/右腳/);assert.match(at(12.9).label,/回正/);
 assert.match(at(18.4).tip,/左腳/);
 p.goTo('hipFront');p.update(0);
 assert.match(at(.8).tip,/右腳/);assert.match(at(14.8).tip,/收回/);
 assert.match(at(16.8).tip,/左腳/);
});
