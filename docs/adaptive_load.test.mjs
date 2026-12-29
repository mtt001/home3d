import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPacer,load} from './adaptive_load.js';
import {levelAt} from './portrait_lod.js';
import {governor} from './render_quality.js';

const target=()=>{const on={};return {addEventListener:(t,f)=>{on[t]=f},removeEventListener(){},fire:e=>on[e.type]?.(e)};};
function device(touch=true,focused=()=>true){
  let time=0;const page=target();
  const pacer=createPacer({touch,target:page,focused,clock:()=>time});
  // Run for a while at the display's own rate; count the frames that did work.
  const run=(seconds,ms=1000/60)=>{let drawn=0,last=time;for(const end=time+seconds*1000;time<end;){time+=ms;if(pacer.skip(time))continue;drawn++;pacer.sample(time-last);last=time;}return drawn/seconds;};
  return {pacer,page,run};
}

test('a finger gets every frame at once; just watching settles at a steady 30',()=>{
  const d=device();
  assert.ok(d.run(10)>58,'full rate at first');
  d.run(15);
  const idle=d.run(5);
  assert.ok(idle>28&&idle<32,`${idle} while watching`);
  d.page.fire({type:'pointerdown',pointerId:1,pointerType:'touch'});
  assert.ok(d.run(60)>58,'held finger never slows down');
  d.page.fire({type:'pointerup',pointerId:1,pointerType:'touch'});
  assert.ok(d.run(3)>58,'and stays quick just after');
});

test('a desktop runs at full rate for a minute after the last input, then at 30; a passing mouse is not a touch',()=>{
  const d=device(false);
  assert.ok(d.run(55)>58);
  d.run(10);
  const idle=d.run(5);
  assert.ok(idle>28&&idle<32,`${idle} while watching`);
  d.page.fire({type:'wheel'});
  assert.ok(d.run(3)>58,'any input brings the full rate back');
  const t=device();t.run(25);
  t.page.fire({type:'pointermove',pointerType:'mouse',buttons:0});
  assert.ok(t.run(4)<32);
});

test('a window left behind other work slows to 15 and then 10, and is quick again when he comes back (12/24)',()=>{
  let here=true;const d=device(false,()=>here);
  d.run(600);here=false;
  const glance=d.run(5);assert.ok(glance>28,`${glance}: a short look elsewhere changes nothing`);
  d.run(15);
  const away=d.run(5);assert.ok(away>13&&away<16,`${away} beside other work`);
  d.run(300);
  const forgotten=d.run(5);assert.equal(load.slow,true);assert.ok(forgotten>8&&forgotten<11,`${forgotten} when forgotten`);
  here=true;assert.ok(d.run(5)>28,'steady again as soon as he looks');assert.equal(load.slow,false);
  d.page.fire({type:'pointerdown',pointerId:1,pointerType:'mouse'});
  assert.ok(d.run(3)>58);
});

test('a device that falls behind sheds detail first, and earns it back slowly',()=>{
  const d=device();
  d.page.fire({type:'pointerdown',pointerId:1,pointerType:'touch'});
  d.run(2.6);assert.equal(load.strain,0);
  const g=governor(1,1);
  d.run(2.5,22);assert.equal(load.strain,1);
  for(let i=0;i<230;i++)g.sample(22);
  assert.equal(g.tier.name,'iPad','the picture keeps its resolution');
  assert.equal(levelAt(3.5,0),'near');assert.equal(levelAt(3.5,1),'closeRoom');
  d.run(12);assert.equal(load.strain,1,'one quick spell is not enough');
  d.run(12);assert.equal(load.strain,0);
  load.strain=0;
});

test('the TV never reads its picture back from the GPU (30-140 ms stalls, owner 12/22)',()=>{
  for(const file of ['./living_tv.js','./tv_scenery.js'])
    assert.doesNotMatch(readFileSync(new URL(file,import.meta.url),'utf8'),/\.getImageData\(/);
});

test('reload stays reachable while the stage fills the screen (owner 12/22)',()=>{
  const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
  assert.match(read('./site_reload.js'),/stageReload/);
  assert.match(read('./ui_polish.css'),/#stage:is\(:fullscreen,\.fs,\[data-headerless\]\) #stageReload \{ display:grid; \}/);
});

test('one slow shader frame must not leave an idle desktop pacing at 30 fps',()=>{
  const d=device(false);
  d.run(3);
  d.run(.16,160);
  assert.ok(d.run(5)>58,'a transient stall is not sustained pressure');
  assert.equal(load.strain,0);
  d.run(3,33);
  assert.ok(load.strain>0,'sustained slow frames still shed detail');
  load.strain=0;
});

test('portrait triangles fall at each load and distance tier', {skip:!(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE)},async()=>{
  const T=await import(process.env.THREE_MODULE||process.env.HOME3D_THREE_MODULE);
  const {decodePortrait}=await import('./owner_portrait.js');
  const {unpackLevels}=await import('./portrait_lod.js');
  const {gunzipSync}=await import('node:zlib');
  const ab=n=>Uint8Array.from(gunzipSync(readFileSync(new URL('./assets/'+n,import.meta.url)))).buffer;
  const g=decodePortrait(T,ab('owner-v7-b1.bin'),unpackLevels(ab('owner-v7-r5-levels.bin')),true);
  for(const [distance,strain,count] of [[3,0,238932],[5,0,78404],[10,0,50474],[7,1,78404],
    [8,1,34790],[21,1,34790],[4.7,2,20006],[10,2,20006],[22,2,19106]]){
    assert.equal(g.userData.levels[levelAt(distance,strain)][1]/3,count, distance+' / '+strain);
  }
});
