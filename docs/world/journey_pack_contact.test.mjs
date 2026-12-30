import test from 'node:test';
import assert from 'node:assert/strict';
const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('short pack-on closes on the strap',{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup(),{T,avatar}=C,v=()=>new T.Vector3(),tips=[];
  avatar.root.traverse(o=>{
    if(!o.isSkinnedMesh||/hike-/.test(o.name)||!o.visible)return;
    const si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight;
    for(let i=0;i<si.count;i++){
      let best=0,name='';for(let k=0;k<4;k++)if(sw.getComponent(i,k)>best){best=sw.getComponent(i,k);name=o.skeleton.bones[si.getComponent(i,k)].name;}
      if(/^(Thumb\dR|fseg-r-.*|FingersR|MiddleHandR)$/.test(name))tips.push([o,i,name.startsWith('Thumb')]);
    }
  });
  const thumbBone=C.bone('thumb1r');
  assert.ok(thumbBone?.userData.handTip,'thumb tip is available');
  let worn=false,events=0;
  run(C,{brief:true,span:'out',onFrame({seg,gear,time}){
    if(seg.gear!=='packOn')return;
    const item=gear.item('pack'),now=item.source.visible;
    if(now&&!worn){
      const mesh=item.source,straps=mesh.geometry.userData.straps.filter(s=>s.steps===26&&
        item.wornIndex>=s.start&&item.wornIndex<s.start+4*(s.steps+1));
      assert.ok(straps.length);
      const pts=[];
      for(const s of straps)for(let i=s.start;i<s.start+4*(s.steps+1);i++)
        pts.push(mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld));
      const thumbTip=thumbBone.localToWorld(v().fromArray(thumbBone.userData.handTip));
      let thumb=Infinity,fingers=Infinity;
      for(const q of pts)thumb=Math.min(thumb,thumbTip.distanceTo(q));
      for(const [o,i,t] of tips){
        if(t)continue;
        const p=o.getVertexPosition(i,v()).applyMatrix4(o.matrixWorld);
        for(const q of pts)if(t)thumb=Math.min(thumb,p.distanceTo(q));else fingers=Math.min(fingers,p.distanceTo(q));
      }
      console.log('pack contact',time, {thumb,fingers,tips:tips.length});
      assert.ok(thumb<=1.5,'thumb '+thumb);assert.ok(fingers<=.8,'fingers '+fingers);events++;
    }
    worn=now;
  }});
  assert.equal(events,1);
});
