import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import * as W from './window_lean.js';
import {createOrbit} from './fpv_orbit.js';
import {makeDogBrain} from './dog_brain.js';
const require=createRequire('/Users/mengtatsai/.hermes/hermes-agent/package.json');
const {JSDOM}=require('jsdom');
const T=await import(process.env.HOME3D_THREE_MODULE);
const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const spec=W.WINDOW_SPECS['客廳臨街窗'];
const g=W.windowGeometry(model.openings.find(o=>o.name==='客廳臨街窗'),spec);
function world(active=true){
 const dom=new JSDOM('<div id=host><canvas></canvas></div>');
 globalThis.window=dom.window;globalThis.document=dom.window.document;
 globalThis.CustomEvent=dom.window.CustomEvent;
 const host=document.querySelector('#host'),canvas=document.querySelector('canvas');
 const items=model.furniture.map(f=>({visible:true,...f}));
 const groups=new Map(items.map(f=>[f.id,new T.Group()]));
 const brain=makeDogBrain(model,items);brain.setLivingRoom({hour:10});
 let pt={x:840,y:340,yaw:0};
 const fpv={active,get playOwner(){return this.active?{...pt}:null},displayPoint:pt,
 placeOwner(p){if(!this.active)return false;pt={...p};return true},
 setActive(v){this.active=v},setDisplayAvatar(){},setPlayActor(a){this.actor=a}};
 const orbit=createOrbit({canvas,enabled:()=>fpv.active});
 const camera=new T.PerspectiveCamera(),controls={target:new T.Vector3(),update(){}};
 const lean=W.installWindowLean({T,host,canvas,camera,controls,fpv,groups,cx:0,cy:0,M:model,getItems:()=>items,
 built:{geometry:g,setSash(){},meshes:[],sashes:[]},spec,getBrain:()=>brain,toast(){}});
 const step=s=>{for(let i=0;i<Math.ceil(s*30);i++){brain.update(1/30);lean.tick(1/30);lean.render();}};
 function pointer(type,id,x,y,primary=true){const e=new dom.window.MouseEvent(type,{bubbles:true,cancelable:true,clientX:x,clientY:y,button:0});
 Object.defineProperties(e,{pointerId:{value:id},isPrimary:{value:primary},pointerType:{value:'touch'}});canvas.dispatchEvent(e);}
 return {lean,fpv,brain,groups,items,step,pointer,canvas,camera,orbit,get pt(){return pt}};
}
test('chair visibility follows furniture settings and replacement groups in both views',()=>{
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
test('drag wheel and manual movement release camera without teleporting',()=>{
 for(const mode of ['mouse','two','wheel','keys']){
 const w=world();w.lean.start(true);w.step(14);
 if(mode==='mouse'){w.pointer('pointerdown',1,20,20);w.pointer('pointermove',1,60,20);}
 if(mode==='two'){w.pointer('pointerdown',1,20,20);w.pointer('pointerdown',2,60,20,false);}
 if(mode==='wheel')w.canvas.dispatchEvent(new window.WheelEvent('wheel',{bubbles:true}));
 if(mode==='keys')window.dispatchEvent(new window.Event('home3d:walk-manual'));
 assert.equal(w.lean.busy,false,mode);const p={...w.pt};
 w.fpv.placeOwner({x:p.x+30,y:p.y,yaw:1});w.step(10);
 assert.equal(w.pt.x,p.x+30);assert.equal(w.groups.get('客廳-1').visible,true);
 }
});
test('drawn owner follows sequence and dogs keep clearance',()=>{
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
test('exit walk mode immediately releases shot and chairs',()=>{
 const w=world();w.lean.start(true);w.step(14);w.fpv.setActive(false);w.step(1/30);
 assert.equal(w.lean.busy,false);assert.equal(w.groups.get('客廳-1').visible,true);
 assert.equal(w.groups.get('客廳-3').visible,true);
});
test('sofa request takes priority during the first 2.5 seconds',()=>{
 const w=world();w.lean.start(true);w.step(.5);
 const request=w.brain.requestSofa('狗-2');assert.ok(request);
 w.step(2);assert.equal(w.brain.ownsMove?.(null),false);
 assert.notEqual(w.brain.poses.find(p=>p.id==='狗-2').state,'sit');
 w.lean.cancel();
});
