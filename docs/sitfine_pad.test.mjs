import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../tools/motion_fixture.mjs';
import { browsing } from './life_pad.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
test('tablet is supported at its left edge and index reaches the glass during scrolling', {skip}, async () => {
  const {avatar,THREE:T,bone}=await load(), v=()=>new T.Vector3();
  let touched=0;
  for(let i=0;i<=540;i++){
    const t=i/60;
    avatar.update({x:0,z:0,yaw:0,visible:true,dt:1/60,seated:true,seatOffset:42,
      life:{id:'pad',t,weight:Math.min(1,i/90),choreography:true}});
    if(i<150||i%6)continue;
    const pad=avatar.root.getObjectByName('life-pad');
    const left=pad.worldToLocal(bone('fseg-l-0-c').getWorldPosition(v()));
    assert.ok(Math.abs(left.x)<15&&Math.abs(left.z)<5,'left grip '+left.toArray());
    if(browsing(t).touch>.99){
      for(const name of ['palmr',...Array.from({length:4},(_,f)=>'fseg-r-'+f+'-c')]){
        const p=pad.worldToLocal(bone(name).getWorldPosition(v()));
        if(Math.abs(p.x)<14&&Math.abs(p.y)<10)
          assert.ok(p.z>=.35,'scroll hand behind glass '+name+' '+p.toArray());
      }
      const c=bone('fseg-r-0-c').getWorldPosition(v()),b=bone('fseg-r-0-b').getWorldPosition(v());
      const tip=pad.worldToLocal(c.addScaledVector(c.clone().sub(b).normalize(),2));
      assert.ok(Math.abs(tip.z-.4)<1.5,'index glass '+tip.toArray());
      assert.ok(Math.abs(tip.x)<13&&Math.abs(tip.y)<10,'index inside glass');
      touched++;
    }
  }
  assert.ok(touched>2);
});

// Use the real chair and tablet frame as well as the isolated pose. A wrist
// target can look correct while curled fingers protrude through the screen.
test('tablet fingers stay behind the glass at the actual chair', {skip}, async () => {
  const {station}=await import('./owner_life.js');
  const {createNav}=await import('./fpv_nav.js');
  const {readFile}=await import('node:fs/promises');
  const model=JSON.parse(await readFile(new URL('./model.json',import.meta.url),'utf8'));
  const nav=createNav(model,()=>model.furniture);
  const place=station('pad',model.furniture,nav,nav.spawn());
  const {avatar,THREE:T,bone}=await load();
  const v=()=>new T.Vector3();
  for(let i=0;i<=960;i++){
    avatar.update({x:place.seat.x,z:place.seat.y,yaw:place.yaw,visible:true,dt:1/60,
      seated:true,seatOffset:place.seat.seatOffset,life:{...place,id:'pad',t:i/60,
        weight:Math.min(1,i/90),choreography:true}});
    if(i<150||i%6)continue;
    const pad=avatar.root.getObjectByName('life-pad');
    for(const side of ['l','r'])for(let f=0;f<4;f++){
      if(side==='r'&&browsing(i/60).touch>0)continue;
      const p=pad.worldToLocal(bone('fseg-'+side+'-'+f+'-c').getWorldPosition(v()));
      if(Math.abs(p.x)<14&&Math.abs(p.y)<10)
        assert.ok(p.z<.4,'finger through glass '+side+f+' '+p.toArray());
    }
  }
});
