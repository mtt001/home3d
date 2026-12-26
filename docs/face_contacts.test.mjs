import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip=!process.env.THREE_MODULE&&!process.env.HOME3D_THREE_MODULE;
test('posed hand pads clear the cup, handle, ball, pat dome and leash socket', {skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  const m=avatar.root.getObjectByName('outfit-baked'), palm=bone('palmr');
  const parts=m.userData.parts.filter(p=>/^outfit-(smooth-hand|hand-fingers|thumb|finger|nail)-r/.test(p.name));
  assert.equal(parts.filter(p=>p.name.includes('nail')).length,5);
  const target=new T.Vector3(30,46,-48), v=new T.Vector3();
  const step=options=>avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/60,...options});
  const pos=m.geometry.attributes.position, rest=pos.array.slice();
  for(const phase of ['coffee','pet','ready','leash']){
    let min=Infinity;
    for(let i=0;i<90;i++){
      step(phase==='coffee'?{life:{id:'coffee',weight:1,t:i/35}}:phase==='leash'?{holdLeash:true}:
        {play:{phase,age:i/100,target,weight:1,bend:phase==='pet'?1:0}});
      if(i%9)continue;
      avatar.root.updateMatrixWorld(true);
      const ball=palm.localToWorld(new T.Vector3(0,.24,0));ball.y+=5.5;
      const mug=avatar.root.getObjectByName('life-R');
      const dome=target.clone();dome.y-=9;
      const grip=palm.localToWorld(new T.Vector3(0,.18,0));
      for(const p of parts)for(let j=0;j<p.vertexCount;j++){
        m.localToWorld(m.getVertexPosition(p.vertexStart+j,v));
        if(phase==='coffee'){
          mug.worldToLocal(v);
          if(Math.abs(v.y)<5)min=Math.min(min,Math.hypot(v.x+7,v.z)-4.4-.08*v.y);
          min=Math.min(min,Math.hypot(Math.hypot(v.x,v.y)-3,v.z)-.85);
        }else min=Math.min(min,phase==='ready'?v.distanceTo(ball)-4.3:
          phase==='pet'?v.distanceTo(dome)-9:v.distanceTo(grip)-.74);
      }
    }
    assert.ok(min>=-.001 && min<1,phase+' clearance cm '+min);
  }
  step({});
  for(const p of parts){
    const a=p.vertexStart*3,b=a+3*p.vertexCount;
    assert.deepEqual(pos.array.slice(a,b),rest.slice(a,b));
  }
});

test('all finger joints share a full indexed ring and tips round off', {skip},async()=>{
  const {avatar,THREE:T,bone}=await load();
  // Start in the bind pose so the preceding contact test cannot leave a releasing grip.
  avatar.hide();
  avatar.update({visible:true,x:0,z:0,yaw:0,dt:1/60});
  avatar.root.updateMatrixWorld(true);
  const m=avatar.root.getObjectByName('outfit-baked');
  const part=name=>m.userData.parts.find(p=>p.name==='outfit-'+name);
  const used=p=>new Set(m.geometry.index.array.slice(p.indexStart,p.indexStart+p.indexCount));
  const point=(p,j)=>m.getVertexPosition(p.vertexStart+j,new T.Vector3());
  for(const side of ['l','r'])for(let f=0;f<4;f++){
    const [a,b,c]=['a','b','c'].map(k=>part('finger-'+side+'-'+f+'-'+k));
    for(const [left,right] of [[a,b],[b,c]]){
      const next=used(right);
      assert.equal([...used(left)].filter(i=>next.has(i)).length,10);
    }
    const width=(p,j)=>point(p,j).distanceTo(point(p,j+5));
    const ratio=width(c,30)/width(a,40);
    // The fitted phalanges taper by 20% from base to distal ring.
    assert.ok(Math.abs(ratio-.80)<.01);
    assert.ok(width(c,10)>.45*width(c,30) && width(c,0)<1e-5);
    if(f===1){
      const palm=bone('palm'+side);
      const base=point(a,40).lerp(point(a,45),.5);
      const length=base.distanceTo(point(c,0));
      const hand=palm.worldToLocal(m.localToWorld(base)).y;
      assert.ok(Math.abs(hand/length-1)<.12);
    }
  }
});
