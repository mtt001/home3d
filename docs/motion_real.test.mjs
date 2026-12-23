import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const modulePath=process.env.HOME3D_THREE_MODULE;
const skip=!modulePath&&'Set HOME3D_THREE_MODULE to a Three.js module path';

test('two dog rigs cycle four paw contacts at walk and trot speeds', {skip}, async()=>{
  const T=await import(pathToFileURL(modulePath).href);
  const {makeDogRig}=await import('./dog_rig.js');
  for(const speed of [50,115]) for(const item of [{id:'狗-1'},{id:'狗-2'}]){
    const {root,update}=makeDogRig(T,item);
    const seen=new Set(),anchors=[];
    const hips=['front-near','front-far','rear-near','rear-far'].map(n=>root.getObjectByName(n+'-hip'));
    const w=item.id==='狗-1'?24:23;let spans=0;
    for(let i=0;i<240;i++){
      const x=i*speed/60;
      update(1/60,{state:'walk',speed,x,y:0,heading:0,phase:x*.18});
      const contacts=root.userData.pawContacts;
      assert.equal(contacts?.length,4,`${item.id} exposes four paw contacts`);
      assert.ok(contacts.every(v=>typeof v==='boolean'));
      seen.add(contacts.map(Number).join(''));
      root.updateMatrixWorld(true);
      if(i<60)continue;
      hips.forEach((hip,j)=>{
        if(!contacts[j]){anchors[j]=null;return;}
        const pad=new T.Vector3(w*(j<2?.045:-.023),-42*.401,0).applyMatrix4(hip.matrixWorld);
        if(anchors[j]){
          spans++;
          // Over the floor: the pad rises and falls a little as the paw rolls on its toes.
          assert.ok(Math.hypot(pad.x-anchors[j].x,pad.z-anchors[j].z)<.1,'planted pad slides by less than 1 mm');
        }else anchors[j]=pad;
      });
    }
    assert.ok(seen.size>1,`${item.id} contacts cycle at ${speed} cm/s`);
    assert.ok(spans>80);assert.equal(root.userData.gait,speed===50?'walk':'trot');
  }
});

test('stair shoe target changes only at the nosing, on every flight',async()=>{
  const {coreFlights}=await import('./building_core.js');
  const {shoeSurface}=await import('./world/journey_stairs.js');
  for(let floor=0;floor<3;floor++)for(const f of coreFlights(floor)){
    for(let i=0;i<f.risers-1;i++)for(const fraction of [.01,.99]){
      const s=f.s0+f.dir*f.tread*(i+fraction),c=(f.c0+f.c1)/2,y=f.y+(i+1)*f.rise;
      assert.equal(shoeSurface(f.axis==='z'?c:s,f.axis==='z'?s:c,y),y);
    }
  }
});
