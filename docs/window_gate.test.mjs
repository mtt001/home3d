import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as W from './window_lean.js';
import {createOrbit} from './fpv_orbit.js';
import {stickKind,mapMode2Sticks} from './fpv_input.js';
import {makeDogBrain} from './dog_brain.js';
const skip=!process.env.HOME3D_THREE_MODULE&&'Set HOME3D_THREE_MODULE';
const T=process.env.HOME3D_THREE_MODULE?await import(process.env.HOME3D_THREE_MODULE):null;
class Surface {
 constructor(){this.listeners=new Map();this.classList={contains:()=>false};this.hidden=false;this.children=[];}
 addEventListener(t,f){if(!this.listeners.has(t))this.listeners.set(t,[]);this.listeners.get(t).push(f);}
 dispatchEvent(e){if(!e.target)e.target=this;for(const f of this.listeners.get(e.type)||[])f(e);return true;}
 append(x){this.children.push(x);}
 querySelector(){return this.button??=new Surface();}
 setAttribute(){}
}
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const spec=W.WINDOW_SPECS['客廳臨街窗'];
const g=W.windowGeometry(model.openings.find(o=>o.name==='客廳臨街窗'),spec);
function world(active=true){
 const win=new Surface(),host=new Surface(),canvas=new Surface();
 globalThis.window=win;
 globalThis.document={body:new Surface(),createElement:()=>new Surface(),getElementById:()=>null};
 const dispatch=e=>{win.dispatchEvent(e);canvas.dispatchEvent(e);};
 const items=model.furniture.map(f=>({visible:true,...f}));
 const groups=new Map(items.map(f=>[f.id,new T.Group()]));
 const brain=makeDogBrain(model,items);brain.setLivingRoom({hour:10});
 let pt={x:760,y:400,yaw:0};
 const fpv={active,get playOwner(){return this.active?{...pt}:null},displayPoint:pt,
 placeOwner(p){if(!this.active)return false;pt={...p};return true},
 syncOwner(p){if(this.active)pt={...p};},
 setActive(v){this.active=v},setDisplayAvatar(){},setPlayActor(a){this.actor=a}};
 const orbit=createOrbit({canvas,enabled:()=>fpv.active});
 const camera=new T.PerspectiveCamera(),controls={target:new T.Vector3(),update(){}};
 const lean=W.installWindowLean({T,host,canvas,camera,controls,fpv,groups,cx:0,cy:0,M:model,getItems:()=>items,
 built:{geometry:g,setSash(){},meshes:[],sashes:[]},spec,getBrain:()=>brain,toast(){}});
 const step=s=>{for(let i=0;i<Math.ceil(s*30);i++){brain.update(1/30);lean.tick(1/30);lean.render();}};
 function pointer(type,id,x,y,primary=true){dispatch({type,pointerId:id,clientX:x,clientY:y,isPrimary:primary,button:0,preventDefault(){},stopPropagation(){}});}
 return {lean,fpv,brain,groups,items,step,pointer,canvas,camera,controls,window:win,orbit,get pt(){return pt}};
}
test('chair visibility follows furniture settings and replacement groups in both views',{skip},()=>{
 for(const active of [true,false]){
 const w=world(active);w.items.find(f=>f.id==='客廳-3').visible=false;
 w.lean.start(true);w.step(14);
 assert.equal(w.groups.get('客廳-1').visible,false);
 const replacement=new T.Group();w.groups.set('客廳-3',replacement);w.step(.1);
 assert.equal(replacement.visible,false);
 w.items.find(f=>f.id==='客廳-1').visible=false;
 w.lean.cancel();assert.equal(replacement.visible,false);
 assert.equal(w.groups.get('客廳-1').visible,false);
 }
});
test('drag wheel and manual movement release camera without teleporting',{skip},()=>{
 for(const mode of ['mouse','two','wheel','keys']){
 const w=world();w.lean.start(true);w.step(14);
 if(mode==='mouse'){w.pointer('pointerdown',1,20,20);w.pointer('pointermove',1,60,20);}
 if(mode==='two'){w.pointer('pointerdown',1,20,20);w.pointer('pointerdown',2,60,20,false);}
 if(mode==='wheel')w.window.dispatchEvent({type:'wheel',target:w.canvas});
 if(mode==='keys')window.dispatchEvent({type:'home3d:walk-manual'});
 assert.equal(w.lean.busy,mode!=='keys',mode); if(mode!=='keys')w.lean.cancel();const p={...w.pt};
 w.fpv.placeOwner({x:p.x+30,y:p.y,yaw:1});w.step(10);
 assert.equal(w.pt.x,p.x+30);assert.equal(w.groups.get('客廳-1').visible,true);
 }
});
test('drawn owner follows sequence and dogs keep clearance',{skip},()=>{
 const w=world();w.lean.start(true);
 for(let i=0;i<600;i++){
 w.step(1/30);
 if(!w.lean.busy||['walk','leave'].includes(w.lean.phase))continue;
 const p=w.pt,a=w.fpv.actor.position;
 assert.ok(Math.hypot(p.x-a.x,p.y-a.y)<.01);
 assert.ok(Math.abs(Math.atan2(Math.sin(p.yaw-g.yawIn),Math.cos(p.yaw-g.yawIn)))<.01);
 if(w.lean.phase==='look')for(const d of w.brain.poses)
 assert.ok(Math.hypot(d.x-p.x,d.y-p.y)>=28,d.id+' clearance');
 }
});
test('exit walk mode immediately releases shot and chairs',{skip},()=>{
 const w=world();w.lean.start(true);w.step(14);w.fpv.setActive(false);w.step(1/30);
 assert.equal(w.lean.busy,false);assert.equal(w.groups.get('客廳-1').visible,true);
 assert.equal(w.groups.get('客廳-3').visible,true);
});
test('sofa request takes priority during the first 2.5 seconds',{skip},()=>{
 const w=world();w.lean.start(true);w.step(.5);
 const request=w.brain.requestSofa('狗-2');assert.ok(request);
 w.step(2);assert.equal(w.brain.ownsMove?.(null),false);
 assert.notEqual(w.brain.poses.find(p=>p.id==='狗-2').state,'sit');
 w.lean.cancel();
});
test('camera steering keeps the visit and releases only the picture',{skip},()=>{
 for(const active of [true,false]){
 const w=world(active);w.lean.start(true);w.step(14);
 w.window.dispatchEvent({type:'pointerdown',target:w.canvas,pointerId:1,clientX:10,clientY:10});
 w.window.dispatchEvent({type:'pointermove',target:w.canvas,pointerId:1,clientX:40,clientY:10});
 w.step(.1);assert.equal(w.lean.busy,true);
 assert.equal(w.fpv.actor.ownShot,false);assert.equal(w.groups.get('客廳-1').visible,true);
 }
});
test('drawn clearance through opening and closing',{skip},()=>{
 const w=world();
 for(const [id,along] of [['狗-1',60],['狗-2',240]]){
 const token={soft:true};w.brain.playHold(id,0,'stand',false,token);
 w.brain.playCarry(token,g.plan(along,400));
 }
 w.lean.start(true);
 for(let i=0;i<1000;i++){
 if(i===500)w.lean.close();
 w.step(1/30);
 if(!w.lean.busy)break;
 const p=w.pt;
 for(const d of w.brain.poses)assert.ok(Math.hypot(d.x-p.x,d.y-p.y)>=28,w.lean.phase+' '+d.id+' '+JSON.stringify({p,d}));
 }
});
test('plain window keeps the walking view: he walks there and back, nothing cuts to the overview',{skip},()=>{
 const w=world();w.lean.start(false);assert.equal(w.fpv.active,true);
 let last={...w.pt},far=0;
 for(let i=0;i<34*30;i++){
  if(i===14*30)w.lean.close();
  w.step(1/30);far=Math.max(far,Math.hypot(w.pt.x-last.x,w.pt.y-last.y));last={...w.pt};
 }
 assert.equal(w.fpv.active,true);assert.ok(far<8,`moved ${far} cm in one frame`);
});
test('plain window from the overview frames him and keeps its target',{skip},()=>{
 const w=world(false);w.camera.position.set(700,170,500);w.controls.target.set(0,0,0);
 w.lean.start(false);assert.equal(w.fpv.active,false);
 const c=w.camera.position.clone(),t=w.controls.target.clone();
 assert.notDeepEqual(c.toArray(),[700,170,500]);
 w.step(14);w.lean.close();w.step(20);
 assert.deepEqual(w.camera.position.toArray(),c.toArray());
 assert.deepEqual(w.controls.target.toArray(),t.toArray());
});
test('new walk or scene ends visit without replacing its route',{skip},()=>{
 const w=world();w.lean.start(true);w.step(14);
 w.fpv.playBlocked=true;w.step(.1);assert.equal(w.lean.busy,false);
});

