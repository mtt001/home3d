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
const hours='sleep sleep sleep sleep sleep read coffee coffee read read desk desk desk desk water water stretch cook cook eat tv tv sleep sleep'.split(' ');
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
  life.tick(179,true,false);assert.equal(life.active,false);
  life.tick(1,true,false);assert.ok(life.active);
  handlers.wheel({});assert.equal(life.active,false);
  life.toggle();life.tick(.7,true,false);assert.ok(life.activity);
  handlers.pointerdown({});assert.equal(life.activity,null);
  life.tick(.8,true,false);assert.equal(life.pose,null);
  life.toggle();handlers.keydown({type:'keydown',key:'w'});assert.equal(stops,3);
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
  const canvas={id:'view3d',closest:()=>null}, zoom={closest:s=>s.split(',').includes('.fpv-orbit')?{}:null}, other={closest:()=>null};
  life.toggle();
  for(const type of ['pointerdown','touchstart','wheel'])handlers[type]({type,target:canvas});
  handlers.pointerdown({type:'pointerdown',target:zoom});
  handlers.pointermove({type:'pointermove',target:other});
  assert.ok(life.active);
  handlers.pointerdown({type:'pointerdown',target:other});assert.equal(life.active,false);
  life.toggle();
  for(const e of [{key:'Meta',metaKey:true},{key:'Shift',shiftKey:true},{key:'4',metaKey:true,shiftKey:true},{key:'a',metaKey:true},{key:'Tab'},{key:'x'}])handlers.keydown({type:'keydown',target:other,...e});
  assert.ok(life.active,'a screenshot or a shortcut does not stop him');
  handlers.pointerdown({type:'pointerdown',target:{isConnected:true,closest:()=>null}});assert.ok(life.active,'nor does the page around the 3D stage');
  handlers.keydown({type:'keydown',key:'ArrowUp',target:other});assert.equal(life.active,false);
  life.tick(120,true,false);handlers.pointermove({type:'pointermove',target:other});life.tick(120,true,false);
  assert.equal(life.active,false,'hovering restarts the idle clock');
  assert.equal(looking(null),false);
  delete globalThis.window;delete globalThis.document;
});

test('opening or closing panels and the map leaves the routine running',()=>{
  const handlers={};
  globalThis.window={addEventListener:(k,f)=>handlers[k]=f};
  globalThis.document={createElement:()=>({style:{}})};
  const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){}});
  const on=part=>({closest:s=>s.split(',').includes(part)?{}:null});
  life.toggle();
  for(const part of ['.home-dock nav [data-group]','.home-dock nav [data-do=help]','.guide-sheet','.context-sheet','.fpv-mini-map .head','.restore-ui','.dock-tip']){
    handlers.pointerdown({type:'pointerdown',target:on(part)});handlers.touchstart({type:'touchstart',target:on(part)});
    assert.ok(life.active,part);
  }
  handlers.pointerdown({type:'pointerdown',target:on('.home-dock [data-do=workout]')});
  assert.equal(life.active,false,'an activity button still takes over');
  delete globalThis.window;delete globalThis.document;
});

