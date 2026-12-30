import test from 'node:test';
import assert from 'node:assert/strict';
const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('each stowed lead meets its own rail without a second drawing or a jump',{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup(),v=new C.T.Vector3();let last=[],frames=0;
  run(C,{span:'back',onFrame({seg,party}){
    if(seg.act!=='stow'){last=[];return;}
    const leads=party.children.filter(o=>o.name.startsWith('leave-lead-')&&o.visible);
    const sides=new Set(leads.map(o=>o.name.split('-').at(-1)));
    assert.equal(sides.size,2,'both sides must have a drawing');
    for(const m of leads){
      m.geometry.computeBoundingBox();
      const box=m.geometry.boundingBox,side=m.name.at(-1);
      assert.ok(side==='0'?box.max.z<0:box.min.z>0,'a drawing must contain only its own lead');
      const prev=last.find(x=>x.m===m);
      if(prev)assert.ok(m.position.distanceTo(prev.p)<=2.6,'lead moves more than 2.6 cm');
    }
    last=leads.map(m=>({m,p:m.position.clone()}));frames++;
  }});
  assert.ok(frames>10);
});
