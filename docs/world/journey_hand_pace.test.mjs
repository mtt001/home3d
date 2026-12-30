import test from 'node:test';
import assert from 'node:assert/strict';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// Putting his things away: no hand faster than 150 cm a second, at any frame rate.
for(const fps of [10,30,60])test('his hands come home at a calm pace, '+fps+' fps',{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup(),palms=[C.bone('palml'),C.bone('palmr')],worst={};
  let last=null;
  run(C,{fps,span:'back',onFrame({s,seg}){
    const inv=C.avatar.root.matrixWorld.clone().invert();
    const now=palms.map(p=>p.getWorldPosition(new C.T.Vector3()).applyMatrix4(inv));
    const act=seg.gear??seg.act;
    if(last&&['stow','keysBack','capOff','packOff'].includes(act))
      worst[act]=Math.max(worst[act]??0,...now.map((p,i)=>p.distanceTo(last[i])*fps));
    last=now;
  }});
  assert.equal(Object.keys(worst).length,4);
  for(const [act,v] of Object.entries(worst))assert.ok(v<=155,act+' '+v.toFixed(0)+' cm/s');
});
