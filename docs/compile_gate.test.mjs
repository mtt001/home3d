import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createCompileGate,BATCH,SLICE_MS,MAX_HOLD_MS,MAX_FREEZE_MS,REST_MS} from './compile_gate.js';

const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
const skip=!path;
const T=path?await import(pathToFileURL(path).href):null;

// A renderer that links nothing until the test says so.
function setup({parallel=true}={}){
  const programs=[],compiled=[],targets=[],holds=[];
  let target=null,clock=0,linked=false;
  const renderer={
    extensions:{has:()=>parallel},shadowMap:{enabled:false},info:{programs},
    getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},
    compile(proxy){proxy.traverse(object=>{
      compiled.push(object.name);targets.push(!!target);
      object.material.version++;            // as three does for transparent double-sided materials
      programs.push({isReady:()=>linked});
    });}
  };
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  camera.updateMatrixWorld();
  const add=(name,z=-5)=>{const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    mesh.name=name;mesh.position.z=z;scene.add(mesh);mesh.updateMatrixWorld();return mesh;};
  const gate=createCompileGate(T,renderer,{now:()=>clock,onHold:value=>holds.push(value)});
  return {renderer,scene,camera,gate,add,compiled,targets,holds,
    link:(value=true)=>{linked=value;},tick:ms=>{clock+=ms;}};
}

test('nothing is drawn until new shaders are linked, then they are not compiled again',{skip},()=>{
  const s=setup();s.add('sofa');
  assert.equal(s.gate(s.scene,s.camera),false);
  assert.equal(s.gate(s.scene,s.camera),false);
  s.link();
  assert.equal(s.gate(s.scene,s.camera),true);
  assert.equal(s.gate(s.scene,s.camera),true);
  assert.deepEqual(s.compiled,['sofa']);
  assert.deepEqual(s.holds,[true,false]);
});

test('a new material or a render-state change compiles again',{skip},()=>{
  const s=setup(),mesh=s.add('wall');s.link();
  s.gate(s.scene,s.camera);
  mesh.material=new T.MeshLambertMaterial();s.gate(s.scene,s.camera);
  s.renderer.shadowMap.enabled=true;s.gate(s.scene,s.camera);
  s.gate(s.scene,s.camera,true);
  assert.equal(s.compiled.length,4);
  assert.deepEqual(s.targets,[false,false,false,true],'the post pass needs the off-screen variant');
  assert.equal(s.renderer.getRenderTarget(),null);
});

test('meshes outside the view are linked afterwards and never hold the frame',{skip},()=>{
  const s=setup();s.add('front');s.add('behind',50);
  assert.equal(s.gate(s.scene,s.camera),false);
  assert.deepEqual(s.compiled,['front']);
  s.link();
  assert.equal(s.gate(s.scene,s.camera),true);
  s.link(false);
  assert.deepEqual(s.compiled,['front','behind']);
  assert.equal(s.gate(s.scene,s.camera),true);
});

test('many meshes out of view are linked a few per frame, never in one stall (owner 12/22)',{skip},()=>{
  const s=setup();s.link();
  for(let i=0;i<BATCH*3+2;i++)s.add('m'+i,50);
  for(let i=1;i<=4;i++){
    assert.equal(s.gate(s.scene,s.camera),true);
    assert.equal(s.compiled.length,Math.min(BATCH*3+2,BATCH*i));
  }
});

test('a shader that never links cannot freeze the view, and old browsers are untouched',{skip},()=>{
  const s=setup();s.add('sofa');
  assert.equal(s.gate(s.scene,s.camera),false);
  s.tick(MAX_HOLD_MS);
  assert.equal(s.gate(s.scene,s.camera),true);
  const old=setup({parallel:false});old.add('sofa');
  assert.equal(old.gate(old.scene,old.camera),true);
  assert.equal(old.compiled.length,0);
});

test('once a picture is up, a freeze is short and is followed by a rest',{skip},()=>{
  const s=setup();s.add('sofa');s.link();
  assert.equal(s.gate(s.scene,s.camera),true);
  s.link(false);s.add('tile1');
  assert.equal(s.gate(s.scene,s.camera),false);
  s.tick(MAX_FREEZE_MS);
  assert.equal(s.gate(s.scene,s.camera),true);
  s.add('tile2');s.tick(REST_MS-1);
  assert.equal(s.gate(s.scene,s.camera),true,'a stream of tiles cannot chain freezes');
  s.add('tile3');s.tick(1);
  assert.equal(s.gate(s.scene,s.camera),false);
});

test('the page gates the draw, keeps the boot note up and warms the post pass',()=>{
  const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
  assert.match(read('./index.html'),/!renderer\.compileGate\(scene,camera,!!\(indoorLight&&quality\.effects\)\)\)return;/);
  assert.match(read('./indoor_ui.css'),/html\[data-home3d-drawn\] \.home-boot,/);
  assert.match(read('./render_quality.js'),/await next\.warm\(current\.samples\)/);
});

test('a large batch after the first picture is spread over frames, and nothing half ready is drawn',{skip},()=>{
  const s=setup();s.add('home');s.link();
  assert.equal(s.gate(s.scene,s.camera),true);
  for(let i=0;i<BATCH*3;i++)s.add('street '+i);
  const compile=s.renderer.compile;
  s.renderer.compile=proxy=>{compile(proxy);s.tick(SLICE_MS);};
  for(let frame=1;frame<=2;frame++){
    assert.equal(s.gate(s.scene,s.camera),false);
    assert.equal(s.compiled.length,1+BATCH*frame);
  }
  assert.equal(s.gate(s.scene,s.camera),true);
  assert.equal(s.compiled.length,1+BATCH*3);
});
