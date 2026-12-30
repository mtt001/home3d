import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as hours from './hour_light.js';
const {hourState,skyOf,createHourLight,twilightSky,etchedSky}=hours;
import * as toon from './toon.js';
const {eveningPalette}=toon;
import {apertures} from './solar_math.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
class V {
  constructor(...v){this.set(...v)}
  set(...v){[this.x,this.y,this.z,this.w]=v;return this}
}
const make=()=>createHourLight({Vector2:V,Vector3:V,Vector4:V},M,472,341,apertures(M));
const rgb=v=>[v.x,v.y,v.z];
test('dawn stays cool and colour is continuous across azimuth',()=>{
  const a=[],b=[];
  for(let h=-8;h<=10;h+=.25){
    twilightSky(h,1,a,110);assert.ok(a[2]>a[0]);
    etchedSky(h,a,110);assert.ok(a[2]>a[0]);
    etchedSky(h,a,190);etchedSky(h,b,190.01);
    a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<.001));
    twilightSky(h,1,a,190);twilightSky(h,1,b,190.01);
    a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<.001));
  }
});
test('etched lighting restores outside and fades on walks in either direction',()=>{
  const l=make();
  l.update({active:false,period:'day'});
  const base=rgb(l.frost.value);
  assert.equal(l.frostDay.value,1);
  for(const period of ['night','day']){
    l.update({active:true,period,power:1});
    for(const k of [1,.5,0,.5,1]){l.share(k);assert.equal(l.frostShare.value,k);}
    l.share(0,.06,1);assert.equal(l.frostShare.value,1,'lights out in the flat: the etched pane must not go back to its outside grey');assert.equal(l.paneShare.value,.06);l.share(1);
    l.update({active:false,period:period==='day'?'night':'day'});
    assert.deepEqual(rgb(l.frost.value),base);
    assert.equal(l.uniforms.hourNight.value,0);
    assert.equal(l.uniforms.hourFace.value,0);
    assert.equal(l.frostShare.value,0);
  }
  l.dispose();
});
test('etched glass darkens steadily from day to night',()=>{
  const c=[],luma=()=>.2126*c[0]+.7152*c[1]+.0722*c[2];
  let last=Infinity,night,day;
  for(let h=42;h>=-18;h-=.1){
    etchedSky(h,c);
    const v=luma();
    assert.ok(v<=last+1e-8,'height '+h);
    if(h===42)day=v;
    last=night=v;
  }
  assert.ok(night<day*.25);
  etchedSky(4,c);assert.ok(c[0]>c[2]);
  etchedSky(-8,c);assert.ok(c[2]>c[0]);
});
const sky=h=>({elevation:h,azimuth:242,vector:[.88*Math.cos(h*Math.PI/180),Math.sin(h*Math.PI/180),.47*Math.cos(h*Math.PI/180)]});

test('twilight goes from warm to blue without a colour discontinuity',()=>{
  const l=make();
  let last;
  for(let h=-18;h<=10.001;h+=.01){
    l.update({active:true,glow:.4,sky:sky(h)});
    const now=rgb(l.pane.value);
    if(last)now.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<.004,'height '+h));
    last=now;
  }
  const a=[],b=[];
  twilightSky(4,1,a);twilightSky(-8,1,b);
  assert.ok(a[0]>a[2]&&b[2]>b[0]);
  l.dispose();
});

test('drawn cloth and rain remove the direct patch while retaining diffuse light',()=>{
  const l=make();
  l.update({active:true,sky:sky(1),curtain:1});
  const open=l.uniforms.hourDiffuse.value;
  l.update({active:true,sky:sky(1),curtain:0});
  assert.ok(l.uniforms.hourDiffuse.value>0&&l.uniforms.hourDiffuse.value<open*.2);
  assert.ok(l.uniforms.hourSoft.value>0);
  assert.equal(l.uniforms.hourSun.value,0);
  l.update({active:true,sky:sky(1),curtain:1,overcast:1});
  assert.equal(l.uniforms.hourSun.value,0);
  assert.ok(l.uniforms.hourDiffuse.value>0&&l.uniforms.hourDiffuse.value<open*.5);
  const c=[];twilightSky(2,.14,c);
  assert.ok(Math.max(...c)-Math.min(...c)<.15);
  l.dispose();
});

