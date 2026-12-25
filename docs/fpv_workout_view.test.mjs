import { test } from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import { createFormView } from './fpv_workout.js';
import { envelope, rateView, boxEntry } from './fpv_workout_view.js';
import { FITNESS, WARMUP, movePose, makePose } from './avatar_exercise.js';
import {wallFraction} from './fpv_orbit.js';

const point={x:0,y:0}, origin={x:0,z:0}, yaw=Math.PI, tan=Math.tan(73*Math.PI/360), aspect=4/3;
const normal={dx:0,dz:-300,y:200,targetX:0,targetY:90,targetZ:0};
const still={yaw:0,pitch:0,scale:1};
const move=(id,time=0)=>({active:true,move:id,pose:movePose(makePose(),[...FITNESS,...WARMUP].find(m=>m.id===id),time)});
const shoot=(view,id,extra={})=>view.frame(normal,{state:move(id),dt:1/60,point,origin,yaw,aspect,tan,
  orbit:still,clip:()=>1,...extra});

test('automatic movement stays within 5 cm per frame after touch and across moves',()=>{
  const probe=fileURLToPath(new URL('../tools/fpv_framing_probe.mjs',import.meta.url));
  const run=spawnSync(process.execPath,[probe],{encoding:'utf8'});
  assert.equal(run.status,0,run.stderr);
  for(const row of JSON.parse(run.stdout)){
    // Pinching changes eye distance and may crop the body by request.
    assert.ok(row.maxJump<=5.000001,JSON.stringify(row));
    // Explicit zoom may crop; travel is still checked above.
    if(!row.input.scale) assert.deepEqual(row.clips,[],JSON.stringify(row));
  }
});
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

test('a wall-shortened standing shot stays below a steep overhead angle on iPad',()=>{
  for(const aspect of [4/3,3/4]){
    const view=createFormView();
    const v=settle(view,'squat',{aspect,still:true,clip:()=>.25},1);
    const distance=Math.hypot(v.dx-v.targetX,v.dz-v.targetZ);
    assert.ok(v.y-v.targetY<=distance*.48+1e-6, 'height over boom '+aspect);
  }
});

test('viewer pitch remains available when the automatic height is capped',()=>{
  const measure=pitch=>{
    const v=settle(createFormView(),'squat',{still:true,clip:()=>.5,orbit:{...still,pitch}},1);
    const r=Math.hypot(v.dx-v.targetX,v.dz-v.targetZ);
    return Math.atan2(v.y-v.targetY,r);
  };
  assert.ok(measure(.6)>measure(0)+.25);
});

test('automatic interpolation does not cross a wall on the way between moves',()=>{
  const walls=[{x0:-500,y0:-350,x1:500,y1:-350,t:12}];
  const clip=(p,x,z,soft)=>wallFraction(walls,p,x,z,soft);
  const view=createFormView();
  let last=normal;
  for(const id of ['squat','pushup','shoulderRoll','plank','squat']){
    for(let i=0;i<120;i++){
      const v=shoot(view,id,{clip});
      if(!view.cut) assert.equal(clip({x:last.dx,y:last.dz},v.dx-last.dx,v.dz-last.dz),1);
      last=v;
    }
  }
});

