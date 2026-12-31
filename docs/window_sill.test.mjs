// 看窗外 (owner 12/31: he looked asleep on his arms, and the camera kept changing): forearms on the sill,
// head up and level, eyes on the street, and one view of his face from outside. Real figure.
import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
const load=async()=>(await import('../tools/window_sill_measure.mjs'));

test('leaning on the sill he is awake: head level and up, gaze on the street, nothing through anything',{skip},async()=>{
  const {windowWorld}=await load();
  const w=await windowWorld({dogs:true}),{T,lean}=w,v=new T.Vector3();
  for(const fps of [30,120]){
    lean.cancel();for(let i=0;i<fps*3;i++)w.step(1/fps);
    w.fpv.placeOwner({x:760,y:400,yaw:0});
    lean.eyeView=false;lean.start(false);
    const names=['head','palml','palmr','lowerarml','lowerarmr'],last=[];
    let looked=0,view=null,yawLow=0,yawHigh=0,n=0;
    for(let i=0;i<fps*80&&lean.phase!=='idle';i++){
      w.step(1/fps);const ph=lean.phase;
      if(looked>24&&!lean.sequence.closing)lean.close();
      if(!['lean','look','unlean'].includes(ph)){last.length=0;continue;}
      names.forEach((name,k)=>{w.rig.bone(name).getWorldPosition(v);
        if(last[k])assert.ok(v.distanceTo(last[k])*fps<300,`${fps} fps: ${name} jumps in ${ph}`);(last[k]??=new T.Vector3()).copy(v);});
      if(i%(fps/15)===0)assert.deepEqual(w.clipping(),{sill:0,wall:0,sash:0,transom:0,rail:0},`${fps} fps ${ph}`);
      if(ph!=='look')continue;
      looked+=1/fps;
      view??=w.camera.position.clone();
      assert.ok(view.distanceTo(w.camera.position)<1,'one view while he looks');
      if(looked<1||i%(fps/5))continue;
      const m=w.measure(),turn=Math.atan2(Math.sin((m.yaw-180)*Math.PI/180),Math.cos((m.yaw-180)*Math.PI/180))*180/Math.PI;
      yawLow=Math.min(yawLow,turn);yawHigh=Math.max(yawHigh,turn);n++;
      assert.ok(Math.abs(m.roll)<5,`head roll ${m.roll}`);
      assert.ok(m.pitch<-10&&m.pitch>-35,`gaze ${m.pitch}`);
      assert.ok(m.chin>=12&&m.chinUp>=12,`chin ${m.chin} ${m.chinUp}`);
      assert.ok(Math.abs(m.armGap)<2.5,`forearms on the sill ${m.armGap}`);
      assert.ok(m.face>25&&m.face<65,`his face is to the camera ${m.face}`);
      assert.ok(m.skull.inset>-w.spec.railOut&&m.skull.h+11<w.g.lowerTop,'head inside the opening');
    }
    assert.equal(lean.phase,'idle');assert.ok(n>50);
    assert.ok(yawHigh>15&&yawLow<-15,`looks left and right ${yawLow} ${yawHigh}`);
    assert.ok(yawHigh<=35&&yawLow>=-35);
  }
});

test('the window view is his alone: given up when the viewer steers, not used for 一起看窗外',{skip},async()=>{
  const {windowWorld,toLook}=await load();
  const w=await windowWorld(),{lean}=w;
  assert.equal(lean.shot,null);
  toLook(w,30);
  assert.ok(lean.shot?.eye&&lean.shot.aim);
  assert.ok(w.camera.position.distanceTo(lean.shot.eye)<1);
  w.window.dispatchEvent({type:'wheel',target:w.canvas});
  assert.equal(lean.shot,null);
  const before=w.camera.position.set(1,2,3).clone();
  w.step(1/30);assert.deepEqual(w.camera.position,before,'the manual camera is left alone');
  lean.cancel();w.fpv.placeOwner({x:760,y:400,yaw:0});lean.start(true);
  for(let i=0;i<900&&lean.phase!=='look';i++)w.step(1/30);
  assert.equal(lean.phase,'look');assert.equal(lean.shot,null);
  assert.equal(w.play.gesture.sill,undefined);
});

