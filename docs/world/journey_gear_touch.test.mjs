import test from 'node:test';
import assert from 'node:assert/strict';

const three=!!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
// When the cap, the keys or a lead leaves or reaches its place his fingers are on it, and nothing hops.
for(const brief of [false,true])test('things change hands without a hop, under his fingers, short='+brief,{skip:!three},async()=>{
  const {setup,run}=await import('../../tools/home_act_sim.mjs');
  const C=await setup(),{T,avatar}=C,v=()=>new T.Vector3();
  const tips=[];
  avatar.root.traverse(o=>{
    if(!o.isSkinnedMesh||/hike-/.test(o.name)||!o.visible)return;
    const si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight;
    for(let i=0;i<si.count;i++){
      let best=0,name='';for(let k=0;k<4;k++)if(sw.getComponent(i,k)>best){best=sw.getComponent(i,k);name=o.skeleton.bones[si.getComponent(i,k)].name;}
      if(/^(Thumb\dL|fseg-l-.*|FingersL|MiddleHandL)$/.test(name))tips.push([o,i,name.startsWith('Thumb')]);
    }
  });
  const points=mesh=>{mesh.updateWorldMatrix(true,false);return Array.from({length:mesh.geometry.attributes.position.count},(_,i)=>mesh.getVertexPosition(i,v()).applyMatrix4(mesh.matrixWorld));};
  const gapTo=(pts,thumb)=>{let m=Infinity;const p=v();for(const [o,i,t] of tips)if(t===thumb){o.getVertexPosition(i,p).applyMatrix4(o.matrixWorld);for(const q of pts)m=Math.min(m,p.distanceTo(q));}return m;};
  const seen={},events=[];
  for(const span of ['out','back'])run(C,{span,brief,onFrame({seg,gear,time}){
    const item=gear.item('cap');
    if(!seg.gear?.startsWith('cap')||!item){delete seen.cap;return;}
    const mesh=item.source.visible?item.source:item.mesh,pts=points(mesh);
    const centre=pts.reduce((a,p)=>a.add(p),v()).divideScalar(pts.length),worn=item.source.visible;
    if(seen.cap&&seen.cap.worn!==worn)events.push({at:'cap '+time.toFixed(2),hop:centre.distanceTo(seen.cap.centre),
      thumb:gapTo(pts,true),fingers:gapTo(pts,false)});
    seen.cap={worn,centre};
  }});
  assert.equal(events.length,2,'on and off');
  for(const e of events){
    assert.ok(e.hop<=1,e.at+' hops '+e.hop.toFixed(2));
    assert.ok(e.thumb<=1.6&&e.fingers<=1.5,e.at+' thumb '+e.thumb.toFixed(1)+' fingers '+e.fingers.toFixed(1));
  }
});
