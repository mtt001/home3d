import test from 'node:test';
import assert from 'node:assert/strict';
import * as ToyCamera from './dog_toy_camera.js';

const base={dx:0,dz:255,y:199,targetX:0,targetY:90,targetZ:0};
const point={x:374,y:432},neutral={scale:1,yaw:0,pitch:0};
const config={enabled:true,point,orbit:neutral,aspect:4/3,yaw:0,dt:1/60,blocked:()=>false,clip:()=>1,still:false};
const keys=Object.keys(base);

test('play camera takes the open side once and eases back after closing the tray',()=>{
  for(const fps of [24,30,60,120]){
    const director=ToyCamera.createView?.();
    let probes=0;
    const options={...config,dt:1/fps,blocked:x=>{probes++;return x>0;}};
    let v=base;
    for(const enabled of [true,false]){
      for(let i=0;i<fps;i++){
        const out=director.frame?.(base,{...options,enabled});
        for(const k of keys)assert.ok(Number.isFinite(out[k]));
        assert.ok(Math.hypot(v.dx-out.dx,v.dz-out.dz)*fps<760);
        v=out;
      }
      if(enabled)assert.ok(v.dx<-210&&v.targetZ<0&&v.targetY>55);
      else assert.equal(v,base);
    }
    assert.ok(probes>0&&probes<=6);
  }
});

test('manual orbit, tight walls, zoom, reduced motion and a toy behind the owner',()=>{
  const director=ToyCamera.createView?.(),options={...config,still:true};
  for(const delta of [{pitch:.3},{yaw:.2},{scale:1.14}]){
    assert.equal(director.frame?.(base,{...options,orbit:{...neutral,...delta}}),base);
  }
  assert.equal(director.frame?.(base,{...options,clip:()=>.4}),base);
  const v=director.frame?.(base,options);
  assert.ok(v.dx>200);
  const manual=director.frame?.(base,{...options,orbit:{yaw:.55,pitch:.3,scale:1.5}});
  assert.ok(manual.dx<v.dx&&manual.targetZ>v.targetZ);
  const close=director.frame?.(base,{...options,clip:(_,x)=>x>123?123/x:1});
  assert.ok(close.dx<=123.01);
  const off=director.frame?.(base,{...options,enabled:false});
  assert.equal(off,base);
  for(const aspect of [.46,1.34,2.16]){
    director.reset?.();
    let shot;
    for(let i=0;i<90;i++){
      const ball={x:point.x,y:point.y+(i<45?-800:800)};
      shot=director.frame?.(base,{...config,ball,aspect});
      assert.ok(shot.targetZ<=0&&shot.targetZ>=-98);
    }
    assert.ok(shot.dx>0);
    if(aspect<.75)assert.ok(shot.dz>shot.dx);
  }
});
