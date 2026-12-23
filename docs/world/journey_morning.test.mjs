import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';

const path=process.env.HOME3D_THREE_MODULE;
let T,createDaylight,createJourneyLighting;
if(path){
  // The world layers import the bare 'three' name the page maps with its import map.
  const url=new URL('file://'+path).href;
  const addons=new URL('../examples/jsm/',url).href;
  register('data:text/javascript,'+encodeURIComponent(
    `export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(url)},shortCircuit:true};`+
    `if(s.startsWith('three/addons/'))return{url:${JSON.stringify(addons)}+s.slice(13),shortCircuit:true};return n(s,c)}`));
  globalThis.addEventListener??=()=>{};globalThis.removeEventListener??=()=>{};
  T=await import(url);
  ({createDaylight}=await import('../daylight.js'));
  ({createJourneyLighting}=await import('./journey_lighting.js'));
}

function setup(){
  const scene=new T.Scene();scene.background=new T.Color(0);
  const hemisphere=new T.HemisphereLight(0x91b8ff,0xd8d2c4,2.25);scene.add(hemisphere);
  const sun=new T.DirectionalLight(0xffffff,1.25),fill=new T.HemisphereLight();
  const daylight=createDaylight({THREE:T,scene,hemisphere,sun,fill});
  let resets=0;
  const lighting=createJourneyLighting({THREE:T,scene,camera:new T.PerspectiveCamera(),sun,daylight,
    resetShadows:()=>resets++,cx:0,cy:0,source:{details:{derived:[]}},
    context:{ground:()=>0,transform:{anchor:[0,0],sceneToWorld:(x,y,z)=>[x/100,y/100,z/100],worldToScene:(a,b,c)=>[a*100,b*100,c*100]}}});
  const state=()=>[sun.intensity,sun.color.getHex(),...sun.position.toArray(),hemisphere.intensity,
    hemisphere.color.getHex(),hemisphere.groundColor.getHex()];
  return {lighting,state,sun,hemisphere,resets:()=>resets};
}

test('a clear morning outdoors gets a lower, stronger, warm sun; everything else keeps the preset',
  {skip:!T&&'needs Three'},()=>{
  const {lighting,state,sun,resets}=setup(),at=[0,-1200,5000];
  lighting.setTime('morning');
  const preset=state();
  lighting.update(at,0,false,.016,'corridor',0);
  assert.deepEqual(state(),preset,'indoors');
  lighting.update(at,1,true,.016,'outdoor-route',0);
  assert.deepEqual(state(),preset,'rain');
  lighting.update(at,1,false,.016,'outdoor-route',.9);
  assert.deepEqual(state(),preset,'overcast or mist');
  lighting.update(at,1,false,.016,'outdoor-route',.3);
  assert.ok(sun.intensity>2&&sun.position.y<720&&sun.color.r>sun.color.b,'clear morning');
  assert.equal(resets(),1,'shadows restart from the new sun direction');
  lighting.update(at,0,false,.016,'corridor',.3);
  assert.deepEqual(state(),preset,'back indoors, hemisphere tint included');
  for(const time of ['dusk','night']){
    lighting.update(at,1,false,.016,'outdoor-route',0);lighting.setTime(time);
    const fixed=state();
    lighting.update(at,1,false,.016,'outdoor-route',0);
    if(time==='night'){
      // Street glow: more fill light outdoors at night (sun and sky colour untouched), none indoors.
      const lit=state();
      assert.ok(lit[5]>fixed[5]*1.4&&lit[5]<fixed[5]*2.1,'night streets are filled');
      assert.deepEqual(lit.slice(0,5),fixed.slice(0,5));
      lighting.update(at,0,false,.016,'corridor',0);
      assert.deepEqual(state(),fixed,'indoors at night keeps the preset');
    }else assert.deepEqual(state(),fixed,time);
    lighting.setTime('morning');
    assert.deepEqual(state(),preset,'no leftover after '+time);
  }
  lighting.update(at,1,false,.016,'outdoor-route',0);
  lighting.dispose();
  assert.equal(state()[6],0x91b8ff,'dispose gives the sky tint back');
});

test('the walk reads the live cloud cover',()=>{
  const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
  assert.match(read('../home_weather.js'),/old\.dataset\.cloud=cloud/);
  assert.match(read('./journey_player.js'),/weather\?\.dataset\?\.cloud/);
});

test('the walk borrows the sun for cool night edges and restores the room',{skip:!T},()=>{
  const {lighting,sun}=setup();
  lighting.setTime('night');
  assert.ok(sun.intensity>.2&&sun.intensity<.65&&sun.color.b>sun.color.r);
  lighting.dispose();
  assert.equal(sun.intensity,1.25);
});
