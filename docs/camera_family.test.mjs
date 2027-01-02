import test from 'node:test';
import assert from 'node:assert/strict';
import {createFamilyView,CANDIDATES,HOLD} from './camera_family.js';
import * as life from './life_camera.js';

// Him at the origin facing +z; the follow camera behind him; one dog beside him.
const scene=(dogs=[{x:80,y:36,z:40}])=>({head:{x:0,y:160,z:0},fx:0,fz:1,dogs,tan:.74,aspect:1.33,
  lens:{x:0,y:195,z:-300},lensAim:{x:0,y:90,z:0},base:{x:0,y:195,z:-300},baseAim:{x:0,y:90,z:0}});
const open=()=>createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[]});
const run=(view,now,seconds,opts={allowed:true,moving:false})=>{
  let cuts=0;
  for(let i=0;i<seconds*60;i++){view.tick(1/60,now,opts);cuts+=view.cut;}
  return cuts;
};

test('left alone behind him, the lens takes a front view that holds his face and the dog',()=>{
  const view=open(), now=scene();
  run(view,now,1);
  assert.equal(view.on,false,'not while he has only just stopped');
  const cuts=run(view,now,5);
  assert.ok(view.on);
  assert.ok(view.shot.eye.z>0,'in front of him');
  assert.equal(cuts,1,'a swing that large is one cut');
});

test('walking hands the camera back at once, and a held view waits before the next',()=>{
  const view=open(), now=scene();
  run(view,now,5);
  view.tick(1/60,now,{allowed:true,moving:true});
  assert.equal(view.on,false);
  run(view,now,HOLD/2);
  assert.equal(view.on,false,'no second change so soon');
  run(view,now,HOLD);
  assert.ok(view.on);
});

test('a view that will do is kept, and no two changes come within the hold',()=>{
  const view=open(), now=scene(), changes=[];
  let last='';
  for(let i=0;i<60*60;i++){
    // A dog that keeps running from one side of him to the other.
    now.dogs[0].x=Math.sin(i/90)*260;now.dogs[0].z=Math.cos(i/130)*260;
    view.tick(1/60,now,{allowed:true,moving:false});
    const at=view.on?Math.round(Math.atan2(view.shot.eye.x-view.shot.aim.x,view.shot.eye.z-view.shot.aim.z)*4):'follow';
    const jumped=last!==''&&(at==='follow')!==(last==='follow');
    if(jumped||view.cut)changes.push(i/60);
    last=at;
  }
  for(let i=1;i<changes.length;i++)assert.ok(changes[i]-changes[i-1]>=HOLD-.02,changes.join());
});

test('a wall in front of him keeps the lens on his side of it',()=>{
  const wall=60;   // z = 60, he faces it
  const view=createFamilyView({clear:(x,z,dx,dz)=>dz>0&&z+dz>wall?(wall-z)/dz:1,inside:(x,z)=>z<wall,boxes:()=>[]});
  const now=scene();
  run(view,now,6);
  if(view.on)assert.ok(view.shot.eye.z<wall);
});

test('the viewer takes it from where the lens is, and nothing changes while they hold it',()=>{
  const view=open(), now=scene();
  run(view,now,5);
  view.keep({x:1,y:150,z:200},{x:2,y:90,z:3});
  run(view,now,HOLD*2,{allowed:true,moving:false,held:true});
  assert.deepEqual([view.shot.eye,view.shot.aim],[{x:1,y:150,z:200},{x:2,y:90,z:3}]);
});

test('no search while the view shows everybody, and a bounded one while somebody is missing',()=>{
  let inside=0;
  const view=createFamilyView({clear:()=>1,inside:()=>{inside++;return true;},boxes:()=>[]});
  const now=scene();
  run(view,now,8);
  assert.ok(view.on);
  inside=0;run(view,now,3);
  assert.equal(inside,0,'nothing is looked for while all are in the picture');
  now.dogs[0].x=0;now.dogs[0].z=900;   // behind the lens
  let most=0;
  for(let i=0;i<240;i++){inside=0;view.tick(1/60,now,{allowed:true,moving:false});most=Math.max(most,inside);}
  assert.ok(most>0&&most<=200,`${most} places in one frame`);
});

test('dogs that leave the room give him his own camera back',()=>{
  const view=open(), now=scene();
  run(view,now,8);
  assert.ok(view.on);
  now.dogs=[];
  run(view,now,2.5);
  assert.equal(view.on,false);
});