test('mats use the same floor pool calculation and coordinates',()=>{
  const l=make();
  const shader=()=>({uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <opaque_fragment>'});
  const mat=shader(),floor=shader();
  l.attachMat(mat);l.attach(floor,true);
  assert.equal(mat.uniforms.hourLampA,floor.uniforms.hourLampA);
  assert.match(mat.vertexShader,/probeWorld=\(modelMatrix/);
  assert.equal(mat.fragmentShader.slice(mat.fragmentShader.indexOf('if(hourOn>')),floor.fragmentShader.slice(floor.fragmentShader.indexOf('if(hourOn>')).replace('outgoingLight=mix(before,outgoingLight,hourOn);','outgoingLight=mix(before,outgoingLight,hourOn*max(hourNight,hourTwilight));'));
  l.dispose();
});

test('sky gradient changes continuously over the evening',()=>{
  let last;
  for(let h=-18;h<=10;h+=.01){
    const now=eveningPalette(h).map(x=>parseInt(x.slice(1),16));
    if(last)now.forEach((v,i)=>[0,8,16].forEach(s=>assert.ok(Math.abs(((v>>s)&255)-((last[i]>>s)&255))<=1)));
    last=now;
  }
});

test('one second of solar motion and lamp ramp has no large step',()=>{
  const l=make();
  let last;
  for(let s=0;s<3600;s++){
    const h=4-s*.0042;
    l.update({active:true,sky:sky(h),curtain:Math.min(1,s/90),power:Math.min(1,s/180),glow:.4});
    const now=[...rgb(l.pane.value),l.uniforms.hourSun.value,l.uniforms.hourDiffuse.value,l.uniforms.hourLampA.value.w];
    if(last)now.forEach((v,i)=>assert.ok(Math.abs(v-last[i])<.025,'second '+s+' channel '+i));
    last=now;
  }
  l.dispose();
});

test('a preset change eases the room and pane on the render clock',()=>{
  const l=make();
  l.update({active:true,period:'day',dt:.016,glow:.4});
  const before=l.uniforms.hourNight.value;
  l.update({active:true,period:'night',dt:.016,glow:.4});
  assert.ok(l.uniforms.hourNight.value>before&&l.uniforms.hourNight.value<.1);
  for(let i=0;i<240;i++)l.update({active:true,period:'night',dt:.016,glow:.4});
  assert.ok(l.uniforms.hourNight.value>.999);
  l.dispose();
});

test('eased grade returns to its requested value and clears outside',()=>{
  const l=make();
  l.update({active:true,period:'day',dt:.016});
  l.update({active:true,period:'night',dt:.016,power:1});
  assert.ok(l.uniforms.hourNight.value>0&&l.uniforms.hourNight.value<.1);
  assert.equal(l.uniforms.hourFace.value,l.uniforms.hourNight.value);
  for(let i=0;i<300;i++)l.update({active:true,period:'night',dt:.016,power:1});
  assert.ok(l.uniforms.hourNight.value>.999);
  l.update({active:false,period:'day'});
  assert.equal(l.uniforms.hourNight.value,0);
  assert.equal(l.uniforms.hourFace.value,0);
  l.dispose();
});

const T=await import(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE||'three').catch(()=>null);
test('indoor rig eases and restores the requested lights after each render',{skip:!T},async()=>{
  const {createIndoorLight}=await import('./indoor_light.js');
  const old=globalThis.document;
  const ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.document={createElement:()=>({getContext:()=>ctx})};
  try{
    const sun=new T.DirectionalLight(0xffffff,1.25),hemi=new T.HemisphereLight(0xffffff,0x998877,2.25);
    const fill=new T.AmbientLight(),renderer={shadowMap:{render(){},enabled:true},toneMapping:0,toneMappingExposure:1};
    const l=createIndoorLight({T,scene:new T.Scene(),renderer,sun,hemisphere:hemi,fill,M,cx:472,cy:341});
    const frame=period=>{
      l.update({inside:true,items:[],groups:new Map(),furniture:false,day:1,period,dt:.016});
      l.balance();const v=hemi.intensity;l.restoreBalance();return v;
    };
    frame('day');
    hemi.intensity=.5625;sun.intensity=.035;
    const first=frame('night');
    assert.ok(first>.5625&&first<2.25);
    for(let i=0;i<200;i++)frame('night');
    assert.equal(hemi.intensity,.5625);assert.equal(sun.intensity,.035);
    assert.ok(Math.abs(frame('night')-.5625)<.001);
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});

// Values captured from 1f1da32 for the unchanged presets, with glow=.4 and power=1.
test('morning, day and full night match the base state and uniforms',()=>{
  const expected={
    morning:[.8807008,.97014016,1.10925248,1,0,1,1,.6,.17614016,.28716148736,.443700992],
    day:[1.03,1,.95,1,0,1,1,.6,.206,.296,.38],
    night:[1.34,.83,.42,0,1,0,0,0,.1422,.208272,.3872]
  };
  const l=make();
  const rays={
    morning:[.3617058407095,.4448514258243,-.8193144046938,-.8570289433163,.4653287495287,.2212928945543],
    day:[0,.6156614753257,-.7880107536067,-.7230245530553,.5648886909136,.3976635041804],
    night:[-.3599556011059,.4235592596939,-.8312818527792,-.8654064753423,.4409466233442,-.2379867807191]
  };
  for(const period of Object.keys(expected)){
    const s=hourState(skyOf(period));
    l.update({active:true,period,glow:.4,power:1});
    const values=[...s.colour,s.cast,s.night,s.dusk,s.gainLiving,s.gainKitchen,...rgb(l.pane.value)];
    values.forEach((v,i)=>assert.ok(Math.abs(v-expected[period][i])<.00001,period+' '+i));
    const u=l.uniforms;
    [...s.living,...s.kitchen,...rgb(u.hourRayL.value),...rgb(u.hourRayK.value)].forEach((v,i)=>
      assert.ok(Math.abs(v-rays[period][i%6])<.00001,period+' ray '+i));
    [...rgb(u.hourColour.value),u.hourCast.value,u.hourNight.value,u.hourDusk.value,
      u.hourGain.value.x,u.hourGain.value.y].forEach((v,i)=>assert.ok(Math.abs(v-expected[period][i])<.00001));
  }
  l.dispose();
});
