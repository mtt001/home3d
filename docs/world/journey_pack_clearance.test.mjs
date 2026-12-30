import test from 'node:test';
import assert from 'node:assert/strict';
const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('the forearm clears the hanging pack at the hook',{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup(),{T}=C,V=()=>new T.Vector3();
  const ray=new T.Ray(),a=V(),b=V(),p=V(),q=V(),r=V(),hit=V(),inv=new T.Matrix4();
  const elbow=C.bone('lowerarmr'),wrist=C.bone('palmr');
  let crossings=0;const where=[];
  for(const span of ['out','back'])run(C,{span,onFrame({seg,s,gear,f}){
    if(f%3||!(seg.gear==='packOn'&&s.t<.3||seg.gear==='packOff'&&s.t>.7))return;
    const item=gear.item('pack'),mesh=item.source.visible?item.source:item.mesh;
    mesh.updateWorldMatrix(true,false);inv.copy(mesh.matrixWorld).invert();
    elbow.getWorldPosition(a).applyMatrix4(inv);wrist.getWorldPosition(b).applyMatrix4(inv);
    // Exclude the grasp itself, where the hand meets the handle.
    b.lerp(a,.18);
    const length=a.distanceTo(b);
    ray.origin.copy(a);ray.direction.copy(b).sub(a).normalize();
    const geo=mesh.geometry,ix=geo.index,pos=geo.attributes.position;
    for(let i=0;i<(ix?ix.count:pos.count);i+=3){
      p.fromBufferAttribute(pos,ix?ix.getX(i):i);
      q.fromBufferAttribute(pos,ix?ix.getX(i+1):i+1);
      r.fromBufferAttribute(pos,ix?ix.getX(i+2):i+2);
      if(ray.intersectTriangle(p,q,r,false,hit)&&hit.distanceTo(a)<length){
        crossings++;where.push([seg.gear,s.t.toFixed(2),i]);break;
      }
    }
  }});
  if(crossings)console.log('crossings',where);
  assert.equal(crossings,0,'forearm crosses the hung pack in '+crossings+' frames');
});
