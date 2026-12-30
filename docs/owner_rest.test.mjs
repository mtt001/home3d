import { applyKitchenPhoto } from './kitchen_photo.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadFigure } from '../tools/figure_fixture.mjs';
import { createLife, station, storyAt } from './owner_life.js';
import { createNav } from './fpv_nav.js';
const M = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
applyKitchenPhoto(M.furniture);
const nav = createNav(M, () => M.furniture);
const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE) && 'no Three.js';
function runtime(begin) {
  const win = globalThis.window, doc = globalThis.document;
  try {
    globalThis.window = { addEventListener() {} };
    globalThis.document = { createElement: () => ({ style: {} }) };
    return createLife({ host: { append() {}, dataset: {} }, begin, stop() {}, select: storyAt });
  } finally { globalThis.window = win; globalThis.document = doc; }
}

const base={visible:true,x:0,z:0,yaw:0,dt:1/60,freeWalk:true};
test('empty hands meet the actual hanging trousers at different seat heights',{skip},async t=>{
  const {avatar:a,THREE:T}=await loadFigure('real');
  const hand=a.root.getObjectByName('owner-hands'),cloth=a.root.getObjectByName('real-trousers');
  const posed=m=>Array.from({length:m.geometry.attributes.position.count},(_,i)=>
    m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld));
  const ray=new T.Ray(undefined,new T.Vector3(0,-1,0)),hit=new T.Vector3();
  function clearance(){
    a.root.updateMatrixWorld(true);
    const v=posed(cloth),ix=cloth.geometry.index.array,points=posed(hand),gap=[Infinity,Infinity];
    // Project onto the top triangle in each column, even if the hand is
    // already below the surface. The lowest point is not always the pad.
    for(let i=0;i<ix.length;i+=3){
      const A=v[ix[i]],B=v[ix[i+1]],C=v[ix[i+2]];
      if(Math.max(A.y,B.y,C.y)<50)continue;
      const x=Math.min(A.x,B.x,C.x),X=Math.max(A.x,B.x,C.x);
      const z=Math.min(A.z,B.z,C.z),Z=Math.max(A.z,B.z,C.z);
      for(const p of points){
        if(p.x<x||p.x>X||p.z<z||p.z>Z)continue;
        ray.origin.set(p.x,150,p.z);
        const side=Number(p.x>0);
        if(ray.intersectTriangle(A,B,C,false,hit))gap[side]=Math.min(gap[side],p.y-hit.y);
      }
    }
    return gap;
  }
  // A prior seated activity leaves the planner allocated. Returning later
  // with empty hands must still use the fitted lap, even on a flat chair.
  const read=station('read',M.furniture,nav,nav.spawn());
  a.update({...base,seated:true,life:{...read,id:'read',t:1,weight:1}});
  for(const seatOffset of [-10,0,1,5,7,10.5,13.5]){
    a.hide();
    for(let i=0;i<120;i++)a.update(base);
    for(let i=0;i<=300;i++){
      a.update({...base,seated:true,seatOffset});
      if(i>=120&&i%60===0){
        const gap=clearance();
        t.diagnostic([seatOffset,i,...gap.map(v=>v.toFixed(3))].join(' '));
        assert.ok(gap.every(v=>v>=-.3&&v<=.6),'clearance '+gap);
      }
    }
  }
});

test('both wrists enter and leave real prop commands smoothly at 60 Hz',{skip},async t=>{
  const {avatar:a,THREE:T,bone}=await loadFigure('real');
  const hands=['palml','palmr'].map(bone);
  const sample=()=>hands.map(b=>[b.getWorldPosition(new T.Vector3()),b.getWorldQuaternion(new T.Quaternion())]);
  for(const id of ['coffee','drink','brush','phone']){
    const spot=station(id,M.furniture,nav,nav.spawn()),life=runtime(()=>({...spot,path:[]}));
    const input={...base,x:spot.end.x,z:spot.end.y,yaw:spot.yaw};
    a.hide();
    for(let i=0;i<100;i++)a.update(input);
    let prev=sample(),distance=0,angle=0,started=false;
    assert.ok(life.ask(id));
    for(let f=0;f<250;f++){
      if(f===150)life.cancel();
      life.tick(base.dt,true,false);
      started||=life.pose?.id===id;
      a.update({...input,life:life.pose});
      const now=sample();
      for(const [j,[v,q]] of now.entries()){
        distance=Math.max(distance,v.distanceTo(prev[j][0]));
        angle=Math.max(angle,q.angleTo(prev[j][1])*180/Math.PI);
      }
      prev=now;
    }
    t.diagnostic([id,distance,angle].join(' '));
    assert.ok(started&&!life.pose&&distance<=2.5&&angle<=6,id);
  }
});

