import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFormView } from './fpv_workout.js';
import { envelope, rateView } from './fpv_workout_view.js';
import { FITNESS, movePose, makePose } from './avatar_exercise.js';

const point={x:0,y:0}, origin={x:0,z:0}, yaw=Math.PI, tan=Math.tan(73*Math.PI/360), aspect=4/3;
const normal={dx:0,dz:-300,y:200,targetX:0,targetY:90,targetZ:0};
const still={yaw:0,pitch:0,scale:1};
const move=(id,time=0)=>({active:true,move:id,pose:movePose(makePose(),FITNESS.find(m=>m.id===id),time)});
const shoot=(view,id,extra={})=>view.frame(normal,{state:move(id),dt:1/60,point,origin,yaw,aspect,tan,
  orbit:still,clip:()=>1,...extra});
const settle=(view,id,extra,frames=300)=>{let v;for(let i=0;i<frames;i++)v=shoot(view,id,extra);return v;};
const rate=(v,id,boxes)=>{
  const body=envelope(id).points.map(p=>({x:-p.s*Math.cos(yaw)+p.f*Math.sin(yaw),y:p.u,z:-p.s*Math.sin(yaw)-p.f*Math.cos(yaw)}));
  return rateView({eye:{x:v.dx,y:v.y,z:v.dz},target:{x:v.targetX,y:v.targetY,z:v.targetZ},tan,aspect,boxes,body});
};
// A cabinet panel between the usual workout camera and him, to one side.
function cabinet(id) {
  const v=settle(createFormView(),id);
  const x=v.dx*.62+v.targetX*.38, z=v.dz*.62+v.targetZ*.38, across=Math.hypot(v.dx-v.targetX,v.dz-v.targetZ);
  const sx=-(v.dz-v.targetZ)/across*55, sz=(v.dx-v.targetX)/across*55;
  return [{min:{x:x+sx-28,y:0,z:z+sz-28},max:{x:x+sx+28,y:130,z:z+sz+28}}];
}

test('furniture close to the workout lens moves the shot instead of filling the picture',()=>{
  for (const id of ['squat','pushup','lunge']) {
    const boxes=cabinet(id);
    const before=rate(settle(createFormView(),id),id,boxes);
    assert.ok(before.near>.1,id+' fixture covers '+before.near);
    const after=rate(settle(createFormView(),id,{boxes:()=>boxes}),id,boxes);
    assert.ok(after.near<=.1,id+' near '+after.near);
    assert.equal(after.out,0,id+' out of frame');
    assert.equal(after.covered,0,id+' hidden');
  }
});

test('the furniture choice is made at move changes, eases in, and leaves a steered camera alone',()=>{
  let reads=0;
  const squat=cabinet('squat'), boxes=()=>{reads++;return squat;};
  const view=createFormView();
  settle(view,'squat',{boxes},120);
  assert.equal(reads,1);
  let last=shoot(view,'squat',{boxes}), worst=0;
  for (const id of ['lunge','pushup','squat']) for (let i=0;i<200;i++) {
    const v=shoot(view,id,{boxes});
    worst=Math.max(worst,Math.hypot(v.dx-last.dx,v.dz-last.dz,v.y-last.y));last=v;
  }
  assert.equal(reads,4);
  assert.ok(worst<14,'largest 60Hz movement '+worst);
  // Two fingers or a drag: the same view as with no furniture at all.
  const orbit={yaw:.4,pitch:0,scale:1,panX:0,panY:0};
  assert.deepEqual(settle(createFormView(),'squat',{boxes,orbit}),settle(createFormView(),'squat',{orbit}));
  assert.equal(reads,4);
});

test('the frame the chooser checks covers raised hands and the planted shoes',()=>{
  const reach=envelope('reach').points, plank=envelope('plank');
  assert.ok(Math.max(...reach.map(p=>p.u))>195);
  assert.ok(Math.min(...reach.map(p=>p.u))<=2);
  assert.equal(plank.floor,1);
  assert.ok(Math.max(...plank.points.map(p=>p.f))-Math.min(...plank.points.map(p=>p.f))>130);
});

test('coach presets show front, side and diagonal, and dragging survives the preset',()=>{
  const bearing=v=>Math.atan2(v.dx-v.targetX,v.dz-v.targetZ);
  const angleDiff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  for (const [mode,expected] of [['front',Math.PI],['side',Math.PI/2],['coach',3*Math.PI/4]]) {
    const view=createFormView(); view.setMode(mode);
    const a=settle(view,'squat',{still:true},1);
    assert.ok(Math.abs(angleDiff(bearing(a),expected-yaw))<.02,mode);
    const b=settle(view,'squat',{still:true,orbit:{...still,yaw:.4}},1);
    assert.ok(Math.abs(angleDiff(bearing(b),bearing(a))+.4)<.02,mode+' drag');
    const c=settle(view,'squat',{still:true,orbit:{...still,yaw:.4}},1);
    assert.deepEqual(b,c,mode+' retained');
  }
});

test('follow returns to the supplied orbit even for floor exercises',()=>{
  const view=createFormView(); view.setMode('front');
  settle(view,'pushup',{still:true},1);
  view.setMode('follow');
  assert.deepEqual(settle(view,'pushup',{still:true},1),normal);
});

const lib=process.env.HOME3D_THREE_MODULE;
test('a cabinet the lens passes behind is handed to the fade, then released',{skip:!lib&&'needs Three'},async()=>{
  const T=await import(lib), {createLensGuard}=await import('./camera_occlusion.js');
  const camera=new T.PerspectiveCamera(73,aspect,1,2000);
  camera.position.set(0,130,300);
  const cabinet=new T.Group(), panel=new T.Mesh(new T.BoxGeometry(70,150,10));
  panel.position.set(-60,75,230);cabinet.add(panel);
  const guard=createLensGuard(T,camera,()=>[cabinet]), chest=new T.Vector3(0,90,0);
  assert.deepEqual(guard.crowding(chest),[panel]);
  cabinet.position.x=-400;
  assert.deepEqual(guard.crowding(chest),[]);
});

