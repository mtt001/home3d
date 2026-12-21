import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
import {installGestures,transformPair} from './indoor_gestures.js';
import {createInput} from './fpv_input.js';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const html=read('index.html');
const modulePath=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const THREE=modulePath?await import(pathToFileURL(modulePath)):null;

// Exercise the actual inline adapter. Testing transformPair alone missed the orbit regression.
function adapter(bindings){
  let options;
  const start=html.indexOf('installGestures(canvas,');
  vm.runInNewContext(html.slice(start,html.indexOf('\n});',start)+4),{
    canvas:{},select(){},installGestures(_,args){options=args;},...bindings
  });
  return options.move;
}
const pair=[{x:10,y:20},{x:110,y:20}];
const drag=transformPair(pair,[{x:30,y:30},{x:130,y:30}]);
const pinch=transformPair(pair,[{x:0,y:20},{x:120,y:20}]);
test('overview routes two-finger translation to pan and pinch to dolly, never orbit',()=>{
  const calls=[],controls={enabled:true,enablePan:true,enableZoom:true};
  const move=adapter({controls,fpv:{active:false},pan:(...v)=>calls.push(v),zoom:f=>calls.push(f)});
  move(drag);
  assert.deepEqual(calls,[[20,10]]);
  controls.enablePan=false;
  move(pinch);
  controls.enabled=false;
  move(drag);
  assert.deepEqual(calls,[[20,10],1/1.2]);
  assert.match(html,/ONE:\s*THREE.TOUCH.ROTATE,\s*TWO:\s*THREE.TOUCH.DOLLY_PAN/);
});

test('tilted camera and target translate together in screen space without changing range or bearing',{skip:!THREE},()=>{
  const camera=new THREE.PerspectiveCamera(60,1376/1032,1,5000);
  const controls={enabled:true,enableZoom:true,target:new THREE.Vector3(5,7,9),update(){camera.lookAt(this.target);camera.updateMatrixWorld();}};
  camera.position.set(100,400,300);
  controls.update();
  const target=controls.target.clone(),offset=camera.position.clone().sub(target);
  const env={THREE,camera,controls,canvas:{clientHeight:1032},fpv:{active:false}};
  const pan=vm.runInNewContext(html.slice(html.indexOf('function pan(dx, dy)'),html.indexOf('function orbit(dTheta'))+';pan',env);
  adapter({...env,pan})(drag);
  assert.ok(camera.position.clone().sub(controls.target).distanceTo(offset)<1e-8);
  const projected=target.project(camera);
  assert.ok(Math.abs(projected.x*1376/2-20)<1e-8);
  assert.ok(Math.abs(-projected.y*1032/2-10)<1e-8);
});

test('FPV uses look and FOV, or follow-view pan (owner 12/21) and distance, even with overview controls disabled',()=>{
  const src=read('fpv.js'),start=src.indexOf('gesture(dx,dy,scale){');
  const state={active:true,cardboard:{isActive:()=>false},yaw:0,pitch:0,
    camera:{fov:60,updateProjectionMatrix(){}},clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),
    orbitEnabled:()=>false,orbit:{state:{yaw:0,pitch:0},pans:[],pan(dx,dy){this.pans.push([dx,dy]);},zoom(f){this.factor=f;}}};
  const gesture=vm.runInNewContext('({'+src.slice(start,src.indexOf('setPlayActor(',start))+'}).gesture',state);
  const move=adapter({controls:{enabled:false},fpv:{active:true,gesture}});
  move(drag);move(pinch);
  assert.deepEqual([state.yaw,state.pitch,state.camera.fov],[.08,-.04,50]);
  state.orbitEnabled=()=>true;
  move(drag);move(pinch);
  // Two fingers pan the follow view; one finger (fpv_orbit) still orbits.
  assert.deepEqual(state.orbit.state,{yaw:0,pitch:0});
  assert.deepEqual(state.orbit.pans.filter(([x,y])=>x||y).length>0,true);
  assert.equal(state.orbit.factor,1.2);
  assert.equal(state.camera.fov,50);
  state.cardboard.isActive=()=>true;
  const before=state.orbit.pans.length;move(drag);
  assert.equal(state.orbit.pans.length,before);
});

