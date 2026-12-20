import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE;

test('both eyes close corner to corner and bury the glint during blink, focus and yawn',{skip},async t=>{
  const {avatar,THREE:T,bone}=await load();
  const old=globalThis.document;
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old;});
  globalThis.document={getElementById:id=>id==='daylightToggle'?{textContent:'光線：夜晚'}:null};
  const fit=bone('head').getObjectByName('head-fit');
  const mesh=avatar.root.getObjectByName('outfit-baked'),pos=mesh.geometry.attributes.position;
  avatar.root.updateMatrixWorld(true);
  const toFit=fit.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const parts=kind=>mesh.userData.parts.filter(p=>p.name==='outfit-'+kind);
  const at=(p,i)=>new T.Vector3().fromBufferAttribute(pos,p.vertexStart+i).applyMatrix4(toFit);
  const cam=new T.PerspectiveCamera();
  const eyes=parts('eyelid').map((upper,i)=>({
    upper,lower:parts('lower-lid')[i],glint:parts('eye-glint')[i],white:parts('eye-white')[i]
  }));
  assert.equal(eyes.length,2);
  for(let frame=1;frame<=405;frame++){
    cam.position.copy(fit.localToWorld(new T.Vector3(0,0,2)));
    cam.updateMatrixWorld();
    mesh.onBeforeRender(null,null,cam);
    avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,
      life:frame>300?{id:'desk',weight:1,t:frame/60}:null});
    if(![90,138,143,278,405].includes(frame))continue;
    for(const {upper,lower,glint,white} of eyes){
      const rim=at(lower,31),lash=at(upper,28);
      const gap=lash.y-rim.y;
      if(frame===90)assert.ok(gap>.034);
      else if(frame===138){
        assert.ok(gap>.014 && gap<.026);
        const bottom=Math.min(...Array.from({length:white.vertexCount},(_,i)=>at(white,i).y));
        assert.ok(bottom<rim.y,'sclera pulled away from the lower lid');
      }else{
        for(let col=0;col<15;col++){
          const opening=at(upper,4*col).y-at(lower,4*col+3).y;
          assert.ok(opening<.003 && opening>-.004,frame+' lid gap '+opening);
        }
        const normal=new T.Vector3(Math.sign(rim.x)*.49,0,1).normalize();
        for(let i=0;i<glint.vertexCount;i++)
          assert.ok(at(glint,i).sub(rim).dot(normal)<-.016,'glint on closed lid');
      }
    }
  }
});
