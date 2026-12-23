import test from 'node:test';
import assert from 'node:assert/strict';
import {validateJourneyPreferences} from './journey_preferences.js';
import {setWalkPeriod,setSolarClock,skyPeriod} from './layers/night_clock.js';
import {journeyRain} from './journey_rain.js';
test('walk overrides a daylight preview until the player closes',()=>{
  assert.equal(validateJourneyPreferences({time:'night'}).time,'night');
  setSolarClock({minute:720,elevation:60});
  try {
    setWalkPeriod('night');assert.equal(skyPeriod('day'),'night');
    setWalkPeriod(null);assert.equal(skyPeriod('day'),'day');
  } finally {setWalkPeriod(null);setSolarClock(null);}
});
const path=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('rain follows the party and restores shared pavement shader',{skip:!path},async()=>{
  const T=await import(path),root=new T.Group(),road=new T.MeshLambertMaterial();
  const previous=road.onBeforeCompile, rain=journeyRain(T,root,road);
  rain.update([10,20,30],1,.03);
  assert.deepEqual(root.children[0].position.toArray(),[10,20,30]);
  const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};
  road.onBeforeCompile(shader);assert.equal(shader.uniforms.wet.value,1);
  assert.match(shader.vertexShader,/vWp=.*modelMatrix/);
  rain.update([0,0,0],0,.03);assert.equal(root.children[0].visible,false);
  rain.dispose();assert.equal(root.children.length,0);assert.equal(road.onBeforeCompile,previous);
});

test('rain darkens dirt without the sealed road reflection, even with no local lamps',{skip:!path},async()=>{
  const T=await import(path),root=new T.Group(),road=new T.MeshLambertMaterial();
  road.onBeforeCompile=s=>{s.fragmentShader='varying vec2 vTrail;\n'+s.fragmentShader;};
  const rain=journeyRain(T,root,road);
  const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader};
  road.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/float sealed=vTrail\.y>\.5/);
  const noLamps=shader.fragmentShader.replace(/#if NUM_POINT_LIGHTS > 0[\s\S]*?#endif/g,'');
  assert.match(noLamps,/sheen\*wet\*sealed/);
  rain.dispose();
});
