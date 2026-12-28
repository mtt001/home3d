import test from 'node:test';
import assert from 'node:assert/strict';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
// The first foot limit was 5 cm a frame: at 30 fps his feet trailed 40 cm behind him.
test('his stride is the same at 60, 30 and 20 frames a second',{skip},async()=>{
  const {load}=await import('../tools/motion_fixture.mjs');
  const stride=async fps=>{
    const {avatar,THREE:T}=await load(),feet=[],p=new T.Vector3(),at=[];
    avatar.root.traverse(b=>{if(b.isBone&&/^foot[lr]$/i.test(b.name))feet.push(b);});
    for(let i=0;i<fps*4;i++){
      avatar.update({x:0,z:-i/fps*110,yaw:0,walking:true,speed:110,visible:true,dt:1/fps});
      avatar.root.updateMatrixWorld(true);
      if(i>fps*1.5)for(const f of feet)at.push(f.getWorldPosition(p).z+i/fps*110);
    }
    return [Math.min(...at),Math.max(...at)];
  };
  const smooth=await stride(60);
  for(const fps of [30,20])for(const [i,v] of (await stride(fps)).entries())
    assert.ok(Math.abs(v-smooth[i])<3,`${fps} fps: ${v.toFixed(1)} instead of ${smooth[i].toFixed(1)} cm`);
});
