import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {blockers,shafts} from '../docs/window_light.js';
import {apertures,lighting} from '../docs/solar_math.js';
import {governor,tiers,createQuality} from '../docs/render_quality.js';
const M=JSON.parse(readFileSync(new URL('../docs/model.json',import.meta.url)));
const windows=apertures(M);
const at=s=>lighting(new Date('2026-'+s+':00+08:00'),'sunny',.65,0,M.worldOrigin);

test('4C openings have outward normals including the east and west bay returns',()=>{
  assert.deepEqual(windows.map(w=>[w.nx||0,w.nz||0]),[[0,-1],[0,-1],[0,-1],[-1,0],[-1,0],[-1,0],[1,0]]);
  const shell=blockers(M,windows);
  assert.ok(shell.every(b=>b.every(Number.isFinite)&&b.slice(3).every(n=>n>0)));
  assert.equal(shell.length,M.walls.length+2*windows.length+1);
});
test('Taipei solstices, geometric sun and north-facing living room',()=>{
  const noon=at('12-21T12:00');
  assert.ok(Math.abs(noon.azimuth-182.6)<.1&&Math.abs(noon.elevation-41.44)<.02);
  assert.ok(at('06-21T08:00').vector[2]<0);
  assert.ok(at('06-21T17:30').vector[2]<0);
  assert.ok(at('12-20T08:00').vector[2]>0);
  assert.equal(at('12-20T17:30').direct,0);
  assert.equal(at('06-21T21:00').direct,0);
});
test('governor rejects pauses and bursts, steps once then requires sustained headroom',()=>{
  const g=governor(2);
  const run=(n,ms)=>{for(let i=0;i<n;i++)g.sample(ms);};
  run(120,20);run(100,900);run(15,40);run(100,20);
  assert.equal(g.tier.name,'High');
  run(65,40);assert.equal(g.tier.name,'iPad');
  run(80,40);assert.equal(g.tier.name,'iPad');
  run(300,16);assert.equal(g.tier.name,'iPad');
  // A tier it once lost needs twice the proof (owner 12/22: switching back and forth stutters).
  run(600,16);assert.equal(g.tier.name,'iPad');
  run(700,16);assert.equal(g.tier.name,'High');
  run(1600,16);assert.equal(g.tier.name,'Ultra');
  run(1200,50);assert.equal(g.tier.name,'Low');
  // Low Power Mode: 30 pictures a second at any tier. The picture is given back.
  const saver=governor(1,1);
  for(let i=0;i<2000;i++)saver.sample(33.3);
  assert.equal(saver.tier.name,'iPad');
  const fallback=governor(3,1);
  for(let i=0;i<1000;i++)fallback.sample(16);
  assert.equal(fallback.tier.name,'iPad');
});
test('WebGL1, smooth and toon/outside transitions restore shadow and resolution caps',t=>{
  for(const [name,value] of Object.entries({document:{hidden:false},location:{search:''},navigator:{maxTouchPoints:0}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name];});
  }
  let cap,disposed=0;
  const panel={enabled:false,setIndoorCap(value){cap=value;}};
  const shadow={mapSize:{x:768,set(x){this.x=x;}},map:{dispose(){disposed++;}}};
  const quality=createQuality({capabilities:{isWebGL2:false}},{shadow});
  quality.update(true,16,panel);
  assert.equal(cap,1);assert.equal(disposed,1);
  for(let i=0;i<120;i++)quality.update(true,36,panel);
  panel.enabled=true;quality.update(true,16,panel);
  assert.equal(cap,.8);
  quality.update(false,16,panel);
  assert.equal(cap,Infinity);assert.equal(shadow.mapSize.x,768);
  assert.equal(new Set(tiers.map(t=>t.shadow)).size,4);
});
test('shafts turn off under overcast darkness, low tier and toon mode',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(pathToFileURL(process.env.HOME3D_THREE_MODULE));
  const scene=new T.Scene(),sun=new T.DirectionalLight();
  const draw=shafts(T,scene,M,windows,450,340);
  sun.position.fromArray(at('06-21T17:30').vector);
  draw(true,sun);
  const group=scene.children[0];
  assert.ok(group.children[0].visible);
  sun.intensity=0;draw(true,sun);
  assert.ok(group.children.every(o=>!o.visible));
  draw(false,sun);assert.equal(group.visible,false);
});
