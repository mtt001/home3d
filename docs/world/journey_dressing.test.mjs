import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planDressing,createJourneyDressing,CAPACITY,CLEAR,LAMP_OFFSET,POST_CLEAR,RADIUS,FADE,DOOR_SPACING,doorLight} from './journey_dressing.js';
import {lampRegistry,DUSK} from './layers/dusk.js';
import {groundCover} from './layers/vegetation.js';

const run=options=>{const g=planDressing(options);let r;while(!(r=g.next()).done);return r.value;};
const trail={path:[[0,0],[200,0]],source:{roads:[{p:[[0,0],[200,0]],w:2,k:'footway'}],buildings:[{p:[[40,1],[50,1],[50,9],[40,9]]}],water:[]}};
const street={path:[[0,4.5],[200,4.5]],source:{roads:[{p:[[0,0],[200,0]],w:8,k:'residential'}],sidewalks:[{p:[[0,4.5],[200,4.5]],w:2}],buildings:[],water:[]}};

test('an unlit trail gets low lamps beside it, never on it or in a house',()=>{
  const plan=run(trail);
  assert.ok(plan.lamps.length>=12,'about one every 11 m, found '+plan.lamps.length);
  for(const l of plan.lamps){
    assert.ok(Math.abs(Math.abs(l.z)-LAMP_OFFSET)<1e-6);
    assert.ok(!(l.x>39.7&&l.x<50.3&&l.z>.65),'lamp in the house');
  }
  assert.ok(plan.lamps.every((l,i)=>!i||Math.hypot(l.x-plan.lamps[i-1].x,l.z-plan.lamps[i-1].z)>=9.5));
  assert.equal(plan.covers.length,0,'no manholes on a dirt trail');
  assert.deepEqual(run(trail),plan,'deterministic');
});
test('verge planting and benches stay clear of the path',()=>{
  const plan=run(trail);
  assert.ok(plan.tufts.length>500&&plan.flowers.length>10&&plan.litter.length>100&&plan.benches.length>=2);
  for(const q of [...plan.tufts,...plan.flowers])assert.ok(Math.abs(q.z)>=CLEAR,'on the path: '+q.z);
  for(const b of plan.benches)assert.ok(Math.abs(b.z)>2);
});
test('a street walk gets covers and drain grates, lane lamps at the edge, nothing growing on the paving',()=>{
  const plan=run(street);
  assert.ok(plan.lamps.length>=8&&plan.lamps.every(l=>l.lane&&Math.abs(l.z-4.5)>=POST_CLEAR&&Math.abs(l.z)>=3.6));
  assert.equal(plan.benches.length,0);
  assert.ok(plan.covers.some(c=>c.seed===0)&&plan.covers.some(c=>c.seed===1));
  for(const q of plan.tufts)assert.ok(Math.abs(q.z)>4.2&&Math.abs(q.z-4.5)>1.2);
});
test('an existing street lamp is not doubled',()=>{
  const all=run(trail),first=all.lamps[0];
  const plan=run({...trail,lamps:[[first.x,first.z]]});
  assert.ok(plan.lamps.every(l=>Math.hypot(l.x-first.x,l.z-first.z)>=9));
});
test('lit lanes keep their own lamps, which get a draped pool; doors spill light on to the pavement',()=>{
  const lamps=Array.from({length:14},(_,i)=>[i*15,6.4]);
  const source={...street.source,buildings:[{p:[[0,9],[200,9],[200,14],[0,14]]}]};
  const plan=run({...street,source,lamps});
  assert.equal(plan.lamps.length,0,'no second lamp beside an existing one');
  assert.equal(plan.glows.length,14);
  assert.ok(plan.spills.length>6&&plan.spills.every(q=>q.z<9&&q.z>7));
});
test('a street gets a place to light every 16 to 22 metres, looking sideways from the walk',()=>{
  const {doors}=run(street);
  assert.ok(doors.length>=8&&doors.length<=13,'found '+doors.length);
  for(const [i,d] of doors.entries()){
    assert.ok(Math.abs(d.z-4.5)<1e-6&&Math.abs(Math.abs(d.dz)-1)<1e-9);
    if(i){assert.equal(d.dz,-doors[i-1].dz,'the sides take turns');assert.ok(d.x-doors[i-1].x>=DOOR_SPACING-1e-9&&d.x-doors[i-1].x<=22);}
  }
  assert.equal(run(trail).doors.length,0,'no doors on a trail');
});
test('a low garden wall takes a low panel; nothing hangs above it',()=>{
  const at={wx:10,wz:8,nx:0,nz:-1},[pane,wash,ground]=doorLight({...at,tall:false},.7),[high]=doorLight({...at,tall:true},.7);
  assert.ok(pane.high<=1&&wash.high<=1.25&&high.high>2);
  assert.ok(pane.z<8&&pane.z>7.9,'just proud of the wall');assert.ok(ground.z<7,'light on the ground before it');
});
test('after dark the entrance is put on the wall that is drawn, not the mapped house behind it',{skip:!process.env.HOME3D_THREE_MODULE},async()=>{
  const T=await import(process.env.HOME3D_THREE_MODULE);
  const context={ground:()=>0,transform:{anchor:[0,0],worldToScene:(x,y,z)=>[x*100,y*100,z*100]}};
  const scene=new T.Scene(),queue=[];
  const d=createJourneyDressing({THREE:T,scene,context,source:street.source,cx:0,cy:0,path:street.path,idle:f=>queue.push(f)});
  for(const z of [700,200]){
    const wall=new T.Mesh(new T.BoxGeometry(30000,400,10),new T.MeshBasicMaterial());wall.position.set(0,200,z);wall.updateMatrixWorld();scene.add(wall);
  }
  d.update(20,4.5,1);while(queue.length)queue.shift()();
  const was=DUSK.value;DUSK.value=1;
  for(let i=0;i<30;i++)d.update(20,4.5,1);
  const found=d.plan.doors.filter(q=>q.at);
  assert.ok(found.length>=2);
  for(const {at} of found)assert.ok((Math.abs(at.wz-6.95)<.01&&at.nz<0||Math.abs(at.wz-2.05)<.01&&at.nz>0)&&at.tall,JSON.stringify(at));
  DUSK.value=was;d.dispose();
});
test('posts stand clear of the whole walk, further than the dogs go',()=>{
  const bend={path:[[0,0],[60,0],[60,40],[0,40],[0,3]],source:{roads:[],buildings:[],water:[]}};
  for(const l of run(bend).lamps)for(let i=1;i<bend.path.length;i++){
    const a=bend.path[i-1],b=bend.path[i],dx=b[0]-a[0],dz=b[1]-a[1];
    const t=Math.max(0,Math.min(1,((l.x-a[0])*dx+(l.z-a[1])*dz)/(dx*dx+dz*dz)));
    assert.ok(Math.hypot(l.x-a[0]-t*dx,l.z-a[1]-t*dz)>=POST_CLEAR-1e-9);
  }
});
test('planting finishes growing in well inside the window it is gathered in',()=>{
  // The window is refilled every 4 m of travel, so anything nearer than RADIUS - 4 m is always present.
  for(const kind of Object.keys(FADE))assert.ok(FADE[kind][1]<=RADIUS[kind]-4,kind);
});
test('the home lane keeps the shrub out of the drawn carriageway',()=>{
  const data=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
  assert.ok(!groundCover(data).some(({p})=>Math.hypot(p[0]+5.17,p[1]+22.09)<1));
});

