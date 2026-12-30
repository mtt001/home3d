import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hourState,createHourLight} from './hour_light.js';
import {solarPosition,apertures} from './solar_math.js';
import {createRoomLamps} from './room_lamps.js';
import * as indoor from './indoor_light.js';

const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const T=await import(process.env.THREE_MODULE||'three').catch(()=>null);
const skip=T?false:'three.js not installed';
const at=hhmm=>{
  const {elevation,azimuth}=solarPosition(new Date('2026-12-29T'+hhmm+':00+08:00'));
  const a=azimuth*Math.PI/180,h=elevation*Math.PI/180;
  return {elevation,azimuth,vector:[Math.sin(a)*Math.cos(h),Math.sin(h),-Math.cos(a)*Math.cos(h)]};
};

test('18:00 is between day and night, and the twilight drains without a jump',()=>{
  const dusk=hourState(at('18:00')).dusk,late=hourState(at('21:30')).dusk;
  assert.ok(dusk>.3&&dusk<.9,'dusk '+dusk);
  assert.equal(late,0);
  let last=hourState(at('16:00')).dusk;
  for(let m=16*60+1;m<=20*60;m++){
    const now=hourState(at(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'))).dusk;
    assert.ok(now<=last&&last-now<.03,'jump at minute '+m);
    last=now;
  }
});

test('the two lamp models agree, and the kitchen lamp stands clear of the wall cabinets',{skip},()=>{
  const spot=createRoomLamps(M).spots.kitchen;
  const hours=createHourLight(T,M,472,341,apertures(M));
  const pool=hours.uniforms.hourLampC.value;
  assert.deepEqual([pool.x,pool.z],[spot.x,spot.y]);
  const front=Math.min(...M.furniture.filter(f=>f.category==='wallcab'&&f.y>528).map(f=>f.y-f.d/2));
  assert.ok(front-spot.y>=80,'lamp '+(front-spot.y)+' cm from the cabinets');
  hours.dispose();
});

test('a contact shadow lies on top of the foam mats, not under them',{skip},async()=>{
  const {floorMats}=await import('./rooms_photo.js');
  const p=floorMats(T,0,0).geometry.getAttribute('position');
  for(const [x0,x1,y0,y1,top] of indoor.MATS){
    // The outer corner of the drawn mat: the same place and the same height.
    let found=false;
    for(let i=0;i<p.count;i++)found||=Math.abs(p.getX(i)-x0)<.5&&Math.abs(p.getZ(i)-y0)<.5&&Math.abs(p.getY(i)-top)<.01;
    assert.ok(found,'no mat corner at '+x0+','+y0+','+top);
    const x=(x0+x1)/2,y=(y0+y1)/2;
    assert.equal(indoor.matTop(x,y),top);
  }
  assert.equal(indoor.matTop(450,340),0);

  const canvas=new Proxy({},{get:()=>()=>{}}),old=globalThis.document;
  globalThis.document={createElement:()=>({getContext:()=>canvas})};
  try{
    const scene=new T.Scene(),renderer={shadowMap:{enabled:false,render(){}}};
    const light=indoor.createIndoorLight({T,scene,renderer,sun:new T.DirectionalLight(),hemisphere:new T.HemisphereLight(),M,cx:472,cy:341});
    const dog=new T.Group();dog.position.set(760-472,0,290-341);
    light.update({inside:true,furniture:true,day:1,items:[{id:'d',category:'dog'}],groups:new Map([['d',dog]])});
    const m=new T.Matrix4();scene.getObjectByName('Indoor foot contacts').getMatrixAt(0,m);
    assert.ok(m.elements[13]>indoor.MATS[0][4],'shadow at '+m.elements[13]);
  }finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
});
