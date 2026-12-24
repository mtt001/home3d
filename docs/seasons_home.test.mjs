import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plan,festivalOf,decorOf,place,SPOTS,taipeiDay,installSeasons,stillBlades,KEY} from './seasons_home.js';
import {bloomShrubs} from './season_bloom.js';
import {createWeather} from './weather.js';
import {windowFan} from './living_finish.js';
import {sofaSeats} from './dog_sofa.js';
import {PREF_KEYS} from './menu_prefs.js';

const model=JSON.parse(readFileSync(new URL('./model.json',import.meta.url)));
const items=[...model.furniture,windowFan].map(f=>({...f}));
const at=s=>new Date(s+'T12:00:00+08:00');
const skip=process.env.HOME3D_THREE_MODULE?false:'needs HOME3D_THREE_MODULE';

test('the season and festivals follow the Taipei date',()=>{
  assert.equal(taipeiDay(new Date('2026-11-30T16:30:00Z')),'2026-12-01');
  assert.deepEqual(plan('auto',at('2026-12-24')),{season:'winter',festival:'christmas'});
  assert.deepEqual(plan('auto',at('2027-01-25')),{season:'winter',festival:'newyear'});
  assert.deepEqual(plan('auto',at('2027-04-01')),{season:'spring',festival:null});
  assert.deepEqual(plan('auto',at('2027-07-01')),{season:'summer',festival:null});
  assert.equal(festivalOf('2026-12-01'),'christmas');assert.equal(festivalOf('2026-12-31'),'christmas');
  assert.equal(festivalOf('2027-01-01'),null);
  assert.equal(festivalOf('2027-02-16'),'newyear');assert.equal(festivalOf('2027-02-17'),null);
  assert.deepEqual(plan('summer',at('2026-12-24')),{season:'summer',festival:null});
  assert.deepEqual(plan('original',at('2026-12-24')),{season:'original',festival:null});
  assert.deepEqual(decorOf('winter','christmas'),['blanket','christmas']);
  assert.deepEqual(decorOf('spring',null),[]);
});

test('everything has a free place; a thing moved there hides the decoration',()=>{
  for(const name of Object.keys(SPOTS))assert.ok(place(name,items),name);
  assert.equal(place('christmas',[...items,{id:'x',x:846,y:562,w:30,d:30,h:20,elev:105}]),null);
  assert.equal(place('christmas',items.filter(f=>f.id!=='玄關-4')),null);
  // On top of furniture, so no walking floor is taken; and clear of where a dog sits on the sofa bed.
  const bed=items.find(f=>f.id==='客廳-2'),rug=place('blanket',items);
  for(const seat of sofaSeats(bed,'v13'))assert.ok(Math.hypot(seat.seat.x-rug.x,seat.seat.y-rug.y)>35);
  assert.ok(PREF_KEYS.includes(KEY));
});

test('spring makes one shrub in four pink and the other seasons put it back',{skip},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),8);
  for(let i=0;i<8;i++)mesh.setColorAt(i,new T.Color(1,1,1));
  const weather=createWeather(T,{}),stop=bloomShrubs(T,mesh),a=()=>[...mesh.instanceColor.array];
  weather.setSeason('spring');
  assert.equal(a().filter((v,i)=>i%3===0&&v>2).length,2);
  weather.setSeason('winter');assert.ok(a().every(v=>v===1));
  stop();weather.setSeason('original');
});

test('nothing seasonal means nothing drawn; at most two added meshes; the choice is kept',{skip},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const scene=new T.Scene(),weather=createWeather(T,{});
  const fan=new T.Group(),blade=new T.BufferGeometry(),c=new T.Color(0xc1bdb4);
  blade.setAttribute('position',new T.Float32BufferAttribute([9,70,4],3));
  blade.setAttribute('color',new T.Float32BufferAttribute([c.r,c.g,c.b],3));
  fan.add(new T.Mesh(blade));
  const groups=new Map(items.map(f=>[f.id,f.id==='客廳-7'?fan:new T.Group()]));
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const select={value:'original',dispatchEvent(){weather.setSeason(this.value);}};
  const s=installSeasons({T,scene,groups,getItems:()=>items,cx:0,cy:0,storage,select,now:()=>at('2026-12-24')});
  const drawn=()=>s.root.children.filter(o=>o.visible).map(o=>o.name.slice(7)).sort();
  assert.deepEqual(drawn(),['blanket','christmas']);assert.equal(select.value,'winter');
  s.set('summer');assert.deepEqual(drawn(),['fan']);
  assert.equal(blade.attributes.position.array[0],0,'the still blades are folded away');
  const turn=s.root.getObjectByName('season-fan').rotation.z;s.tick(.1);
  assert.ok(s.root.getObjectByName('season-fan').rotation.z>turn);
  s.set('autumn');assert.deepEqual(drawn(),[]);assert.equal(blade.attributes.position.array[0],9);
  s.set('newyear');assert.deepEqual(drawn(),['blanket','newyear']);assert.equal(data.get(KEY),'newyear');
  weather.setSeason('summer');assert.deepEqual(drawn(),['fan'],'the 季節 list drives the indoor things too');
  s.set('original');assert.deepEqual(drawn(),[]);
  s.set('auto');assert.equal(data.has(KEY),false);
  s.dispose();weather.setSeason('original');
});
