import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createOperator,createFamilySubjects,MIN_SHOT} from './life_camera.js';

// The life-mode camera (owner 12/26): no jumping, no shaking, a clear view of him.
const DT=1/60;
const eye={x:0,y:200,z:240},aim={x:0,y:110,z:0};
const base={dt:DT,x:0,z:0,head:172,walking:false,key:null,compose:null,others:[],eye,aim,still:false,tan:.74,aspect:.83};
// The director's set-ups stand in: each activity is filmed from its own side of him.
const from=(angle,at)=>t=>({eye:{x:at.x+Math.sin(angle)*220,y:170,z:at.z+Math.cos(angle)*220},aim:{x:at.x,y:110,z:at.z}});

test('a shot is held: no cut within the minimum shot length of another, and none while he stays put',()=>{
  // A wall on every way across, so each change of place has to be a cut.
  const operator=createOperator({boxes:()=>[],between:()=>1});
  const cuts=[];
  // He turns round to something else every 2 s.
  for(let i=0;i<60*30;i++){
    const n=Math.floor(i/120);
    if(operator.tick({...base,key:'a'+n,yaw:n%2?Math.PI:0})==='cut')cuts.push(i*DT);
  }
  assert.ok(cuts.length>1);
  for(let i=1;i<cuts.length;i++)assert.ok(cuts[i]-cuts[i-1]>=MIN_SHOT-DT,cuts.join(' '));
  for(let i=0;i<60*12;i++)operator.tick({...base,key:'z',compose:from(0,base)});
  const settled={...operator.shot.eye};
  for(let i=0;i<60*5;i++){
    operator.tick({...base,x:Math.sin(i/9)*5,z:Math.cos(i/7)*5,key:'z',compose:from(0,base)});   // body sway
    assert.ok(Math.hypot(operator.shot.eye.x-settled.x,operator.shot.eye.z-settled.z)<1);
  }
});

test('following a straight walk: no cut, no reversal jitter',()=>{
  const operator=createOperator({boxes:()=>[]});
  let prev=null,rate=0,reversals=0;
  for(let i=0;i<60*6;i++){
    const x=i*150*DT,bob=Math.sin(i/5)*3;
    assert.notEqual(operator.tick({...base,x,z:bob,walking:true}),'cut');
    const {eye:e,aim:a}=operator.shot;
    const yaw=Math.atan2(a.x-e.x,a.z-e.z);
    if(prev!==null){
      const now=(yaw-prev)/DT;
      if(Math.abs(now)>.02){if(rate&&Math.sign(now)!==rate)reversals++;rate=Math.sign(now);}
    }
    prev=yaw;
  }
  assert.ok(reversals<=1,'yaw reversed '+reversals+' times');
  assert.ok(Math.abs(operator.shot.aim.x-60*6*150*DT)<80,'it keeps up with him');
});

test('the composition keeps the dogs heads whole on a portrait screen',()=>{
  const operator=createOperator({boxes:()=>[]});
  const others=[{x:-60,y:36,z:60},{x:60,y:36,z:60}];
  // A director shot so close that only his legs would show.
  const close=()=>({eye:{x:0,y:70,z:60},aim:{x:0,y:25,z:20}});
  for(let i=0;i<60*4;i++)operator.tick({...base,key:'feed:0',compose:close,others});
  const {eye:e,aim:a}=operator.shot;
  assert.ok(Math.hypot(e.x,e.z)>=110,'not so near that he is only legs');
  const f=[a.x-e.x,a.y-e.y,a.z-e.z],l=Math.hypot(...f);
  for(const p of [...others,{x:0,y:165,z:0}]){
    const d=[p.x-e.x,p.y-e.y,p.z-e.z];
    const cos=(d[0]*f[0]+d[1]*f[1]+d[2]*f[2])/(l*Math.hypot(...d));
    assert.ok(Math.acos(cos)<Math.atan(.74),'in view');
  }
});

const three=process.env.HOME3D_THREE_MODULE;
test('what blocks the view of him clears within half a second, does not flicker, and comes back',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href),{createSightline}=await import('./camera_occlusion.js');
  const camera=new T.PerspectiveCamera(),sight=createSightline(T,camera);
  camera.position.set(0,160,300);
  const solid=new T.MeshBasicMaterial(),wall=new T.Mesh(new T.BoxGeometry(200,240,10),solid);
  const used=new T.Mesh(new T.BoxGeometry(60,240,10),solid);used.userData.id='desk';
  wall.position.set(0,120,150);used.position.set(0,120,100);wall.updateMatrixWorld();used.updateMatrixWorld();
  const feet=new T.Vector3(),step=()=>sight.update([wall,used],feet,{dt:DT,linger:.6,using:'desk'});
  for(let i=0;i<30;i++)step();
  assert.ok(wall.material.opacity<.35,'clear in 0.5 s');
  assert.equal(used.material,solid,'what he is using stays solid');
  // It passes in and out of the line of sight a few times a second: it stays clear.
  for(let i=0;i<180;i++){
    wall.position.x=i%24<12?0:900;wall.updateMatrixWorld();step();
    assert.ok(wall.material!==solid&&wall.material.opacity<.5,'no flicker at frame '+i);
  }
  wall.position.x=900;wall.updateMatrixWorld();
  for(let i=0;i<90;i++)step();
  assert.equal(wall.material,solid);
});