test('touch rotates the current shot without reselecting it, then cancel and repeat settle',()=>{
  const bearing=v=>Math.atan2(v.dx-v.targetX,v.dz-v.targetZ);
  const diff=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
  for(const aspect of [4/3,3/4]){
    const view=createFormView();let reads=0;
    const boxes=()=>{reads++;return [];};
    const a=settle(view,'squat',{aspect,boxes},120);
    const b=shoot(view,'squat',{aspect,boxes,orbit:{...still,yaw:.3}});
    assert.ok(Math.abs(diff(bearing(b),bearing(a))+.3)<.03);
    assert.equal(reads,1);
    let v=b;
    for(let i=0;i<120;i++)v=view.frame(normal,{state:{active:false},dt:1/60,point,origin,yaw,
      aspect,tan,orbit:still,clip:()=>1,boxes});
    assert.deepEqual(v,normal);
    const again=settle(view,'squat',{aspect,boxes,still:true},1);
    assert.ok(Number.isFinite(again.y));
    assert.equal(reads,2);
  }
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

test('automatic floor views stay low while a viewer can still tilt them',()=>{
  for(const aspect of [4/3,3/4]) for(const id of ['pushup','plank']){
    const view=createFormView();
    const v=shoot(view,id,{aspect,clip:()=>.5,still:true});
    const slope=v=>(v.y-v.targetY)/Math.hypot(v.dx-v.targetX,v.dz-v.targetZ);
    assert.ok(slope(v)<=.60,id+' automatic slope '+slope(v));
    const tilted=shoot(view,id,{aspect,clip:()=>.5,still:true,orbit:{...still,pitch:.6}});
    assert.ok(slope(tilted)>slope(v)+.2,id+' viewer tilt');
  }
});

function outsideCount(v,id,aspect) {
  const dx=v.targetX-v.dx,dy=v.targetY-v.y,dz=v.targetZ-v.dz;
  const l=Math.hypot(dx,dy,dz)||1,h=Math.hypot(dx,dz)||1;
  const rx=-dz/h,rz=dx/h,ux=-rz*dy/l,uy=h/l,uz=rx*dy/l;
  let count=0;
  for(const p of envelope(id).points){
    const x=p.s-v.dx,y=p.u-v.y,z=p.f-v.dz,depth=(x*dx+y*dy+z*dz)/l;
    if(depth<=0||Math.abs(x*rx+z*rz)>depth*tan*aspect||Math.abs(x*ux+y*uy+z*uz)>depth*tan) count++;
  }
  return count;
}

test('front transition clears the cabinet and keeps touch within the baseline travel',async()=>{
  const E=await import('./avatar_exercise.js');
  const {followPose}=await import('./fpv_orbit.js');
  const moves=new Map(['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA']
    .flatMap(k=>E[k]).map(m=>[m.id,m]));
  const sequence=['squat','pushup','plank','shoulderRoll','lunge','squat'].map(id=>moves.get(id));
  const box={min:{x:-45,y:0,z:-135},max:{x:45,y:145,z:-85}};
  const walls=[{x0:-500,y0:-180,x1:500,y1:-180,t:12,h:250}];
  const clip=(p,x,z,s)=>wallFraction(walls,p,x,z,s);
  for(const [input,baseline] of [[{},10.02],[{yaw:.3},48.83],[{scale:1.2},27.65],[{pitch:.6},100.71]]){
    const view=createFormView();view.setMode('front');
    const orbit={...still,panX:0,panY:0,kept:1};
    let last=null,travel=0,hidden=0,frame=0,inputTravel=0;const outside={};
    for(const [index,move] of sequence.entries())for(let i=0;i<240;i++){
      if(index===0&&i===60)Object.assign(orbit,input);
      const normal=followPose({point,yaw,orbit,walls,smartCamera:true});
      const pose=E.movePose(E.makePose(),move,i/60);
      const v=view.frame(normal,{state:{active:true,move:move.id,pose},dt:1/60,point,origin,yaw,
        orbit,clip,aspect,tan,boxes:()=>i<120?[box]:[]});
      outside[move.id]=(outside[move.id]||0)+outsideCount(v,move.id,aspect);
      const eye={x:v.dx,y:v.y,z:v.dz};
      if(last){
        const d=Math.hypot(eye.x-last.x,eye.y-last.y,eye.z-last.z);
        if(frame===60 && Object.keys(input).length) inputTravel=d;
        else travel=Math.max(travel,d);
      }
      frame++;
      if(i<120)for(const p of envelope(move.id).points){
        const d=[p.s-eye.x,p.u-eye.y,p.f-eye.z],len=Math.hypot(...d);
        if(boxEntry(box,eye,...d.map(x=>x/len))<len-6)hidden++;
      }
      last=eye;
    }
    assert.ok(travel<=5.000001,JSON.stringify({input,travel,baseline}));
    assert.ok(inputTravel<=baseline+6,JSON.stringify({input,inputTravel,baseline}));
    assert.ok(hidden<=1498,JSON.stringify({input,hidden}));
    const limits=!Object.keys(input).length?{pushup:120,lunge:72}:
      input.yaw?{pushup:96,lunge:48}:input.scale?{pushup:272,lunge:2988}:{pushup:124};
    for(const [id,n] of Object.entries(outside))
      if(!input.scale) assert.ok(n<=(limits[id]||0),JSON.stringify({input,id,n,limit:limits[id]||0}));
  }
});

test('follow shoulder roll has no more outside landmarks than main',async()=>{
  const E=await import('./avatar_exercise.js'),{followPose}=await import('./fpv_orbit.js');
  const moves=new Map(['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA']
    .flatMap(k=>E[k]).map(m=>[m.id,m]));
  const walls=[{x0:-500,y0:-180,x1:500,y1:-180,t:12,h:250}];
  const box={min:{x:-45,y:0,z:-135},max:{x:45,y:145,z:-85}};
  const clip=(p,x,z,s)=>wallFraction(walls,p,x,z,s);
  const view=createFormView();view.setMode('follow');
  const orbit={...still,panX:0,panY:0,kept:1};
  const outside={};
  for(const id of ['squat','pushup','plank','shoulderRoll','lunge','squat'])for(let i=0;i<240;i++){
    const normal=followPose({point,yaw,orbit,walls,smartCamera:true});
    const pose=E.movePose(E.makePose(),moves.get(id),i/60);
    const v=view.frame(normal,{state:{active:true,move:id,pose},dt:1/60,point,origin,yaw,
      orbit,clip,aspect,tan,boxes:()=>i<120?[box]:[]});
    outside[id]=(outside[id]||0)+outsideCount(v,id,aspect);
  }
  for(const [id,n] of Object.entries(outside))
    assert.ok(n<=(id==='shoulderRoll'?516:0),JSON.stringify({id,n}));
});

test('open-room automatic aim changes remain continuous for each input',async()=>{
  const E=await import('./avatar_exercise.js'),{followPose}=await import('./fpv_orbit.js');
  const moves=[...new Map(['FITNESS','WARMUP','STRETCH','MOBILITY','BADUANJIN','DYNAMIC','TAICHI','YOGA']
    .flatMap(k=>E[k]).map(m=>[m.id,m])).values()];
  for(const [input,limit] of [[{},1.8752],[{yaw:.3},1.8752],[{scale:1.2},1.8741],[{pitch:.28},1.7041],[{pitch:.6},1.5987],[{pitch:.73},1.5987]]){
  const orbit={...still,panX:0,panY:0,kept:1},view=createFormView();
  let last=null;
  for(const [mi,m] of moves.entries())for(let i=0;i<90;i++){
    if(mi===0&&i===30)Object.assign(orbit,input);
    const pose=E.movePose(E.makePose(),m,i/60);
    const normal=followPose({point,yaw:0,orbit,walls:[],smartCamera:true});
    const v=view.frame(normal,{state:{active:true,move:m.id,pose},dt:1/60,point,origin,yaw:0,
      orbit,clip:()=>1,aspect:3/4,tan});
    const dir=[v.targetX-v.dx,v.targetY-v.y,v.targetZ-v.dz];
    if(last&&!(mi===0&&i===30)){
      const dot=dir.reduce((s,x,j)=>s+x*last[j],0)/(Math.hypot(...dir)*Math.hypot(...last));
      assert.ok(Math.acos(Math.min(1,Math.max(-1,dot)))*180/Math.PI<=limit+.0001,m.id+'/'+i);
    }
    last=dir;
  }
  }
});

test('viewer zoom scales the fitted shot on standing and floor moves',()=>{
  for(const aspect of [4/3,3/4])for(const id of ['squat','pushup']){
    const distance=scale=>{
      const v=settle(createFormView(),id,{aspect,still:true,orbit:{...still,scale}},1);
      return Math.hypot(v.dx-v.targetX,v.dz-v.targetZ,v.y-v.targetY);
    };
    const neutral=distance(1);
    for(const scale of [.5,.7,1.3,1.7,2.4])
      assert.ok(Math.abs(distance(scale)*scale-neutral)<1e-6,JSON.stringify({aspect,id,scale}));
  }
});

test('blocked view buttons reach their clear endpoint after a tap or move change',()=>{
  const box={min:{x:-20,y:0,z:-135},max:{x:20,y:200,z:-95}};
  const bearing=v=>Math.atan2(v.dx-v.targetX,v.dz-v.targetZ);
  for(const [from,to] of [['side','front'],['side','coach'],['front','side']])
    for(const change of [false,true]){
      const view=createFormView(),open=createFormView();
      view.setMode(from);open.setMode(from);
      settle(view,'squat',{boxes:()=>[box]},120);
      settle(open,'squat',{},120);
      view.setMode(to);open.setMode(to);
      const id=change?'lunge':'squat';
      const end=settle(view,id,{boxes:()=>[box]},600);
      const wanted=settle(open,id,{},600);
      const delta=Math.atan2(Math.sin(bearing(end)-bearing(wanted)),Math.cos(bearing(end)-bearing(wanted)));
      assert.ok(Math.abs(delta)<3*Math.PI/180,JSON.stringify({from,to,change,degrees:delta*180/Math.PI}));
    }
});