test('a dog that sleeps against a wall is not behind it',()=>{
  // The wall is taken 24 cm thick on this side; her head is 10 cm from it.
  const view=createFamilyView({clear:(x,z,dx,dz)=>x+dx>66?(66-x)/dx:1,inside:x=>x<90,boxes:()=>[]});
  const now=scene([{x:80,y:36,z:40}]);
  run(view,now,8);
  assert.ok(view.on);
  run(view,now,10);
  assert.equal(view.current<200,true,'she counts as seen');
});

test('a dog behind his torso prompts a side view even if the furniture is clear',()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[],ownerBlocks:life.ownerBlocks}),now=scene([{x:0,y:36,z:-65}]);
  now.base={x:0,y:150,z:240};now.baseAim={x:0,y:90,z:-20};
  now.lens=now.base;now.lensAim=now.baseAim;
  run(view,now,15);
  assert.ok(view.on&&Math.abs(view.shot.eye.x)>30,'look past his side');
});

test('a distant same-bearing set-up is one cut',()=>{
  const view=open(),now=scene();
  now.base={x:0,y:195,z:900};now.baseAim={x:0,y:90,z:0};
  now.lens=now.base;now.lensAim=now.baseAim;
  let cuts=0;
  for(let i=0;i<900;i++){view.tick(1/60,now,{allowed:true,moving:false});cuts+=view.cut;}
  assert.ok(view.on);
  assert.equal(cuts,1);
});

test('a called family gets a composed view within 1.5 seconds, also in a hall as big as the whole search',()=>{
  const view=open(),now=scene([{x:90,y:36,z:40},{x:-90,y:36,z:40}]);
  now.urgent=true;
  let cuts=0;
  for(let i=0;i<45;i++){view.tick(1/30,now,{allowed:true,moving:false});cuts+=view.cut;}
  assert.ok(view.on);
  assert.equal(cuts,1);
});

test('a solid screen blocks a candidate sightline',()=>{
  let blocked=0;
  const view=createFamilyView({clear:(x,z,dx,dz)=>{
    if(Math.abs(dx)>1&&Math.abs(dz)>1){blocked++;return .5;}
    return 1;
  },inside:()=>true,boxes:()=>[]});
  const now=scene();now.urgent=true;
  run(view,now,.3);
  assert.ok(blocked>0);
  assert.ok(!view.on||Math.abs(view.shot.eye.x)<1||Math.abs(view.shot.eye.z)<1);
});

test('automatic family motion respects the position and angle caps',()=>{
  const v=(x,y,z)=>({x,y,z,set(x,y,z){this.x=x;this.y=y;this.z=z;}});
  const subjects=life.createFamilySubjects({point:{},cx:0,cy:0,wall:()=>1});
  const eye=v(100,0,0),aim=v(100,0,100),camera={position:v(0,0,0)},previous=v(0,0,100);
  subjects.limit(eye,aim,camera,previous,1/30);
  assert.ok(Math.hypot(eye.x,eye.y,eye.z)<=16.00001);
  assert.ok(Math.atan2(aim.x-eye.x,aim.z-eye.z)<=4*Math.PI/180+1e-6);
});

test('the held aim keeps his head in frame when a dog runs far to one side',()=>{
  const view=open(),now=scene();
  run(view,now,5);
  assert.ok(view.on);
  now.dogs[0].x=6000;
  run(view,now,1);
  const {eye,aim}=view.shot, h=now.head;
  const dx=aim.x-eye.x,dy=aim.y-eye.y,dz=aim.z-eye.z;
  const len=Math.hypot(dx,dy,dz),flat=Math.hypot(dx,dz);
  const x=h.x-eye.x,y=h.y-eye.y,z=h.z-eye.z,depth=(x*dx+y*dy+z*dz)/len;
  assert.ok(Math.abs((-dz*x+dx*z)/flat)<depth*now.tan*now.aspect);
  assert.ok(Math.abs((y*flat-dy*(x*dx+z*dz)/flat)/len)<depth*now.tan);
});

test('when he has turned his back for good, the view that holds them all goes round to his face once, not at once',()=>{
  const view=open(), now=scene([{x:80,y:36,z:40},{x:-70,y:36,z:60}]);
  run(view,now,5);
  assert.ok(view.on&&view.shot.eye.z>0);
  now.fz=-1;
  assert.equal(run(view,now,2.5),0,'a moment is no reason');
  now.fz=1;assert.equal(run(view,now,10),0);
  now.fz=-1;
  assert.equal(run(view,now,30),1,'one change, then it stays');
  assert.ok(view.shot.eye.z<0,'before his face again');
});