test('each stick is named for what it does, upright and sideways',()=>{
 assert.deepEqual([stickKind(true,false),stickKind(false,false)],['move','look']);
 for(const left of [true,false]){
  const push={x:0,y:1},rest={x:0,y:0},axes=mapMode2Sticks(left?push:rest,left?rest:push);
  assert.equal(stickKind(left,true),axes.forward?'move':'look');
 }
});
test('walked away while the dogs are still coming, he is not brought back; dogs that never come do not hold him',{skip},()=>{
 const w=world();w.lean.start(true);w.step(.1);
 w.fpv.placeOwner({x:w.pt.x+30,y:w.pt.y,yaw:0});const at={...w.pt};w.step(.2);
 assert.equal(w.lean.busy,false);assert.deepEqual([w.pt.x,w.pt.y],[at.x,at.y]);
 const v=world();v.lean.start(true);const from={...v.pt};
 for(let i=0;i<14*30;i++){v.lean.tick(1/30);v.lean.render();}   // the dogs' brain stands still
 assert.ok(Math.hypot(v.pt.x-from.x,v.pt.y-from.y)>20);
});

test('a dog he is asked to pick up at the window is not let go with the others; called back at once he still finds the way out',{skip},()=>{
 const w=world();w.lean.start(false);w.step(16);
 const token={mood:'watch'};assert.ok(w.brain.playGo('狗-2',null,[],0,token)||w.brain.playMove('狗-2',w.pt,80,token));
 w.fpv.playGesture={turningToPickup:true,reaches:[]};w.step(.1);
 assert.equal(w.lean.busy,false);assert.equal(w.brain.ownsMove(token),true);
 // Sent off and called back before he has left: the way out still ends on open floor.
 const v=world();let exit=null;v.fpv.syncOwner=function(p,back){if(this.active)v.fpv.placeOwner(p);exit=back;};
 v.lean.start(false);v.step(16);const first=exit.at(-1);v.lean.cancel();v.step(8);
 v.lean.start(false);v.step(3);
 assert.ok(v.lean.busy);assert.ok(Math.hypot(exit.at(-1).x-first.x,exit.at(-1).y-first.y)<30,JSON.stringify([first,exit]));
});

