import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const modulePath = process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE;
const skip = !modulePath && 'Set HOME3D_THREE_MODULE to a Three.js module path';

let rig = null;
async function load() {
  if (rig) return rig;
  const base = pathToFileURL(modulePath.replace(/build\/three\.module\.js$/, '')).href;
  // createAvatar loads the GLB with GLTFLoader through the page's import map; map the same names to the local three.
  const hooks = `export async function resolve(s,c,n){if(s==='three')return{url:${JSON.stringify(base + 'build/three.module.js')},shortCircuit:true};` +
    `if(s.startsWith('three/addons/'))return{url:${JSON.stringify(base + 'examples/jsm/')}+s.slice(13),shortCircuit:true};return n(s,c);}`;
  register('data:text/javascript,' + encodeURIComponent(hooks));
  globalThis.ProgressEvent ??= class ProgressEvent extends Event { constructor(type, init) { super(type); Object.assign(this, init); } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (request, ...rest) => {
    const url = typeof request === 'string' ? request : request.url;
    return url.startsWith('file:') ? new Response(readFileSync(fileURLToPath(url)), { status: 200 }) : realFetch(request, ...rest);
  };
  const THREE = await import('three');
  const { createAvatar } = await import('./avatar_rig.js');
  const scene = new THREE.Scene();
  const avatar = createAvatar({ THREE, scene, onError: (e) => { throw e; } });
  await avatar.load();
  const bone = (name) => { let found; avatar.root.traverse((n) => { if (n.isBone && n.name.toLowerCase() === name) found = n; }); return found; };
  rig = { THREE, avatar, feet: [bone('footl'), bone('footr')], bone };
  return rig;
}

import {day,scheduled,station,createLife,looking,opensInLife} from './owner_life.js';
import {createNav} from './fpv_nav.js';
const M=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const nav=createNav(M,()=>M.furniture);
const hours='sleep sleep sleep sleep sleep sleep coffee coffee read read desk desk desk desk water water stretch cook cook eat tv tv tv sleep'.split(' ');
test('Taipei day including UTC rollover',()=>{
  hours.forEach((id,h)=>assert.equal(scheduled(Date.UTC(2026,11,20,h-8,59))[1],id));
});
test('entire day on the scan, no blocked samples or forced arrival',()=>{
  let p=nav.spawn();
  for(const [,id] of day){
    const a=station(id,M.furniture,nav,p);
    assert.ok(a,id);
    for(const q of a.path){
      assert.ok(nav.free(q.x,q.y));assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<4.01);p=q;
    }
    assert.equal(station(id,[],nav,p),null);
    assert.equal(station(id,M.furniture,{free:()=>false},p),null);
  }
});
test('idle activation and interruption during walking and seated activity',()=>{
  const handlers={};
  globalThis.window={addEventListener:(k,f)=>handlers[k]=f};
  globalThis.document={createElement:()=>({style:{}})};
  let stops=0;
  const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop:()=>stops++});
  life.tick(59,true,false);assert.equal(life.active,false);
  life.tick(1,true,false);assert.ok(life.active);
  handlers.wheel({});assert.equal(life.active,false);
  life.toggle();life.tick(.7,true,false);assert.ok(life.activity);
  handlers.pointerdown({});assert.equal(life.activity,null);
  life.tick(.8,true,false);assert.equal(life.pose,null);
  life.toggle();handlers.keydown({});assert.equal(stops,3);
  delete globalThis.window;delete globalThis.document;
});
test('GLB palm sockets and ankle clearance over all loops',{skip},async()=>{
  const {avatar,feet,bone,THREE}=await load();
  const v=new THREE.Vector3(),w=v.clone();
  let p=nav.spawn(),low=Infinity,max=0;
  for(const [,id] of day){
    const a=station(id,M.furniture,nav,p);p=a.end;
    for(let i=0;i<140;i++){
      avatar.update({x:0,z:0,yaw:a.yaw,visible:true,dt:1/24,seated:!!a.seat,seatOffset:a.seat?.seatOffset||0,life:{...a,t:i/24,weight:1}});
      for(const foot of feet)low=Math.min(low,foot.getWorldPosition(v).y);
      for(const side of ['L','R']){
        const prop=avatar.root.children.find(c=>c.visible&&c.getObjectByName('life-'+side));
        const anchor=prop.getObjectByName('life-'+side);
        max=Math.max(max,anchor.getWorldPosition(v).distanceTo(bone('palm'+side.toLowerCase()).getWorldPosition(w)));
      }
    }
  }
  console.log({low,max});assert.ok(low>=4.71);assert.ok(max<3);
});
import {direct} from './owner_life.js';
import {followPose} from './fpv_orbit.js';
test('camera clearance across cuts, dolly and blends',()=>{
  const walls=[...M.walls,...M.openings.filter(o=>['pier','tvwall','window'].includes(o.type))];
  let p=nav.spawn(),min=Infinity;
  for(const [,id] of day){
    const a=station(id,M.furniture,nav,p);p=a.end;
    const point=a.seat||p;
    const v=followPose({point,yaw:a.yaw,walls,orbit:{yaw:0,pitch:0,scale:1}});
    for(let i=0;i<=900;i++){
      const view=direct(v,point,walls,{...a,t:i/20,weight:Math.min(1,i/14,(900-i)/14)});
      for(const w of walls){
        const x=point.x+view.dx-w.x0,y=point.y+view.dz-w.y0,dx=w.x1-w.x0,dy=w.y1-w.y0;
        const k=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1)));
        const gap=Math.hypot(x-k*dx,y-k*dy)-(w.t||12)/2;
        assert.ok(gap>=2,id+' '+gap);min=Math.min(min,gap);
      }
    }
  }
  console.log({min});
});
test('launch and reload open in life mode unless the link asks for another view',()=>{
  assert.ok(opensInLife('',''));
  assert.ok(opensInLife('?v=5470b42&device=ipad13','#area'));
  for(const q of ['?start=overview','?view=living','?camera=1','?fpv=1','?tower=1','?street=1','?journey=1','?worldReturn=1'])
    assert.equal(opensInLife(q,''),false,q);
  assert.equal(opensInLife('','#layout=abc'),false);
});
test('looking around keeps the routine running, a button or key still stops it',()=>{
  const handlers={};
  globalThis.window={addEventListener:(k,f)=>handlers[k]=f};
  globalThis.document={createElement:()=>({style:{}})};
  const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){}});
  const canvas={id:'view3d',closest:()=>null}, zoom={closest:s=>s==='.fpv-orbit'?{}:null}, other={closest:()=>null};
  life.toggle();
  for(const type of ['pointerdown','touchstart','wheel'])handlers[type]({type,target:canvas});
  handlers.pointerdown({type:'pointerdown',target:zoom});
  handlers.pointermove({type:'pointermove',target:other});
  assert.ok(life.active);
  handlers.pointerdown({type:'pointerdown',target:other});assert.equal(life.active,false);
  life.toggle();handlers.keydown({type:'keydown',target:other});assert.equal(life.active,false);
  life.tick(40,true,false);handlers.pointermove({type:'pointermove',target:other});life.tick(40,true,false);
  assert.equal(life.active,false,'hovering restarts the idle clock');
  assert.equal(looking(null),false);
  delete globalThis.window;delete globalThis.document;
});
