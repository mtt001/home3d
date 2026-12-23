import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {dayTime} from './cinema.js';
import {portrait,tour} from './cinema_camera.js';
import {archive,recorder} from './cinema_media.js';
import {day,createLife} from './owner_life.js';
const three=process.env.HOME3D_THREE_MODULE||process.env.THREE_MODULE;
test('120x Taipei day drives all LIFE stations once and restores live clock',()=>{
  const original=[globalThis.window,globalThis.document];
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  try{
    const seen=[],life=createLife({host:{append(){},dataset:{}},begin(id){seen.push(id);return {id};},stop(){},clock:()=>0});
    for(let i=0;i<1440;i++){
      const minute=dayTime(i/2);
      assert.equal(minute,(360+i)%1440);
      life.replay((minute-480)*60000);life.tick(.5,true,false);
    }
    // The film starts at 06:00, so the 05:30 reading is its last station.
    const from6=[...day.filter(d=>d[0]>=6),...day.filter(d=>d[0]<6)];
    assert.deepEqual(seen,from6.map(d=>d[1]));
    life.replay(null);assert.equal(life.active,false);
    life.toggle();assert.equal(seen.at(-1),'read');
  }finally{[globalThis.window,globalThis.document]=original;}
});
test('local ZIP preserves frame order and CRC32',async()=>{
  const b=await archive([new Blob(['123456789']),new Blob(['abc'])]);
  const v=new DataView(await b.arrayBuffer());
  assert.equal(v.getUint32(14,true),0xcbf43926);
  assert.equal(v.getUint16(b.size-12,true),2);
  assert.equal(v.getUint32(v.getUint32(b.size-6,true),true),0x02014b50);
  const fallback=recorder({toBlob:cb=>cb(new Blob(['png']))},45,assert.fail);
  fallback.tick(0);assert.equal((await fallback.stop()).type,'application/zip');
});
test('portrait safe margins across all formats',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three));
  for(const ratio of [4/3,16/9,1,9/16]){
    const c=new T.PerspectiveCamera(45,ratio,10,30000);
    const points=[[675,175,399],[675,0,399],[770,32,255],[835,32,300]].map(p=>new T.Vector3(...p));
    const {eye,aim}=portrait(T,c,points);
    c.position.copy(eye);c.lookAt(aim);c.updateMatrixWorld();
    for(const p of points){p.project(c);assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.86);}
  }
});
test('45 s spline clears walls, with continuous gaze and bilingual titles',{skip:!three},async()=>{
  const T=await import(pathToFileURL(three)),path=tour(T,0,0);
  const walls=JSON.parse(readFileSync(new URL('model.json',import.meta.url))).walls.map(w=>
    new T.Line3(new T.Vector3(w.x0,0,w.y0),new T.Vector3(w.x1,0,w.y1)));
  let prev,max=0;
  const captions=new Set();
  for(let i=0;i<=2700;i++){
    const {eye,aim,title}=path(i/60),view=aim.sub(eye).normalize();
    captions.add(title);assert.match(title,/\p{Script=Han}.*[a-z]/u);
    if(prev)max=Math.max(max,prev.angleTo(view));
    prev=view;eye.y=0;
    for(const wall of walls)assert.ok(wall.closestPointToPoint(eye,true,new T.Vector3()).distanceTo(eye)>15);
  }
  assert.equal(captions.size,6);assert.ok(max<.035,String(max));
});