test('the chairs wait for him however slowly he leaves the window',{skip},()=>{
 const w=world();let exit=null;w.fpv.syncOwner=(p,back)=>{exit=back;w.fpv.placeOwner(p);};
 w.lean.start(false);w.step(16);const g=w.groups.get('客廳-1'),aside={x:g.position.x,z:g.position.z};
 w.lean.cancel();w.step(20);
 assert.ok(Math.hypot(g.position.x-aside.x,g.position.z-aside.z)<1,'a chair came back onto him');
 const out=exit.at(-1);w.fpv.placeOwner({x:out.x-200,y:out.y+200,yaw:0});w.step(4);
 assert.ok(Math.hypot(g.position.x-aside.x,g.position.z-aside.z)>5||w.lean.busy===false&&g.visible,'and they do come back');
});

test('sitting down after the window, he does not keep the chair out of its place',{skip},()=>{
 const w=world();const g=w.groups.get('客廳-1'),home={x:g.position.x,z:g.position.z};
 w.lean.start(false);w.step(16);assert.ok(Math.hypot(g.position.x-home.x,g.position.z-home.z)>5);
 w.lean.cancel();w.fpv.seated=true;w.step(4);
 assert.ok(Math.hypot(g.position.x-home.x,g.position.z-home.z)<.1);
});