test('real standing and walking arms hang by the seam, little finger curls most',{skip},async()=>{
  const {avatar:a,bone,THREE:T}=await loadFigure('real');
  const at=name=>bone(name).getWorldPosition(new T.Vector3());
  for(const walking of [false,true]){
    a.hide();
    const drift=[[],[]];
    for(let i=0;i<360;i++){
      const dist=walking?i*1.8:0;
      a.update({...base,walking,z:-dist,walkDistance:dist});
      if(i<120)continue;
      const across=at('upperlegr').sub(at('upperlegl')).setY(0).normalize();
      const forward=new T.Vector3(across.z,0,-across.x);
      for(const [j,s] of ['l','r'].entries()){
        const hand=bone('palm'+s).getWorldQuaternion(new T.Quaternion());
        const upper=at('lowerarm'+s).sub(at('upperarm'+s)).normalize();
        const angle=Math.asin(upper.dot(across))*(j?1:-1)*180/Math.PI;
        assert.ok(angle>=3&&angle<=8,'arm '+angle);
        const palm=new T.Vector3(0,0,-1).applyQuaternion(hand);
        assert.ok(palm.dot(across)*(j?-1:1)>.92);
        assert.ok(at('thumb1'+s).sub(at('palm'+s)).normalize().dot(forward)>.7);
        drift[j].push(palm.dot(forward));
        const inverse=hand.invert();
        let prev=0;
        for(let f=0;f<4;f++){
          const key='fseg-'+s+'-'+f+'-';
          const dir=at(key+'c').sub(at(key+'a')).applyQuaternion(inverse);
          const curl=Math.atan2(-dir.z,dir.y);
          assert.ok(curl>prev&&curl<.9,'finger '+f+' '+curl);
          prev=curl;
        }
      }
    }
    if(!walking)for(const d of drift){
      const span=Math.max(...d)-Math.min(...d);
      assert.ok(span>.01&&span<.07,'small wrist drift '+span);
    }
  }
});

test('cap crown encloses the pressed scalp and leaves the side and back locks visible',{skip},async()=>{
  const {avatar:a,THREE:T}=await loadFigure('real');
  a.setGear({cap:true,pack:false});
  a.update(base);
  const head=a.root.getObjectByName('owner-v7-r5'),cap=a.root.getObjectByName('hike-cap');
  const shader={...T.ShaderLib.standard,uniforms:{}};
  head.material.onBeforeCompile(shader);
  const radius=Number(shader.vertexShader.match(/min\(1\.,(\.\d+)\/max\(r,/)[1]);
  const center=new T.Vector3(0,.1,.045),size=new T.Vector3(.4967,.575,.4773);
  const local=v=>head.worldToLocal(cap.localToWorld(v)).sub(center).divide(size);
  const g=cap.geometry,tri=new T.Triangle(),plane=new T.Plane();
  // The cap's first 12 rows of 36 quads form the crown; the visor and
  // button are separate surfaces. Check each face, not just its vertices.
  for(let i=0;i<12*36*6;i+=3){
    for(const [j,v] of [tri.a,tri.b,tri.c].entries())
      local(v.fromBufferAttribute(g.attributes.position,g.index.getX(i+j)));
    if(tri.getArea()>1e-8)assert.ok(Math.abs(tri.getPlane(plane).constant)>radius);
  }
  const {position:p,aDetail:d,aZone:z}=head.geometry.attributes;
  let sides=0,back=0,roots=0;
  for(let i=0;i<p.count;i++){
    if(d.getW(i)>=-.5||d.getW(i)<=-1.5)continue;
    if(z.getZ(i)>0&&z.getZ(i)<.06)roots++;
    if(p.getY(i)>.13)continue;
    if(p.getZ(i)<-.2)back++;
    else if(Math.abs(p.getX(i))>.32)sides++;
  }
  assert.ok(roots>100&&sides>100&&back>100,[roots,sides,back].join(' '));
});

test('wake cancellation releases the corrected arm through the last fade frame',{skip},async t=>{
  const {avatar:a,THREE:T,bone}=await loadFigure('real');
  const elbow=bone('lowerarmr'),hand=bone('palmr');
  const spot=station('wake',M.furniture,nav,nav.spawn());
  for(const fps of [30,60])for(const stop of [.5,1,1.5])for(const replace of [false,true]){
    const life=runtime(id=>id==='wake'?{...spot,path:[]}:{id,path:[{x:0,y:0}]});
    const dt=1/fps,input={...base,x:spot.end.x,z:spot.end.y,yaw:spot.yaw,dt};
    a.hide();
    for(let f=0;f<30;f++)a.update(input);
    assert.ok(life.ask('wake'));
    let last,prior,start,ended=false,step=0,turn=0,exit=0;
    for(let f=0;f<6*fps;f++){
      if(start==null&&life.pose?.t>=stop){
        start=f;
        if(replace)assert.ok(life.ask('tv'));else life.cancel();
      }
      life.tick(dt,true,false);
      const seat=life.sitting?.seat,s=life.stance;
      a.update({...input,x:seat?.x??input.x+(s?.dx||0),z:seat?.y??input.z+(s?.dy||0),
        life:life.pose,seated:!!seat,seatOffset:seat?.seatOffset,footing:s?.feet&&{...s.feet,z:s.feet.y}});
      const p=elbow.getWorldPosition(new T.Vector3()),q=hand.getWorldQuaternion(new T.Quaternion());
      if(start!=null){
        const d=p.distanceTo(last);
        step=Math.max(step,d);turn=Math.max(turn,q.angleTo(prior)*180/Math.PI);
        if(life.pose?.id!=='wake'){ended=true;exit=Math.max(exit,d);}
        if(f-start>fps*1.25)break;
      }
      last=p;prior=q;
    }
    t.diagnostic([fps,stop,replace,step,turn,exit].join(' '));
    assert.ok(ended&&step<240/fps&&exit<150/fps&&turn<720/fps);
  }
});