import {storyDay} from './owner_life.js';
const sceneStations=()=>{
  let p=nav.spawn();
  // model.json's own furniture has no reachable fridge door; the site's layout does.
  return storyDay.flatMap(([,id])=>{const a=station(id,M.furniture,nav,p);if(a)p=a.end;return a?[a]:[];});
};
test('every directed shot keeps the top of his head in frame',()=>{
  const walls=[...M.walls,...M.openings.filter(o=>['pier','tvwall','window'].includes(o.type))];
  const stations=sceneStations();assert.ok(stations.length>=14,String(stations.length));
  for(const a of stations){
    if(a.id==='sleep')continue;
    const point=a.seat||a.end, v=followPose({point,yaw:a.yaw,walls,orbit:{yaw:0,pitch:0,scale:1}});
    for(const t of [6,17,27,38]){
      if(a.id==='feed'&&t===27)continue; // the overhead bowl close-up is about the dogs
      const view=direct(v,point,walls,{...a,t,weight:1});
      const pitch=Math.atan2(view.targetY-view.y,Math.hypot(view.targetX-view.dx,view.targetZ-view.dz));
      const head=Math.atan2((a.seat?146:174)-view.y,Math.hypot(view.dx,view.dz));
      assert.ok(head-pitch<34*Math.PI/180,a.id+' '+t+' '+((head-pitch)*180/Math.PI).toFixed(1));
    }
  }
});
test('launch places him at the scene at once, in full directed view',()=>{
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  const path=[{x:1,y:2},{x:3,y:4}], scene={id:'read',path,end:{x:3,y:4},yaw:1};
  const life=createLife({host:{append(){},dataset:{}},begin:()=>scene,stop(){}});
  assert.equal(life.settle(),null);
  life.toggle();
  assert.deepEqual(life.settle(),{x:3,y:4,yaw:1});
  assert.equal(path.length,0,'the shared walking route is emptied');
  life.tick(.1,true,false);
  assert.equal(life.pose.weight,1);
  assert.match(readFileSync(new URL('./fpv.js',import.meta.url),'utf8'),/openLife\(\)\{[\s\S]{0,200}life\.settle\(\)/);
  delete globalThis.window;delete globalThis.document;
});
test('the fridge is filmed from his left, away from the sliding screen on his right',()=>{
  const pose={id:'fridge',yaw:.4,weight:1}, v={dx:0,dz:100,y:150,targetY:100};
  for(const t of [6,17,27,38]){
    const view=direct(v,{x:0,y:0},[],{...pose,t});
    const off=Math.atan2(view.dx,-view.dz)-pose.yaw;
    // Level with him or a little ahead: a three-quarter view holds his face, hands and the shelves.
    assert.ok(Math.sin(off)<-.9&&Math.cos(off)<.35,t+' '+off);
  }
});

test('the milk scene shows his hands past his own back',()=>{
  const pose={id:'fridge',t:4,weight:1,yaw:0};
  const view=direct({dx:0,dz:200,y:160,targetX:0,targetY:90,targetZ:0},{x:0,y:0},[],pose,true);
  // Milk hand: 15 cm to his right, 30 cm ahead (scene x = right, -z = ahead). His torso is a 22 cm cylinder.
  const hand={x:15,z:-30}, ex=view.dx-hand.x, ez=view.dz-hand.z;
  const u=Math.max(0,Math.min(1,-(hand.x*ex+hand.z*ez)/(ex*ex+ez*ez)));
  assert.ok(Math.hypot(hand.x+u*ex,hand.z+u*ez)>22,'the sightline to the milk clears his back');
});

// His own routine without a page, every scene where he stands, ticked for `seconds`.
function stillLife(clock){
  const saved={window:globalThis.window,document:globalThis.document};
  globalThis.document={createElement:()=>({style:{},dataset:{}})};
  globalThis.window={addEventListener(){}};
  const scenes=[];
  const life=createLife({host:{dataset:{},append(){}},clock,begin:id=>(scenes.push(id),{id,path:[],end:{x:0,y:0},yaw:0}),stop(){}});
  Object.assign(globalThis,saved);
  const run=seconds=>{for(let i=0;i<seconds*30;i++)life.tick(1/30,true,false);};
  return {life,scenes,run};
}
const at=time=>()=>Date.parse('2026-12-24T'+time+':00+08:00');

test('water after the towel does not send him back to the towel',()=>{
  const {life,scenes,run}=stillLife(at('21:30'));
  life.ask('towel');run(6.8);
  life.ask('drink');run(30);
  assert.deepEqual(scenes.slice(0,2),['towel','drink']);
  assert.equal(scenes.filter(id=>id==='towel').length,1,scenes.join(' '));
});

test('a scene asked by name takes the row of the minute, and dawn lamps only before six',()=>{
  const lamps=(time,id)=>{const {life,run}=stillLife(at(time));life.ask(id);run(2);return !!life.activity.dawn;};
  assert.equal(lamps('05:45','coffee'),true);
  assert.equal(lamps('06:45','coffee'),false);
  assert.equal(lamps('10:00','brush'),false);
  assert.equal(lamps('21:50','brush'),false);
});

// A life on a clock of its own, where every station is at hand.
const table=time=>{
  globalThis.window={addEventListener(){}};
  globalThis.document={createElement:()=>({style:{}})};
  let ms=Date.parse('2026-12-24T'+time+(time.length<6?':00':'')+'+08:00');
  const life=createLife({host:{append(){},dataset:{}},begin:id=>({id}),stop(){},clock:()=>ms});
  const seen=[];
  const run=seconds=>{for(let i=0;i<seconds*2;i++){ms+=500;life.tick(.5,true,false);if(seen.at(-1)!==life.scene)seen.push(life.scene);}};
  const until=(id,limit=300)=>{for(let i=0;i<limit&&life.scene!==id;i++)run(1);assert.equal(life.scene,id);};
  return {life,run,until,seen};
};
const tidyUp=()=>{delete globalThis.window;delete globalThis.document;};

test('a dish after dinner does not make the day forget the dinner',()=>{
  const h=table('19:00');
  h.life.toggle();h.until('eat');h.until('wash');assert.ok(h.life.ate);
  h.run(30);h.life.ask('fruit');h.until('eat');h.until('wash');
  assert.ok(h.life.ate);tidyUp();
});

test('setting out for a dish says the dish, not 晚餐',()=>{
  const h=table('19:00');
  h.life.ask('fruit');assert.equal(h.life.heading,'主人吃水果');tidyUp();
});

test('coffee follows toast by day, not in the evening',()=>{
  for(const [time,coffee] of [['07:05',true],['18:30',false],['22:30',false]]){
    const h=table(time);
    h.life.ask('breakfast');h.until('wash');h.run(300);
    assert.equal(h.seen.includes('coffee'),coffee,time);tidyUp();
  }
});

test('a dinner under way at 19:30 is finished before the washing-up',()=>{
  const h=table('19:29:40');
  h.life.toggle();h.run(10);assert.equal(h.life.scene,'eat');
  h.run(20);assert.equal(h.life.scene,'eat','past 19:30, still at table');
  h.until('wash');assert.ok(h.life.ate);tidyUp();
});

test('the computer at night is not 晨間閱讀',()=>{
  let h=table('22:00');h.life.ask('desk');assert.match(h.life.heading,/用電腦/);tidyUp();
  h=table('05:55');h.life.ask('desk');assert.match(h.life.heading,/晨間閱讀/);tidyUp();
});