function fixture(t){
  class Node extends EventTarget{
    style={};
    classList={contains:key=>key==='grouped',add(){},remove(){}};
    append(){} remove(){} setAttribute(){} contains(){return false;}
    querySelector(){return new Node();}
    replaceChildren(title){this.title=title.textContent;}
    showModal(){opened.push(this.title);}
  }
  const opened=[],host=new Node(),canvas=new Node(),events=new EventTarget();
  canvas.parentElement=host;
  const old={window:globalThis.window,document:globalThis.document,PointerEvent:globalThis.PointerEvent};
  Object.assign(globalThis,{window:events,document:{documentElement:host,createElement:()=>new Node(),querySelector:()=>null},PointerEvent:Event});
  t.after(()=>Object.assign(globalThis,old));
  t.mock.timers.enable({apis:['setTimeout']});
  function fire(type,id=1,x=0,target=canvas){
    const e=Object.assign(new Event(type,{cancelable:true}),{pointerId:id,pointerType:'touch',clientX:x,clientY:0,button:0});
    Object.defineProperty(e,'target',{value:target});
    events.dispatchEvent(e);
    if(!e.defaultPrevented)host.dispatchEvent(e);
    return e.defaultPrevented;
  }
  return {opened,canvas,host,fire};
}

test('long press survives small jitter but stops when a furniture drag, pinch or cancellation starts',t=>{
  const {opened,canvas,fire}=fixture(t);
  installGestures(canvas,{pick:()=>({name:'椅子'}),active:()=>false});
  for(const interrupt of [()=>fire('pointermove',1,7),()=>fire('pointerdown',2,90),()=>fire('pointercancel')]){
    fire('pointerdown');t.mock.timers.tick(1);interrupt();t.mock.timers.tick(600);
    fire('pointerup',1);fire('pointerup',2);
    assert.deepEqual(opened,[]);
  }
  fire('pointerdown');t.mock.timers.tick(1);fire('pointermove',1,3);t.mock.timers.tick(600);
  assert.deepEqual(opened,['椅子']);
  assert.equal(fire('pointerup'),true);
});

test('FPV receives both rapid taps, leaves dblclick available and does not claim map touches',t=>{
  const {opened,canvas,host,fire}=fixture(t);
  const taps=[];
  installGestures(canvas,{pick:()=>({name:'桌子'}),active:()=>true});
  const input=createInput({host,canvas,onTap:(x,y)=>taps.push([x,y])});
  input.setActive(true);

  for(let i=0;i<2;i++){
    fire('pointerdown',1,17);t.mock.timers.tick(40);
    fire('pointerup',1,17);t.mock.timers.tick(50);
  }
  assert.deepEqual(taps,[[17,0],[17,0]]);
  assert.equal(fire('dblclick'),false);
  const map={closest:s=>s==='.fpv-mini-map'};
  assert.equal(fire('pointerdown',2,0,map),false);
  assert.equal(fire('pointerup',2,0,map),false);
  t.mock.timers.tick(700);
  assert.deepEqual(opened,[]);
  input.setActive(false);
});

test('an FPV look drag at the tap boundary cancels a hold; the next hold still works',t=>{
  const {canvas,fire,opened}=fixture(t);
  installGestures(canvas,{active:()=>true,pick:()=>({owner:true,name:'主人'})});
  fire('pointerdown');t.mock.timers.tick(1);fire('pointermove',1,8);
  t.mock.timers.tick(600);fire('pointerup',1,8);
  assert.deepEqual(opened,[]);
  fire('pointerdown');t.mock.timers.tick(1);t.mock.timers.tick(600);
  assert.deepEqual(opened,['主人']);
});
