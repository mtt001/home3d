import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

// Where the juice is made: at the worktop beside the sink, with everything put back.
test('the beaker stands on a worktop, parked things stay in place, arms and feet stay natural',
 {skip:!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE)},async()=>{
 const imp=p=>import(pathToFileURL(process.cwd()+'/'+p).href);
 const {load}=await imp('tools/motion_fixture.mjs'),{sculptedHands}=await imp('tools/hands_fixture.mjs');
 const {station}=await imp('docs/owner_life.js'),{createNav}=await imp('docs/fpv_nav.js'),{applyKitchenPhoto}=await imp('docs/kitchen_photo.js');
 const {kitchenSink}=await imp('docs/kitchen_static.js'),{STOW}=await imp('docs/life_brew_schedule.js');
 const {THREE:T,avatar,bone}=await load(),hands=await sculptedHands(T,avatar.root);
 const model=JSON.parse(readFileSync('docs/model.json'));applyKitchenPhoto(model.furniture);
 const nav=createNav(model,()=>model.furniture),spot=station('juice',model.furniture,nav,nav.spawn());
 const item=id=>model.furniture.find(i=>i.id===id),sinkItem=item('廚房-8'),top=item('廚房-7');
 const sink=kitchenSink(T,sinkItem.w,sinkItem.d,sinkItem.h,false);
 sink.position.set(sinkItem.x,0,sinkItem.y);sink.rotation.y=-(sinkItem.angle||0);sink.updateMatrixWorld(true);
 const names=['beaker','blender','fruit-bowl','milk','glass'];
 const prop=n=>avatar.root.getObjectByName(n.startsWith('life-')?n:'life-juice-'+n);
 const at=o=>o.getWorldPosition(new T.Vector3()),local=p=>sink.worldToLocal(p.clone());
 const opts={x:spot.end.x,z:spot.end.y,yaw:spot.yaw,visible:true,dt:1/60};
 function step(life){
  avatar.update({...opts,life});hands.update(life,1/60,false,avatar.root.userData.juiceThumb);
  avatar.root.userData.juicePost?.(life);avatar.root.updateMatrixWorld(true);
 }
 const start={...spot,id:'juice',choreography:true,weight:1,t:0};
 step(start);await new Promise(r=>setTimeout(r,10));step(start);
 const home=Object.fromEntries(names.map(n=>[n,at(prop(n))]));
 // The two things drawn on the counter between activities are exactly where the held ones start.
 for(const n of ['beaker','blender']){
  const parked=at(sink.getObjectByName('juice-'+n));
  assert.ok(parked.distanceTo(home[n])<.01,n+' jumps at the start: '+parked.distanceTo(home[n]));
 }
 // Filmed from his right: his face and all he works with are in a 4:3 picture, clear of the menu at
 // its foot, and the fruit, the milk and the glass lie in front of him (across the floor).
 const {counterShot}=await imp('docs/life_camera.js'),shot=counterShot({...spot,id:'juice'});
 const off=p=>Math.hypot(p.x-shot.eye.x,p.z-shot.eye.z);
 const lens=new T.PerspectiveCamera(70,4/3,1,2000);
 lens.position.copy(shot.eye);lens.lookAt(shot.aim.x,shot.aim.y,shot.aim.z);lens.updateMatrixWorld(true);
 for(const [n,p] of [['face',at(bone('head'))],...Object.entries(home)]){
  const q=p.clone().project(lens);
  assert.ok(Math.abs(q.x)<.9&&q.y<.9&&q.y>-.8&&q.z<1,n+' out of the picture '+q.toArray().map(v=>v.toFixed(2)));
  if(['fruit-bowl','milk','glass'].includes(n))assert.ok(off(p)<off(at(bone('head')))-10,n+' farther off than he is');
 }
 const worst={released:0,hand:0,flex:0,side:0,rightFlex:0,rightSide:0,forearms:Infinity,bothUp:0,footLift:0,wing:0,behind:0,alone:0,through:0};
 function segments(a,b,c,d){
  let best=Infinity;
  for(let i=0;i<=20;i++)for(let j=0;j<=20;j++)best=Math.min(best,a.clone().lerp(b,i/20).distanceTo(c.clone().lerp(d,j/20)));
  return best;
 }
 let floor=null;
 for(const stop of [null,.7,4,8,10,16,21,26,31,33,36,40,43,47,50]){
  for(let i=0;i<30;i++)avatar.update({...opts,life:null});
  const life={...spot,id:'juice',choreography:true,weight:1,t:0},prev={};
  const frame=()=>{
   step(life);
   const cup=local(at(prop('beaker'))),palmL=at(bone('palml'));
   const held=prop('beaker').localToWorld(new T.Vector3(0,8,0)).distanceTo(palmL)<14;
   const blending=life.stow==null&&life.t>=23.2&&life.t<=29.9;
   if(!held||blending){
    worst.released++;
    const where=`t=${life.t.toFixed(2)} stow=${life.stow??0} ${cup.toArray().map(v=>v.toFixed(1))}`;
    assert.ok(Math.abs(cup.y-sinkItem.h)<.2,'beaker is not standing on the top, '+where);
    // The sink opening, from kitchenSink: 48 x 37 cm about (-6,-2).
    assert.ok(!(cup.x+3.6>-30&&cup.x-3.6<18&&cup.z+3.6>-20.5&&cup.z-3.6<16.5),'beaker over the opening, '+where);
    const x=cup.x+sinkItem.x;
    assert.ok(x-3.6>=top.x-top.w/2&&x+3.6<=top.x+top.w/2,'beaker off the worktop, '+where);
   }
   const arm={};
   for(const s of ['l','r']){
    const palm=bone('palm'+s),fore=bone('lowerarm'+s),p=at(palm),e=at(fore);
    arm[s]=[e,p];
    if(prev[s])worst.hand=Math.max(worst.hand,p.distanceTo(prev[s]));
    prev[s]=p;
    const d=p.clone().sub(e).normalize().applyQuaternion(palm.getWorldQuaternion(new T.Quaternion()).invert());
    const flex=Math.abs(Math.atan2(d.z,d.y))*180/Math.PI,side=Math.abs(Math.atan2(d.x,d.y))*180/Math.PI;
    // Both wrists stay where a person's can go, in every frame of every phase.
    const key=s==='l'?['flex','side']:['rightFlex','rightSide'];
    if(flex>worst[key[0]])worst[key[0]]=flex;
    if(side>worst[key[1]])worst[key[1]]=side;
   }
   // Seen from above, against the line of his shoulders: the right elbow neither juts out behind him,
   // nor does the hand hang back while he works.
   if(stop===null&&life.t>1.5&&life.t<50.5){
    const sh=at(bone('upperarmr')),ac=sh.clone().sub(at(bone('upperarml'))).setY(0).normalize(),fw=new T.Vector3(ac.z,0,-ac.x);
    const el=arm.r[0].clone().sub(sh),ha=arm.r[1].clone().sub(sh);
    if(el.dot(ac)>12&&el.dot(fw)<2)worst.wing++;
    if(ha.dot(fw)<0)worst.behind++;
   }
   // Palm and knuckles, forearm and plate go round what stands on the worktop, not through it.
   if(stop===null){
    const wrist=arm.r[1],palmr=bone('palmr'),pts=[[wrist,1.5],[palmr.localToWorld(new T.Vector3(0,.09,0)),1]];
    for(let k=0;k<9;k++)pts.push([arm.r[0].clone().lerp(wrist,k/10),4-.13*k]);
    const plate=prop('fruit-bowl');
    for(let a=0;a<16;a++)pts.push([plate.localToWorld(new T.Vector3(7*Math.cos(a*Math.PI/8),2,7*Math.sin(a*Math.PI/8))),0]);
    for(const [n,R,h,free] of [['milk',3.3,13,life.t<14.6||life.t>19.9],['glass',3.1,10,life.t<40.9],['beaker',3.6,16.5,life.t<22]])
     if(free)for(const [q,r] of pts){const l=prop(n).worldToLocal(q.clone());worst.through=Math.max(worst.through,Math.min(R+r-Math.hypot(l.x,l.z),h+r-l.y,l.y+r));}
   }
   // The plate, the knife and the milk move only with a hand on them.
   if(stop===null)for(const n of ['fruit-bowl','knife','milk']){
    const p=at(prop(n)),key='at-'+n;
    if(prev[key]&&p.distanceTo(prev[key])>.08)
     worst.alone=Math.max(worst.alone,Math.min(...['l','r'].map(h=>arm[h][1].distanceTo(prop(n).localToWorld(new T.Vector3(0,n==='milk'?7:0,0))))));
    prev[key]=p;
   }
   worst.forearms=Math.min(worst.forearms,segments(...arm.l,...arm.r));
   const feet=['footl','footr'].map(n=>at(bone(n)).y);
   floor??=Math.min(...feet);
   worst.footLift=Math.max(worst.footLift,...feet.map(y=>y-floor));
   if(Math.min(...feet)-floor>1.5)worst.bothUp++;
  };
  const end=stop??52;
  for(let f=0;f<=Math.round(end*60);f++){life.t=f/60;frame();}
  if(stop!==null)for(let f=1;f<=Math.ceil(STOW*60);f++){life.stow=Math.min(STOW,f/60);frame();}
  for(const n of names)assert.ok(at(prop(n)).distanceTo(home[n])<.05,`${n} not put back after ${stop??'the whole round'}: ${at(prop(n)).toArray()} ${home[n].toArray()}`);
 }
 console.log('station measurements',JSON.stringify(worst));
 assert.ok(worst.released>1000);
 assert.ok(worst.hand<=8,'hand step '+worst.hand);
 for(const key of ['flex','rightFlex'])assert.ok(worst[key]<=75,key+' '+worst[key]);
 for(const key of ['side','rightSide'])assert.ok(worst[key]<=30,key+' '+worst[key]);
 assert.ok(worst.wing<=120,'right elbow out behind him for frames: '+worst.wing);
 assert.ok(worst.behind<=30,'right hand behind him for frames: '+worst.behind);
 assert.ok(worst.alone<18,'something moves with his hand this far off: '+worst.alone);
 assert.ok(worst.through<1.2,'arm or plate goes through a cup or the milk by '+worst.through);
 assert.ok(worst.forearms>4,'forearms cross '+worst.forearms);
 assert.equal(worst.bothUp,0,'both shoes off the floor');
});
