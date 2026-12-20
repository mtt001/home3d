import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {installOwnerCamera} from './owner_camera.js';

const three=process.env.HOME3D_THREE_MODULE;
test('overview, locate, follow, window and return preserve framing and ease both ends',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const element=()=>({children:[],style:{},append(...nodes){this.children.push(...nodes);},
    setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];}});
  const host=element(), camera=new T.PerspectiveCamera(58,4/3,10,30000);
  const controls={target:new T.Vector3(0,530,0),addEventListener(){}};
  const start=camera.position.set(50,800,1500).clone(), aim=controls.target.clone();
  const fpv={displayAvatar:true,displayPoint:{x:824,y:37}},lean={busy:false};
  const original=globalThis.document;
  globalThis.document={createElement:element};
  try {
    const director=installOwnerCamera({T,host,camera,controls,fpv,cx:0,cy:0,lean,
      section:()=>true,setSection(){},available:()=>true,opening:{x0:659,y0:-7},dogs:()=>[{x:767,y:81}]});
    const [locate,follow,back]=host.children[0].children;
    function tick(dt){director.update(dt);camera.lookAt(controls.target);director.project();assert.ok(camera.position.y>280);}
    function fly(button){
      button.onclick();
      const a=camera.position.clone();
      tick(.09);const b=camera.position.clone();
      tick(.72);const c=camera.position.clone();
      tick(.1);
      assert.ok(a.distanceTo(b)<b.distanceTo(c)*.05);
      assert.ok(c.distanceTo(camera.position)<b.distanceTo(c)*.05);
    }
    tick(0);fly(follow);fly(back);fly(locate);
    const project=(x,y,z)=>new T.Vector3(x,y,z).project(camera);
    const size=(project(824,175,37).y-project(824,0,37).y)/2;
    assert.ok(size>.25&&size<.40,size);
    fpv.displayPoint.x+=70;fly(follow);assert.equal(controls.target.x,894);
    fly(back);assert.ok(start.distanceTo(camera.position)<1e-6);
    fpv.displayPoint.x=824;lean.busy=true;camera.position.set(949,205,293);
    tick(.01);assert.ok(start.distanceTo(camera.position)<2);tick(.9);
    for(const p of [[767,20,81],[824,170,37],[797,110,-7]]){
      const q=project(...p);assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1&&q.z<1);
    }
    lean.busy=false;tick(1);
    assert.ok(start.distanceTo(camera.position)<1e-6&&aim.distanceTo(controls.target)<1e-6);
  } finally {globalThis.document=original;}
});