test('the chosen set-up shows his face with a level lens at a fair size, from a side that is free',()=>{
  // A cupboard stands where the first three-quarter view would be.
  const cupboard={min:{x:40,y:0,z:-200},max:{x:200,y:240,z:-60}};
  for(const [aspect,boxes] of [[1.33,[]],[.83,[]],[1.33,[cupboard]]]){
    const operator=createOperator({boxes:()=>boxes});
    for(let i=0;i<60*4;i++)operator.tick({...base,aspect,key:'desk:0',yaw:0});   // he faces -z
    const {eye:e,aim:a}=operator.shot,flat=Math.hypot(e.x,e.z);
    const off=Math.acos(-e.z/flat)*180/Math.PI;
    assert.ok(off>=25&&off<=75,'off his face by '+off.toFixed(0));
    assert.ok(e.y>=110&&e.y<=165,'lens height '+e.y);
    assert.ok(Math.atan2(e.y-a.y,Math.hypot(a.x-e.x,a.z-e.z))<=15.1*Math.PI/180,'pitch');
    const size=172/(2*.74*flat);
    assert.ok(size>.4&&size<.82,'size '+size.toFixed(2));
    if(boxes.length)assert.ok(e.x<0,'round to the free side');
  }
});

test('washing that would hang across his face sends the lens to another side',()=>{
  // He faces -z; the washing hangs where the first three-quarter view would look from.
  const wash={min:{x:20,y:120,z:-70},max:{x:100,y:200,z:-40}};
  const operator=createOperator({boxes:()=>[],hanging:()=>[wash]});
  for(let i=0;i<60*4;i++)operator.tick({...base,aspect:1.33,key:'desk:0',yaw:0});
  assert.ok(operator.shot.eye.x<0,'round to the side without washing');
});

test('a held film shot decides once: an edge piece stays faded as he sways, a wall all but goes',{skip:!three&&'needs HOME3D_THREE_MODULE'},async()=>{
  const T=await import(pathToFileURL(three).href),{createSightline}=await import('./camera_occlusion.js');
  const camera=new T.PerspectiveCamera(73,4/3,1,5000);camera.position.set(0,135,0);
  const feet=new T.Vector3(0,0,300);camera.lookAt(0,100,300);camera.updateMatrixWorld();
  const block=(w,h,x,z,data)=>{
    const m=new T.Mesh(new T.BoxGeometry(w,h,6),new T.MeshBasicMaterial());
    m.position.set(x,h/2,z);Object.assign(m.userData,data);m.updateMatrixWorld();return m;
  };
  // A tall cupboard just beside the line to him, and a wall across the middle.
  const edge=block(30,230,26,150,{}),wall=block(600,250,0,80,{h:250});
  const sight=createSightline(T,camera);
  const film={still:true,yaw:0,head:172};
  let changes=0,last=false;
  for(let i=0;i<360;i++){
    feet.x=14*Math.sin(i/20);
    sight.update([edge],feet,{dt:1/60,working:true,film,linger:.6});
    const clear=edge.material.transparent&&edge.material.opacity<.6;
    if(i>60&&clear!==last)changes++;
    last=clear;
  }
  assert.ok(last,'the piece beside him is looked through');
  assert.equal(changes,0);
  sight.restore();
  for(let i=0;i<60;i++)sight.update([wall],feet,{dt:1/60,working:true,film,linger:.6});
  assert.ok(wall.material.opacity<=.05,`wall ${wall.material.opacity}`);
  // The shot ends: he walks off and nothing is in the way any more. It returns over about 0.4 s.
  wall.position.x=2000;wall.updateMatrixWorld();
  let frames=0;
  while(wall.material.transparent&&wall.material.opacity<.95&&frames<300){
    sight.update([wall],feet,{dt:1/60,working:true,film:{...film,still:false},linger:0});frames++;
  }
  assert.ok(frames>12&&frames<40,`back in ${frames} frames`);
});

test('a view the viewer has turned only goes with him: no cut, no swing, then composed afresh',()=>{
  const operator=createOperator({boxes:()=>[],between:()=>1});   // every change of place would be a cut
  const him={x:0,z:0};
  const tick=extra=>operator.tick({...base,x:him.x,z:him.z,compose:from(extra.yaw??0,{x:him.x,z:him.z}),...extra});
  for(let i=0;i<60*8;i++)tick({key:'coffee:0'});
  let last={x:operator.shot.eye.x-him.x,z:operator.shot.eye.z-him.z};
  const start={...last},step=(extra,dx=0)=>{
    him.x+=dx;
    assert.notEqual(tick({steered:true,...extra}),'cut');
    const rel={x:operator.shot.eye.x-him.x,z:operator.shot.eye.z-him.z};
    assert.ok(Math.hypot(rel.x-last.x,rel.z-last.z)<5,`jumped ${Math.hypot(rel.x-last.x,rel.z-last.z)}`);
    last=rel;
  };
  for(let i=0;i<60*8;i++)step({key:'coffee:1',yaw:Math.PI});          // a new leg
  for(let i=0;i<60*8;i++)step({key:'bed:0',yaw:-Math.PI/2});          // a new activity
  for(let i=0;i<60*6;i++)step({key:null,walking:true},2.5);           // a walk to another room
  for(let i=0;i<60*8;i++)step({key:'balcony:0',yaw:Math.PI/2});
  assert.ok(Math.hypot(last.x-start.x,last.z-start.z)<12,'the same side of him, the same distance');
  // Handed back: composed for what he is doing now.
  assert.equal(tick({key:'balcony:0',yaw:Math.PI/2}),'cut');
});

