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
      assert.ok(m.face<80,`his face is to the camera ${m.face}`);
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