test('a dull view with nothing better in the room is kept, and not searched for in every frame',()=>{
  let asked=0;
  // A narrow room: only the side behind him is open.
  const view=createFamilyView({clear:()=>1,inside:(x,z)=>{asked++;return z<40;},boxes:()=>[]});
  const now=scene([{x:80,y:36,z:-40}]);now.urgent=true;now.fx=0;now.fz=1;
  run(view,now,12);
  asked=0;
  const cuts=run(view,now,20);
  assert.ok(cuts<=1);assert.ok(asked<20*60*20,'asked '+asked);
});

test('the place is chosen for where a called dog will sit, not for where it runs now',()=>{
  // It starts far behind him to the left and will sit at his right front; the other sits on his left.
  const going={x:-250,y:36,z:-180,going:true,tx:90,tz:60}, other={x:-110,y:36,z:50};
  const view=open(), now={...scene([going,other]),urgent:true,greets:true};
  let cuts=0;
  for(let i=0;i<60*12;i++){
    const k=Math.min(1,i/150);
    going.x=-250+340*k;going.z=-180+240*k;going.going=k<1;
    view.tick(1/60,now,{allowed:true,moving:false});cuts+=view.cut;now.urgent=false;
  }
  assert.ok(view.on);assert.equal(cuts,1,'one change, right the first time');
  assert.ok(view.shot.eye.z>0,'on the side he turns to');
  assert.equal(now.dogs.length,2);assert.equal(now.dogs[0],going,'the list of dogs is left as it was');
});