// The railing and planters as index.html draws them (the window itself comes from its own builder).
function outside(T,w,W){
  const {g,spec}=w,group=new T.Group(),mat=new T.MeshBasicMaterial();
  const piece=(len,h,t,material,px,py,y,ang)=>{const m=new T.Mesh(new T.BoxGeometry(len,h,t),material);
    m.position.set(px,y,py);m.rotation.y=ang;group.add(m);return m;};
  const built=W.buildSlidingWindow(T,{o:w.opening,spec,piece,ang:0});
  built.setSash(spec.sashes[1].slide);
  const box=(len,h,t,along,inset,y)=>{const p=g.plan(along,inset);return piece(len,h,t,mat,p.x,p.y,y,0);};
  for(const y of [30,72,112])box(g.L,4,5,g.L/2,-38,y);
  for(let x=0;x<=g.L+1;x+=33)box(4,112,5,x,-38,56);
  for(const x of [-65,15,87]){box(42,16,24,g.L/2+x,-45,25);box(42,16,18,g.L/2+x,-46,42);}
  group.updateMatrixWorld(true);
  return group;
}

test('the view: level and upright, his face clear of the window and the railing, half the picture',{skip},async()=>{
  const {windowWorld,toLook}=await load(),W=await import('./window_lean.js');
  const {readFileSync}=await import('node:fs');
  const w=await windowWorld(),{T,g,camera}=w;
  w.opening=JSON.parse(readFileSync(new URL('./model.json',import.meta.url))).openings.find(o=>o.name==='客廳臨街窗');
  toLook(w,30);
  camera.updateMatrixWorld();
  const look=camera.getWorldDirection(new T.Vector3()),side=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion);
  assert.ok(Math.abs(side.y)<1e-6,'no roll');
  assert.ok(look.y<0&&Math.asin(-look.y)*180/Math.PI<=12,'pitch');
  const scene=outside(T,w,W),ray=new T.Raycaster();
  const solid=o=>!o.material.transparent||o.material.opacity>.5;
  const face=w.root.getObjectByName('owner-v7-r5');
  for(let n=0;n<24;n++){
    for(let i=0;i<30;i++)w.step(1/30);
    const head=w.head.getWorldPosition(new T.Vector3()),skull=head.clone().setY(head.y+9);
    let seen=0;
    const a=face.geometry.attributes.position;
    for(let i=0;i<a.count;i+=401){
      const p=new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(face.matrixWorld);
      // The side of the head turned to the lens.
      if(p.clone().sub(skull).dot(camera.position.clone().sub(skull))<=0)continue;
      seen++;
      const far=p.distanceTo(camera.position);
      ray.set(camera.position,p.sub(camera.position).normalize());ray.far=far-1;
      assert.equal(ray.intersectObjects(scene.children,false).filter(h=>solid(h.object)).length,0,'face hidden');
    }
    assert.ok(seen>100);
  }
  camera.updateMatrixWorld();
  const ndc=p=>p.project(camera),top=ndc(w.head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,20,0)));
  const at=g.plan(150,-g.halfT),sill=ndc(new T.Vector3(at.x,g.sillTop,at.y));
  assert.ok((top.y-sill.y)/2>.42&&top.y<.8&&sill.y>-.8,`share ${(top.y-sill.y)/2}`);
});

