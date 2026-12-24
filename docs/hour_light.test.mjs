import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hourState,skyOf,createHourLight} from './hour_light.js';
import {lighting,apertures} from './solar_math.js';

const at=(hhmm,sky='sunny')=>({...lighting(new Date(`2026-12-24T${hhmm}:00+08:00`),sky),sky});
const hours=['07:30','12:00','17:15','21:30'];
const state=(hhmm,options,sky)=>hourState(at(hhmm,sky),options);
const warmth=s=>s.colour[0]/s.colour[2];

test('morning is cool, noon neutral, dusk amber, night has no window patch',()=>{
  const [morning,noon,dusk,night]=hours.map(h=>state(h));
  assert.ok(warmth(morning)<.85&&warmth(morning)>.72,'slightly cool, not blue');
  assert.ok(warmth(noon)>1&&warmth(noon)<1.15);
  assert.ok(warmth(dusk)>2.4);
  assert.ok(morning.gainLiving>.6&&noon.gainLiving>.6&&dusk.gainLiving>.4);
  assert.equal(night.gainLiving,0);assert.equal(night.gainKitchen,0);
  assert.deepEqual([morning.night,noon.night,night.night],[0,0,1]);
  assert.ok(dusk.night<.2);
});
test('the patch leans away from the sun, reaches further when it is low, and always enters from outside',()=>{
  const [morning,noon,dusk]=hours.map(h=>state(h));
  assert.ok(morning.living[0]>.25&&dusk.living[0]<-.25&&Math.abs(noon.living[0])<.1);
  assert.ok(noon.living[1]>morning.living[1]&&noon.living[1]>dusk.living[1]);
  for(const s of [morning,noon,dusk]){
    assert.ok(s.living[2]<0&&s.kitchen[0]<0);
    for(const v of [s.living,s.kitchen])assert.ok(Math.abs(Math.hypot(...v)-1)<1e-9);
  }
});
test('the west-facing kitchen door is strongest towards dusk',()=>{
  const [morning,noon]=hours.map(h=>state(h));
  const late=state('16:15');
  assert.ok(late.gainKitchen>1.3&&late.gainKitchen>noon.gainKitchen&&noon.gainKitchen>morning.gainKitchen*.99);
});
test('the curve has no jumps through the day',()=>{
  let last;
  for(let m=0;m<1440;m+=5){
    const s=state(`${String(m/60|0).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`);
    // The colour only shows while there is daylight to carry it.
    const now=[...s.colour.map(v=>v*s.cast),s.night,s.gainLiving,s.gainKitchen];
    if(last)now.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<.3,`minute ${m}, value ${i}`));
    last=now;
  }
});
test('drawn curtains, rain and heavy cloud take the patch and much of the colour away',()=>{
  const clear=state('12:00');
  assert.ok(state('12:00',{curtain:0}).gainLiving<clear.gainLiving*.2);
  assert.equal(state('12:00',{curtain:0}).gainKitchen,clear.gainKitchen);
  assert.ok(hourState({...at('12:00','rain'),wet:true}).gainLiving<clear.gainLiving*.2);
  assert.ok(state('12:00',{},'overcast').gainLiving<clear.gainLiving*.3);
  assert.ok(state('12:00',{overcast:1}).gainLiving<clear.gainLiving*.3);
  assert.ok(warmth(state('17:15',{},'overcast'))<warmth(state('17:15'))*.7);
});
test('the light button presets stand for hours; the original look has none',()=>{
  assert.equal(skyOf('default'),null);assert.equal(skyOf(undefined),null);
  assert.ok(hourState(skyOf('night')).night===1&&hourState(skyOf('day')).night===0);
});

class V{constructor(...a){this.set(...a)}set(...a){[this.x,this.y,this.z,this.w]=a;return this}}
test('only uniforms change with the hour, and nothing shows without a sky',()=>{
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const light=createHourLight({Vector2:V,Vector3:V,Vector4:V},M,450,340,apertures(M));
  const shader={uniforms:{},fragmentShader:'void main(){\n#include <opaque_fragment>\n}'};
  light.attach(shader,true);
  const code=shader.fragmentShader,held=Object.values(shader.uniforms).map(u=>u.value);
  // Reserved in GLSL ES 3.00: the floor went missing once.
  assert.doesNotMatch(code.replace(/\/\/.*$/gm,''),/\b(patch|sample)\b/);
  light.update({active:true,period:'default',glow:.5});
  assert.equal(shader.uniforms.hourOn.value,0);
  assert.deepEqual([light.pane.value.x,light.pane.value.y,light.pane.value.z],[.25,.37,.5]);
  for(const period of ['morning','day','dusk','night'])light.update({active:true,period,power:1,glow:.4});
  assert.equal(shader.uniforms.hourOn.value,1);assert.equal(shader.uniforms.hourNight.value,1);
  assert.equal(shader.uniforms.hourLampA.value.w,1);
  assert.equal(shader.fragmentShader,code);
  Object.values(shader.uniforms).forEach((u,i)=>assert.equal(u.value===held[i]||typeof u.value==='number',true));
  light.share(0);assert.equal(shader.uniforms.hourOn.value,0);
  light.update({active:false,period:'night'});assert.equal(shader.uniforms.hourOn.value,0);
  light.dispose();
});

test('the lights get the hour only while it shows, and only his face takes the night fill',async()=>{
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const T={Vector2:V,Vector3:V,Vector4:V};
  const light=createHourLight(T,M,450,340,apertures(M));
  light.update({active:true,period:'default'});assert.equal(light.grade(),null);
  light.update({active:true,period:'dusk'});assert.ok(light.grade().colour[0]>light.grade().colour[2]);
  light.dispose();
  const {portraitLighting}=await import('./room_portrait.js');
  const fill=dog=>{
    const material={isMeshStandardMaterial:true,metalness:0,userData:{portraitShader:true},onBeforeCompile(){},customProgramCacheKey:()=>'k'};
    portraitLighting(T,{map:{},power:{value:new V()}},0,0,light.uniforms).apply(material,dog);
    const shader={uniforms:{},fragmentShader:'#include <opaque_fragment>'};
    material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.portraitNight,light.uniforms.hourFace);
    assert.equal(shader.uniforms.portraitKey,light.uniforms.hourKey);
    return shader.fragmentShader.match(/float nightFace=portraitOn\*portraitNight\*(.*);/)[1];
  };
  assert.match(fill(false),/smoothstep/);
  assert.equal(fill(true),'0.');
});

test('the night fill on his face goes out with the lamps',()=>{
  const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
  const light=createHourLight({Vector2:V,Vector3:V,Vector4:V},M,450,340,apertures(M));
  light.update({active:true,period:'night',power:1});assert.equal(light.uniforms.hourFace.value,1);
  light.update({active:true,period:'night',power:0});assert.equal(light.uniforms.hourFace.value,0);
  assert.equal(light.uniforms.hourNight.value,1);
  light.dispose();
});
