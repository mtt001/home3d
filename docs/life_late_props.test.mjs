// The late parts of 泡茶, 洗臉 and 洗手: a fetch that fails once is tried again at the next request.
import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';

const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('one failed fetch: the next request brings tea, face washing and hand washing',{skip:!three},async()=>{
  register('data:text/javascript,'+encodeURIComponent(`
    const failed=new Set();   // the first fetch of each, whatever address
    export async function resolve(id,context,next){
      const name=id.match(/^\\.\\/life_(tea|facewash|handwash)\\.js/)?.[1];
      if(name&&!failed.has(name)&&/(owner_life_pose|life_facewash)\\.js/.test(context.parentURL)){failed.add(name);throw Error('offline');}
      return next(id,context);
    }`));
  const {load}=await import('../tools/motion_fixture.mjs');
  const {avatar}=await load();
  const warn=console.warn,failed=[];
  console.warn=(...a)=>{if(/^(tea|facewash|handwash)$/.test(a[0]))failed.push(a[0]);else warn(...a);};
  const has=name=>!!avatar.root.parent.getObjectByName(name);
  // One request: the same station for every frame of it.
  const request=async id=>{
    const anchor={x:0,y:0,angle:0,h:90};
    for(let i=0;i<40;i++){
      avatar.update({visible:true,dt:1/60,x:0,z:0,yaw:0,automatic:true,
        life:{id,anchor,kettleAnchor:anchor,yaw:0,t:4+i/60,weight:1,height:90,end:{x:0,y:0},choreography:true}});
      await new Promise(r=>setTimeout(r,5));
    }
  };
  try{
    await request('tea');
    assert.deepEqual(failed,['tea'],'once for the request, not once a frame');
    assert.ok(!has('life-tea'));
    await request('tea');assert.ok(has('life-tea'),'tea at the next request');
    await request('facewash');await request('facewash');
    await request('handwash');await request('handwash');
    assert.ok(has('handwash-things'),'hand washing at a later request');
    assert.deepEqual(failed,['tea','facewash','handwash']);
  }finally{console.warn=warn;}
});