test('taking over from another camera is a cut; a turned screen composes the held shot again',()=>{
  const operator=createOperator({boxes:()=>[]});
  assert.equal(operator.tick({...base,key:'a',fresh:true,compose:from(0,base),eye:{x:900,y:400,z:900},aim:{x:800,y:0,z:0}}),'cut');
  assert.ok(Math.hypot(operator.shot.aim.x,operator.shot.aim.z)<200,'no sweep from the old aim');
  for(let i=0;i<60*8;i++)operator.tick({...base,key:'a',compose:from(0,base)});
  assert.equal(operator.tick({...base,key:'a',compose:from(0,base),aspect:1.6}),'cut');
  assert.notEqual(operator.tick({...base,key:'a',compose:from(0,base),aspect:1.6}),'cut');
});

test('a choice with no score keeps the shot there is',()=>{
  const operator=createOperator({boxes:()=>[]});
  for(let i=0;i<10;i++)operator.tick({...base,key:'a',head:NaN,compose:from(0,base)});
});

test('fetch composition keeps both dogs and the hand above the toolbar and stays indoors',()=>{
  const op=createOperator({boxes:()=>[],inside:(x,z)=>Math.abs(x)<500&&Math.abs(z)<500});
  const dogs=[{x:840,y:300},{x:800,y:310}];
  const shot=op.fetchShot({x:100,z:100,yaw:0,dogs,cx:720,cy:200,tan:Math.tan(73*Math.PI/360),aspect:4/3});
  assert.ok(shot&&shot.fit<.001,JSON.stringify(shot));
  assert.ok(Math.abs(shot.eye.x)<500&&Math.abs(shot.eye.z)<500);
  assert.deepEqual(op.fetchShot({x:100,z:100,yaw:0,dogs,cx:720,cy:200,tan:Math.tan(73*Math.PI/360),aspect:4/3}),shot);
});

// Owner 12/31: a move that is not a cut is never a rush.
const view=s=>({head:Math.atan2(s.aim.x-s.eye.x,s.aim.z-s.eye.z),rise:Math.atan2(s.aim.y-s.eye.y,Math.hypot(s.aim.x-s.eye.x,s.aim.z-s.eye.z))});
for(const fps of [30,60])test(`following him at a brisk walk the lens keeps to 100 cm/s and 40 deg/s (${fps} fps)`,()=>{
  const operator=createOperator({boxes:()=>[]}),dt=1/fps;
  for(let i=0;i<fps*8;i++)operator.tick({...base,dt,key:'a',yaw:0});
  // Away from the lens, so that nothing is in its way.
  const e0=operator.shot.eye,l=Math.hypot(e0.x,e0.z),dx=-e0.x/l,dz=-e0.z/l;
  let e={...operator.shot.eye},was=view(operator.shot),moved=0;
  for(let i=1;i<=fps*4;i++){
    const did=operator.tick({...base,dt,x:dx*150*i*dt,z:dz*150*i*dt,walking:true});
    assert.notEqual(did,'cut');
    const now=view(operator.shot),p=operator.shot.eye,far=Math.hypot(p.x-e.x,p.y-e.y,p.z-e.z);
    assert.ok(far<=100*dt+1e-6,'lens '+far/dt+' cm/s');
    const turn=Math.hypot(Math.atan2(Math.sin(now.head-was.head),Math.cos(now.head-was.head)),now.rise-was.rise)/dt*180/Math.PI;
    assert.ok(turn<=40.5,'turns '+turn+' deg/s');
    moved+=far;e={...p};was=now;
  }
  assert.ok(moved>150,'and it goes with him '+moved);
});

test('a steep view turns its heading no faster than 40 deg/s',()=>{
  const {limit}=createFamilySubjects({avatar:null,now:{},marks:[],point:{},cx:0,cy:0,wall:()=>1,room:()=>null});
  const v=(x,y,z)=>({x,y,z,set(a,b,c){this.x=a;this.y=b;this.z=c;return this;}});
  const eye=v(0,200,0),aim=v(Math.sin(.5)*100,30,Math.cos(.5)*100),camera={position:v(0,200,0)};
  limit(eye,aim,camera,v(0,30,100),1/60);
  const turned=Math.atan2(aim.x,aim.z)*60*180/Math.PI;
  assert.ok(turned>20&&turned<=40.5,String(turned));
});