test('all three coach presets frame the full movement envelope on landscape iPad', async()=>{
  const sets=await import('./avatar_exercise.js');
  const movements=new Map(['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA']
    .flatMap(k=>sets[k]).map(m=>[m.id,m]));
  movements.set('jog',{id:'jog',seconds:2});
  const missed=[];
  for(const [id,m] of movements)for(const mode of ['front','side','coach']){
    const view=createFormView();
    view.setMode(mode);
    const state={active:true,move:id,pose:movePose(makePose(),m,0)};
    const frame=view.frame(normal,{state,dt:1/60,point,origin,yaw,aspect,tan,
      orbit:still,clip:()=>1,boxes:()=>[],dogs:[],still:true});
    const score=rate(frame,id,[]);
    if(score.out>0)missed.push(mode+'/'+id);
  }
  assert.equal(missed.length,0,missed.join(', '));
});

test('cramped floor follow reframes only the untouched orbit',()=>{
  const close={...normal,dz:-145};
  const frame=orbit=>{
    const view=createFormView();
    view.setMode('follow');
    return view.frame(close,{state:move('pushup',1),dt:.1,point,origin,yaw,aspect,tan,
      orbit,clip:()=>1,still:true});
  };
  assert.notDeepEqual(frame(still),close);
  for(const change of [{yaw:.1},{pitch:.1},{scale:1.1},{panX:2}])
    assert.deepEqual(frame({...still,...change}),close);
});

test('a boom short by the remembered zoom is the viewer’s choice; the room’s own short boom still reframes',()=>{
  const view=(dz,kept)=>{
    const form=createFormView();
    form.setMode('follow');
    const from={...normal,dz};
    return {from,to:form.frame(from,{state:move('pushup',1),dt:.1,point,origin,yaw,aspect,tan,
      orbit:{...still,kept},clip:()=>1,still:true})};
  };
  for(const [dz,kept] of [[-250,1.2],[-145,2]]){const v=view(dz,kept);assert.deepEqual(v.to,v.from,dz+' at '+kept);}
  for(const [dz,kept] of [[-145,1],[-100,1.2],[-145,.8]]){const v=view(dz,kept);assert.notDeepEqual(v.to,v.from,dz+' at '+kept);}
});

test('half-speed auto shot widens gently and returns to the normal workout shot',()=>{
  const view=createFormView(), state={...move('squat'),playback:{rate:1}};
  const normalShot=settle(view,'squat',{state});
  state.playback.rate=.5;
  const slow=settle(view,'squat',{state});
  const distance=v=>Math.hypot(v.dx-v.targetX,v.y-v.targetY,v.dz-v.targetZ);
  assert.ok(distance(slow)>distance(normalShot));
  assert.equal(rate(slow,'squat',[]).out,0);
  state.playback.rate=1;
  const back=settle(view,'squat',{state});
  assert.ok(Math.abs(distance(back)-distance(normalShot))<.01);
});

test('drag after pinch remains direct and 0.9 zoom-out does not crop the automatic squat',()=>{
  const view=createFormView(), orbit={yaw:0,pitch:0,scale:1,panX:0,panY:0};
  settle(view,'squat',{orbit});
  orbit.scale=.9;
  const wide=settle(view,'squat',{orbit});
  assert.equal(rate(wide,'squat',[]).out,0);
  let last=wide;
  for(let i=1;i<=30;i++){
    orbit.yaw=Math.PI*i/30;
    const v=shoot(view,'squat',{orbit});
    last=v;
  }
  const end=settle(view,'squat',{orbit});
  assert.ok(Math.hypot(last.dx-end.dx,last.y-end.y,last.dz-end.dz)<.1);
});

test('after the viewer steers nothing eases: slow motion, speed change and a drag mid-transition',()=>{
  const gestures=[{yaw:.4},{pitch:.2},{scale:1.3},{panX:30,panY:10}];
  const still60=(view,id,state,orbit,label)=>{
    const first=shoot(view,id,{state,orbit});
    for(let i=0;i<120;i++)assert.deepEqual(shoot(view,id,{state,orbit}),first,label);
    return first;
  };
  // Settled in slow motion, and 0.2 s into starting or leaving it.
  for(const [from,to,frames] of [[.5,.5,0],[1,.5,12],[.5,1,12]]) for(const gesture of gestures){
    const view=createFormView(), state={...move('squat'),playback:{rate:from}}, orbit={...still,panX:0,panY:0};
    settle(view,'squat',{state,orbit});
    state.playback.rate=to;
    for(let i=0;i<frames;i++)shoot(view,'squat',{state,orbit});
    Object.assign(orbit,gesture);
    const label=JSON.stringify(gesture)+' '+from+'>'+to;
    const left=still60(view,'squat',state,orbit,label);
    state.playback.rate=to===.5?1:.5;
    assert.deepEqual(still60(view,'squat',state,orbit,label+' speed'),left,label+' speed');
  }
  // Right after a move change, then back to the automatic view.
  const view=createFormView(), orbit={...still};
  settle(view,'squat',{orbit});
  for(let i=0;i<12;i++)shoot(view,'pushup',{orbit});
  orbit.yaw=.4;
  still60(view,'pushup',move('pushup'),orbit,'move change');
  const auto=settle(view,'pushup',{orbit:still}), want=settle(createFormView(),'pushup');
  assert.ok(Math.hypot(auto.dx-want.dx,auto.y-want.y,auto.dz-want.dz)<.1);
});
