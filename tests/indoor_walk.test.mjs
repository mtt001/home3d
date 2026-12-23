// A walk keeps the home's look until the lens is out of the front door, then fades (owner 12/23).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {walkLook,inFlat,lensInFlat,BUILDING_EXPOSURE,DOOR_FADE} from '../docs/indoor_light.js';
import * as lighting from '../docs/indoor_light.js';

test('the flat keeps its exposure, the street is a plain copy, the corridor is lit',()=>{
  assert.equal(walkLook(1,0,1.7).exposure,1.7);
  assert.equal(walkLook(0,1,1.7).exposure,1);          // 1 leaves every colour as it is
  assert.equal(walkLook(0,0,1.7).exposure,BUILDING_EXPOSURE);
  assert.ok(BUILDING_EXPOSURE>1.2,'the whole tone curve applies indoors');
});

test('the blend has no jump between the three places',()=>{
  for(let i=0;i<40;i++){
    const a=walkLook(1-i/40,0,1.7).exposure,b=walkLook(1-(i+1)/40,0,1.7).exposure;
    assert.ok(Math.abs(a-b)<.02);
  }
});

test('the front door is where the flat ends',()=>{
  assert.ok(inFlat(784,24,210));
  assert.ok(!inFlat(990,600,220),'the landing');
  assert.ok(!inFlat(600,300,-900),'the ground floor under the flat');
  assert.ok(lensInFlat([600,500,210],[1060,600]),'the lens still in the room');
  assert.ok(!lensInFlat([860,650,210],[1060,600]),'following him through the doorway');
  assert.ok(lensInFlat([860,650,210],[900,600]),'both inside');
});

const skip=!(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
test('a walk fades over the door and leaves the home as it found it',{skip},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE);
  const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
  const old=globalThis.document,canvas=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>canvas})};
  try{
    const scene=new T.Scene(),sun=new T.DirectionalLight(),hemisphere=new T.HemisphereLight();
    const renderer={toneMapping:T.NoToneMapping,toneMappingExposure:1,shadowMap:{enabled:true,render(){}}};
    const light=lighting.createIndoorLight({T,scene,renderer,sun,hemisphere,M,cx:0,cy:0});
    const frame={items:[],groups:new Map(),furniture:false,day:1,inside:true,dt:1/30,tier:{name:'Low'}};
    const camera={position:new T.Vector3(500,200,500)},target=new T.Vector3(500,100,500);
    const at=on=>{const s=light.walk({on,camera,target,dt:1/30,lamps:on?0:1});
      light.update({...frame,walkOutdoor:0});light.balance();light.restoreBalance();return s;};
    for(let i=0;i<30;i++)at(false);
    const home=renderer.toneMappingExposure,mode=renderer.toneMapping;
    sun.intensity=.9;
    assert.deepEqual(at(true),{flat:1,lamps:1},'the walk starts as the home was');
    assert.equal(renderer.toneMappingExposure,home);
    camera.position.x=target.x=1100;
    let previous=home,frames=0,state;
    do{
      state=at(true);frames++;
      assert.ok(Math.abs(renderer.toneMappingExposure-previous)<.05,'no step');
      assert.equal(renderer.toneMapping,mode,'one tone curve, no rebuilt shaders');
      assert.ok(scene.environment,'reflections stay in the program');
      previous=renderer.toneMappingExposure;
    }while(state.flat>0&&frames<90);
    assert.ok(frames/30>.5&&frames/30<=DOOR_FADE+.05);
    assert.equal(state.lamps,0);
    assert.equal(renderer.toneMappingExposure,BUILDING_EXPOSURE);
    assert.equal(sun.intensity,.9,'the walk\'s own lights come back after each picture');
  }finally{globalThis.document=old;}
});

// With its own render target a walk built every material twice (start and door) and froze.
test('a walk draws straight to the screen from its first frame',()=>{
  const page=readFileSync(new URL('../docs/index.html',import.meta.url),'utf8');
  assert.match(page,/const effects=inside&&!walking;/);
  assert.match(page,/quality\.update\(effects,/);
});
