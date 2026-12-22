import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createBus} from './command_feedback.js';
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
    assert.equal(host.children.length,1,'only the marker belongs to the camera');
    const events=[];
    let current;
    const command=createBus((event,t)=>{events.push(event);current=t;});
    const follow=()=>director.run('follow',command);
    const back=()=>director.run('overview',command);
    function tick(dt){director.update(dt);camera.lookAt(controls.target);director.project();assert.ok(camera.position.y>280);}
    function fly(button){
      assert.equal(button(),true);
      assert.equal(current.state,'running');
      const a=camera.position.clone();
      tick(.09);const b=camera.position.clone();
      tick(.72);const c=camera.position.clone();
      tick(.1);
      assert.equal(current.state,'done');
      assert.ok(a.distanceTo(b)<b.distanceTo(c)*.05);
      assert.ok(c.distanceTo(camera.position)<b.distanceTo(c)*.05);
    }
    tick(0);assert.equal(back(),false);
    follow();follow();assert.ok(events.includes('highlight'));
    current.cancel();tick(.5);assert.equal(current.state,'cancel');
    assert.ok(start.distanceTo(camera.position)<1e-6);
    fly(follow);
    const project=(x,y,z)=>new T.Vector3(x,y,z).project(camera);
    const size=(project(824,175,37).y-project(824,0,37).y)/2;
    assert.ok(size>.25&&size<.40,size);
    fpv.displayPoint.x+=70;fly(follow);assert.equal(controls.target.x,894);
    assert.ok(camera.position.distanceTo(controls.target)>800);
    fly(back);assert.ok(start.distanceTo(camera.position)<1e-6);
    fpv.displayPoint.x=824;lean.busy=true;camera.position.set(949,205,293);
    tick(.01);assert.ok(start.distanceTo(camera.position)<2);tick(.9);
    for(const p of [[767,20,81],[824,170,37],[797,110,-7]]){
      const q=project(...p);assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1&&q.z<1);
    }
    lean.busy=false;tick(1);
    assert.ok(start.distanceTo(camera.position)<1e-6&&aim.distanceTo(controls.target)<1e-6);
    fpv.active=true;
    let calls=0;
    fpv.followOwner=()=>{calls++;return true;};
    follow();assert.equal(calls,1);assert.equal(current.state,'done');
  } finally {globalThis.document=original;}
});
test('left alone for a minute the overview goes to a dog; a touch hands the camera back',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three).href);
  const element=()=>({children:[],style:{},append(...n){this.children.push(...n);},setAttribute(){},getAttribute(){}});
  const on={}, original=[globalThis.document,globalThis.window];
  globalThis.document={createElement:element};
  globalThis.window={addEventListener(name,f){(on[name]||=[]).push(f);}};
  try {
    const camera=new T.PerspectiveCamera(58,4/3,10,30000), controls={target:new T.Vector3(0,530,0),addEventListener(){}};
    camera.position.set(50,800,1500);
    const maji={id:'maji',x:400,y:200};
    const director=installOwnerCamera({T,host:element(),camera,controls,fpv:{displayAvatar:false,displayPoint:{x:0,y:0}},cx:0,cy:0,
      lean:{busy:false},section:()=>true,setSection(){},available:()=>true,opening:{x0:659,y0:-7},dogs:()=>[maji]});
    const run=s=>{for(let t=0;t<s;t+=.1){director.update(.1);director.project(.1);}};
    run(58);assert.equal(controls.target.y,530);
    run(5);assert.ok(controls.target.distanceTo(new T.Vector3(400,30,200))<2);
    maji.x=520;run(4);assert.ok(Math.abs(controls.target.x-520)<6);
    for(const f of on.pointerdown)f({type:'pointerdown'});
    maji.x=100;run(4);assert.ok(controls.target.x>500,'the viewer keeps the camera');
  } finally {[globalThis.document,globalThis.window]=original;}
});