test('on the last steps to his seat the lens already stands where it will see his face there',()=>{
  // He walks away from the lens to a seat behind him, then sits facing -z.
  const view=open(), now={...scene([{x:-60,y:36,z:-330}]),urgent:true,seat:{x:0,z:-250,fx:0,fz:-1}};
  let cuts=0;
  for(let i=0;i<60*10;i++){
    const k=Math.min(1,i/150);
    now.head.z=-250*k;now.fz=-1;
    if(k===1){now.seat=null;now.head.y=118;}
    view.tick(1/60,now,{allowed:true,moving:false});cuts+=view.cut;now.urgent=false;
  }
  assert.ok(view.on);assert.equal(cuts,1);
  assert.ok(view.shot.eye.z<now.head.z,'before him, not behind him');
});
test('while he strokes a dog the lens is lower than when he stands with them',()=>{
  const high=open(), low=open(), now=scene();
  run(high,{...now,urgent:true},3);run(low,{...now,urgent:true,low:true},3);
  assert.ok(low.on&&high.on);assert.ok(low.shot.eye.y<=130&&low.shot.eye.y<high.shot.eye.y,`${low.shot.eye.y} ${high.shot.eye.y}`);
});
test('the petting view is planned round the dog he pets, not round where he still looks',()=>{
  // He looks towards +z; she already stands before his feet on the other side, the other dog waits apart.
  const view=open(), now={...scene([{x:0,y:36,z:-60,pet:true},{x:90,y:36,z:-90}]),fx:0,fz:1,urgent:true,greets:true,low:true};
  run(view,now,3);
  assert.ok(view.on);
  const x=view.shot.eye.x-now.head.x,z=view.shot.eye.z-now.head.z,front=-z/Math.hypot(x,z);
  const right=x/Math.hypot(x,z);   // he reaches towards -z
  assert.ok(right>0,`from the side where his hand does not cover her head: ${right.toFixed(2)}`);
  assert.ok(front>-.2&&front<.85,`from the side, not over her back or his: ${front.toFixed(2)}`);
});
// Film 12/29: 莎拉 walked round behind him just after the cut and stayed unseen for three seconds.
test('called: a dog that goes out of sight right after the cut is seen again in under two seconds, by one more cut',()=>{
  let from=null;
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[],
    ownerBlocks:(e,p)=>!!from&&p.x===90&&Math.hypot(e.x-from.x,e.z-from.z)<150});
  const now={...scene([{x:0,y:36,z:60,pet:true},{x:90,y:36,z:-20}]),urgent:true,low:true,hold:2};
  run(view,now,2.1);assert.ok(view.on);
  from={x:view.shot.eye.x,z:view.shot.eye.z};
  let seen=0,cuts=0;
  for(let i=1;i<=240;i++){view.tick(1/30,now,{allowed:true,moving:false});cuts+=view.cut;
    if(!seen&&Math.hypot(view.shot.eye.x-from.x,view.shot.eye.z-from.z)>=150)seen=i/30;}
  assert.ok(seen>0&&seen<2,`${seen} s`);assert.ok(cuts<=1,`${cuts} cuts`);
});
test('his legs hide a dog too, not only what is under his face',()=>{
  // Film 12/29: his face 15 cm to the left of his legs, 莎拉 behind them, and the lens took them for clear.
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[],ownerBlocks:life.ownerBlocks});
  const now={...scene([{x:-36,y:36,z:38},{x:30,y:36,z:-8}]),head:{x:0,y:160,z:0},legs:{x:15,z:4},fx:-.9,fz:.4,urgent:true,greets:true};
  run(view,now,2);assert.ok(view.on);
  for(const d of now.dogs)assert.ok(!life.ownerBlocks(view.shot.eye,d,{x:15,y:160,z:4}),`${d.x} behind his legs`);
});
test('a dog held up on her way does not make the lens change for the place it already has',()=>{
  // Gate 12/29: the picture went dark and came back unchanged, every two or three seconds.
  let rnd=77;const dice=()=>(rnd=rnd*48271%2147483647)/2147483647;
  for(const low of [true,false])for(let k=0;k<40;k++){
    const boxes=Array.from({length:14},()=>{const x=dice()*440-220,z=dice()*440-220;return {min:{x:x-20,y:0,z:z-20},max:{x:x+20,y:40+dice()*160,z:z+20}};});
    const view=createFamilyView({clear:()=>1,inside:(x,z)=>Math.abs(x)<220&&Math.abs(z)<220,boxes:()=>boxes,ownerBlocks:life.ownerBlocks});
    const now={...scene([{x:60,y:36,z:0,pet:low},{x:dice()*400-200,y:36,z:dice()*400-200,going:true,tx:-60,tz:100}]),fx:1,fz:0,urgent:true,greets:true,low,hold:low?2:3};
    let last=null;
    for(let i=0;i<600;i++){
      view.tick(1/30,now,{allowed:true,moving:false});
      if(view.cut){const e=view.shot.eye;assert.ok(!last||Math.hypot(e.x-last.x,e.y-last.y,e.z-last.z)>30,`room ${k}, ${(i/30).toFixed(1)} s`);last={...e};}
    }
  }
});
test('a dog about to hop up where this view loses her: the lens has moved before she is there',()=>{
  const view=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[],ownerBlocks:life.ownerBlocks});
  const now=scene([{x:70,y:36,z:60}]);now.legs={x:0,z:0};
  run(view,now,HOLD+6);assert.ok(view.on);
  // Her place will be straight behind his body, seen from where the lens stands now.
  const e=view.shot.eye,far=Math.hypot(e.x,e.z),d=now.dogs[0];
  d.going=true;d.tx=-e.x/far*45;d.tz=-e.z/far*45;d.up=42;d.ty=78;
  assert.equal(run(view,now,3),1,'one change while she is still on the floor');
  const s=view.shot.eye,line=Math.abs(s.x*d.tz-s.z*d.tx)/Math.hypot(s.x-d.tx,s.z-d.tz);
  assert.ok(line>18,'and he is not before her there: '+line.toFixed(0)+' cm');
  // On the floor (no rise) the same way is no reason to change.
  const calm=createFamilyView({clear:()=>1,inside:()=>true,boxes:()=>[],ownerBlocks:life.ownerBlocks}),still=scene([{x:70,y:36,z:60}]);
  still.legs={x:0,z:0};run(calm,still,HOLD+6);
  Object.assign(still.dogs[0],{going:true,tx:-e.x/far*45,tz:-e.z/far*45,up:0,ty:36});
  assert.equal(run(calm,still,3),0);
});

// By the kitchen counter, no dog about, his own camera behind a wall: a cut to the front view and back every 4 s.
test('with no dog about, a camera that cannot see him is not given back to',()=>{
  const wall=-100;   // between the camera behind him and him
  const view=createFamilyView({clear:(x,z,dx,dz)=>z<wall&&z+dz>wall?(wall-z)/dz:1,inside:(x,z)=>z>wall,boxes:()=>[]});
  const now=scene([]);
  let changes=0,was=false;
  for(let i=0;i<60*60;i++){view.tick(1/60,now,{allowed:true,moving:false});if(view.on!==was){changes++;was=view.on;}}
  assert.equal(changes,1,'taken once and kept');
});