const module_=process.env.HOME3D_THREE_MODULE;
test('nothing is built indoors; outdoors eight draws at most and lamps join the shared glow',{skip:!module_},async()=>{
  const T=await import(module_);
  const context={ground:()=>0,transform:{anchor:[0,0],worldToScene:(x,y,z)=>[x*100,y*100,z*100]}};
  const scene=new T.Scene(),queue=[];
  const d=createJourneyDressing({THREE:T,scene,context,source:trail.source,cx:0,cy:0,path:trail.path,idle:f=>queue.push(f)});
  d.update(20,0,0);
  assert.equal(scene.children.length,0);assert.equal(queue.length,0);assert.equal(d.plan,null);
  d.update(20,0,1);
  while(queue.length)queue.shift()();
  assert.ok(d.plan.lamps.length);
  d.update(20,0,1);d.update(20,0,1);
  const group=scene.getObjectByName('Walk dressing');
  assert.ok(group.children.length<=8);
  let triangles=0;
  for(const m of group.children){
    const g=m.geometry,count=g.index?Math.min(g.drawRange.count,g.index.count):g.attributes.position.count;
    if(m.isInstancedMesh){assert.ok(m.count<=m.instanceMatrix.count);triangles+=count/3*m.count;}else triangles+=count/3;
  }
  assert.ok(triangles<13000,'triangles near the party: '+triangles);
  assert.ok(d.heads.length>0&&d.heads.length<=CAPACITY.lamps);
  assert.equal([...lampRegistry(context).sources.values()][0].length,d.plan.lamps.length);
  // Day, then night, with no reload: the pools come on. Nothing may latch their material off by day.
  const pools=group.getObjectByName('lamp pools');
  assert.equal(pools.visible,false,'no pools by day');assert.equal(pools.material.visible,true);
  const was=DUSK.value;DUSK.value=1;d.update(100,0,1);
  assert.deepEqual([pools.visible,pools.material.visible,pools.geometry.drawRange.count>0],[true,true,true],'pools at night');
  DUSK.value=was;
  d.update(20,0,0);assert.equal(group.visible,false);assert.equal(d.heads.length,0);
  d.dispose();
  assert.equal(scene.children.length,0);assert.equal(lampRegistry(context).sources.size,0);
});

test('on the concrete apron grass stands only in the joint and at the foot of the wall',()=>{
  const at=id=>({path:[[-90,-2],[-220,-2]],source:{roads:[{id,p:[[-80,0],[-230,0]],w:6,k:'residential'}],buildings:[],water:[]}});
  const bare=p=>p.tufts.filter(q=>q.x<-96&&q.x>-215&&((-q.z>3.01&&-q.z<3.09)||(-q.z>3.29&&-q.z<4.65))).length;
  assert.ok(bare(run(at('road:other')))>20,'the case is exercised');
  assert.equal(bare(run(at('road:439390361'))),0);
});
