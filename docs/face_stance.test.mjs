import {test} from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip = !process.env.THREE_MODULE && !process.env.HOME3D_THREE_MODULE;

test('standing and walking keep ears over shoulders while a dog glance rotates at the skull', {skip}, async()=>{
  const {avatar,bone,THREE:T}=await load();
  const fit=bone('head').getObjectByName('head-fit');
  const world=o=>o.getWorldPosition(new T.Vector3());
  let previous;
  for (const mode of ['idle','dog','walk','idle']){
    for(let f=0;f<120;f++){
      avatar.update({x:0,z:0,yaw:0,dt:1/60,visible:true,walking:mode==='walk',
        walkDistance:1.9*f,dogs:mode==='dog'?[{x:0,y:-105}]:[]});
      avatar.root.updateMatrixWorld(true);
      const ear=fit.localToWorld(new T.Vector3(0,.063,.006));
      const shoulders=world(bone('upperarml')).lerp(world(bone('upperarmr')),.5);
      const tilt=new T.Vector3(0,0,1).transformDirection(fit.matrixWorld).y;
      if(previous!=null)assert.ok(Math.abs(previous-tilt)<.065,'abrupt nod');
      previous=tilt;
      if(f<75)continue;
      assert.ok(Math.abs(ear.z-shoulders.z)<4,mode+' ear offset '+(ear.z-shoulders.z));
      if(mode==='dog') {
        assert.ok(tilt<-.20 && tilt>-.45,'dog glance '+tilt);
        assert.ok(Math.abs(world(bone('neck')).z-world(bone('head')).z)<1,'extended neck');
      }
      if(mode==='idle'){
        assert.ok(Math.abs(tilt)<.10,'rest pitch '+tilt);
        const tip=bone('fseg-l-1-c').localToWorld(new T.Vector3(0,.06,0));
        const local=bone('palml').worldToLocal(tip);
        assert.ok(local.z<-.08 && local.y>.34,'relaxed hand '+local.toArray());
      }
    }
  }
});

test('lumbar fabric is recessed between the thorax and hip', {skip},async()=>{
  const {avatar}=await load();
  const mesh=avatar.root.getObjectByName('outfit-baked');
  const p=mesh.userData.parts.find(x=>x.name==='outfit-smooth-shirt-torso');
  const pos=mesh.geometry.attributes.position;
  // The back's depth at a height, between the two rows of cloth above and below it (the rows may move a little).
  const rows=new Map();
  for(let i=p.vertexStart;i<p.vertexStart+p.vertexCount;i++){
    const y=Math.round(pos.getY(i)*100)/100;
    if(y>-.6&&y<.65)rows.set(y,Math.min(rows.get(y)??Infinity,pos.getZ(i)));
  }
  const heights=[...rows.keys()].sort((a,b)=>a-b);
  const back=y=>{
    const k=heights.findIndex(h=>h>=y-1e-6);
    assert.ok(k>0||heights[0]===y,'cloth at '+y);
    if(k===0)return rows.get(heights[0]);
    const lo=heights[k-1],hi=heights[k],t=(y-lo)/(hi-lo);
    return rows.get(lo)+(rows.get(hi)-rows.get(lo))*t;
  };
  if(mesh.userData.parts.some(p=>p.name==='outfit-throat')){
    assert.ok(back(-.10)>=back(.44));
    assert.ok(back(-.10)>=back(-.55)-.03);
  }else{
    assert.ok(back(-.10)>back(.44)+.14);
    assert.ok(back(-.10)>back(-.55)+.065);
  }
});