test('the walk camera never starts from out there: it cuts back inside however the view ends (60 fps)',{skip},async()=>{
  const {windowWorld,toLook}=await load();
  const w=await windowWorld(),{T,g,lean,camera}=w;
  const inside=g.plan(150,230),eye=new T.Vector3(inside.x,200,inside.y);
  let worst=Infinity;
  // Stands in for the walk camera: it moves on from wherever the camera is.
  w.follow=c=>{worst=Math.min(worst,g.local({x:c.position.x,y:c.position.z}).inset);c.position.lerp(eye,.04);};
  const ends={close:()=>lean.close(),steer:()=>w.window.dispatchEvent({type:'wheel',target:w.canvas}),
    command:()=>lean.cancel()};
  for(const [name,end] of Object.entries(ends)){
    lean.cancel();w.step(1/60);camera.position.copy(eye);camera.fov=73;
    w.fpv.placeOwner({x:760,y:400,yaw:0});toLook(w,60);
    for(let i=0;i<120;i++)w.step(1/60);
    assert.ok(lean.shot,name);assert.equal(camera.fov,45);
    end();
    for(let i=0;i<900&&lean.shot;i++)w.step(1/60);
    w.step(1/60);
    assert.ok(g.local({x:camera.position.x,y:camera.position.z}).inset>100,`${name}: inside at once`);
    assert.ok(camera.position.distanceTo(eye)<15,name);assert.equal(camera.fov,73,name);
  }
  assert.ok(worst>100,`the walk camera saw itself at inset ${worst}`);
});

test('without window_sill.js the dogs still come; one that arrives late serves from the next visit',{skip},async()=>{
  const {windowWorld,toLook}=await load();
  const none=await windowWorld({dogs:true,load:()=>Promise.reject(new Error('offline'))});
  const before=none.brain.poses.map(p=>({x:p.x,y:p.y}));
  toLook(none,30);
  for(let i=0;i<300;i++)none.step(1/30);
  assert.equal(none.lean.shot??null,null);
  none.brain.poses.forEach((p,i)=>assert.ok(Math.hypot(p.x-before[i].x,p.y-before[i].y)>50,p.id+' came'));
  let arrive;
  const late=await windowWorld({load:()=>new Promise(r=>arrive=r)}),{T,lean}=late;
  toLook(late,60);
  const last=late.head.getWorldPosition(new T.Vector3()),at=new T.Vector3();
  arrive(await import('./window_sill.js'));await new Promise(r=>setTimeout(r,0));
  for(let i=0;i<60;i++){late.step(1/60);late.head.getWorldPosition(at);assert.ok(at.distanceTo(last)*60<100,'no jump');last.copy(at);}
  assert.equal(lean.shot??null,null);
  lean.cancel();late.step(1/60);late.fpv.placeOwner({x:760,y:400,yaw:0});toLook(late,30);
  assert.ok(lean.shot);
});

test('closing the window: indoors before the sash and the curtain hide him, with one cut only',{skip},async()=>{
  const {windowWorld,toLook}=await load();
  const w=await windowWorld(),{lean}=w;
  toLook(w,60);
  for(let i=0;i<120;i++)w.step(1/60);
  assert.ok(lean.shot);
  lean.close();
  const seen=[];
  for(let i=0;i<900&&lean.phase!=='idle';i++){w.step(1/60);const k=lean.phase+(lean.shot?' out':' in');if(seen.at(-1)!==k)seen.push(k);}
  assert.deepEqual(seen.slice(0,5),['unlean out','reachBack out','slideBack in','releaseBack in','curtainBack in']);
});

test('told to close while the sash still opens: the picture stays indoors, no flash of the outside view',{skip},async()=>{
  const {windowWorld}=await load();
  const w=await windowWorld(),{lean}=w;
  lean.eyeView=false;
  for(const phase of ['slide','release']){
    lean.cancel();for(let i=0;i<180;i++)w.step(1/60);
    w.fpv.placeOwner({x:760,y:400,yaw:0});lean.start(false);
    for(let i=0;i<2400&&lean.phase!==phase;i++)w.step(1/60);
    assert.equal(lean.phase,phase);w.step(1/60);lean.close();
    assert.equal(lean.phase,'reachBack');
    for(let i=0;i<900&&lean.phase!=='idle';i++){assert.equal(lean.shot,null,phase+' → '+lean.phase);w.step(1/60);}
    assert.equal(lean.phase,'idle');
  }
});
