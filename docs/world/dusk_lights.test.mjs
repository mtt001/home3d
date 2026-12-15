import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {DUSK,resetDusk,lampRegistry,duskDrive,duskEmissive,planLamp,createVehicleLights} from './layers/dusk.js';
import {lobbyLayer} from './layers/lobby.js';
import {courtyardLayer} from './layers/courtyard.js';
import {gateLayer} from './layers/gate.js';
import {buildFacade} from './layers/home_facade.js';
import {LIGHT_SPEC} from './layers/traffic.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

test('duskEmissive is at the morning value at DUSK 0 and the dusk value at DUSK 1',()=>{
  const mesh={},material={emissiveIntensity:1.2};
  resetDusk();duskEmissive(mesh,material,1.2,3.4);
  mesh.onBeforeRender();assert.equal(material.emissiveIntensity,1.2);
  DUSK.value=1;mesh.onBeforeRender();assert.equal(material.emissiveIntensity,3.4);
  DUSK.value=.5;mesh.onBeforeRender();assert.ok(material.emissiveIntensity>1.2&&material.emissiveIntensity<3.4);
  resetDusk();mesh.onBeforeRender();assert.equal(material.emissiveIntensity,1.2);
});

test('duskDrive keeps an existing onBeforeRender and starts lit when built in the evening',()=>{
  let calls=0,seen=-1;const mesh={onBeforeRender(){calls++;}};
  DUSK.value=1;duskDrive(mesh,e=>{seen=e;});assert.equal(seen,1);
  mesh.onBeforeRender();assert.equal(calls,1);resetDusk();
});

test('planLamp maps plan centimetres to world metres',()=>{
  const t={altitude:10,gradeCm:-1020,planToWorld:(x,z)=>[x/100,z/100]};
  const l=planLamp(t,200,-600,300,-1019,2);
  assert.deepEqual(l.head.map(v=>+v.toFixed(3)),[2,10+10.2-6,3]);
  assert.ok(l.ground[1]<l.head[1]);
});

test('vehicle light specs cover every vehicle kind',()=>{
  for(const k of ['bus','scooter','blue','sand'])assert.ok(LIGHT_SPEC[k].front>0&&LIGHT_SPEC[k].reach>0);
});

t3('vehicle lights are 2 draw calls, visible only at dusk',()=>{
  resetDusk();
  const v=createVehicleLights(T,12);
  assert.equal(v.update(),false);assert.equal(v.group.visible,false);
  DUSK.value=1;assert.equal(v.update(),true);
  v.place(0,{x:0,y:0,z:0,yaw:0,front:2,back:2,half:.5,reach:7,wid:1.6});
  v.commit();
  const p=v.points.geometry.attributes.position.array;
  assert.ok(p[2]>0&&p[8]<0,'head lights ahead, tail lights behind');
  let draws=0;v.group.traverse(o=>{if(o.isMesh||o.isPoints)draws++;});
  assert.equal(draws,2);resetDusk();v.dispose();
});

t3('lobby, courtyard and gate register lamps and ramp emissive with no extra meshes',()=>{
  const transform={altitude:0,gradeCm:0,planToWorld:(x,z)=>[x/100,z/100],anchor:[0,0]};
  const ctx={THREE:T,transform};
  for(const [name,layer] of [['lobby',lobbyLayer({})],['courtyard',courtyardLayer()],['gate',gateLayer()]]){
    resetDusk();
    const g=layer.build(ctx);
    assert.ok(g.userData.lamps.length>0,name);
    assert.ok(lampRegistry(ctx).sources.size>0);
    const lit=[];g.traverse(o=>{if(o.isInstancedMesh&&o.onBeforeRender!==T.Object3D.prototype.onBeforeRender)lit.push(o);});
    assert.ok(lit.length>0,name);
    const mesh=lit[0],m=mesh.material;
    mesh.onBeforeRender();const morning=m.emissiveIntensity;
    DUSK.value=1;mesh.onBeforeRender();assert.ok(m.emissiveIntensity>morning,name+' brighter at dusk');
    resetDusk();mesh.onBeforeRender();assert.equal(m.emissiveIntensity,morning);
    layer.dispose(g,ctx);
    assert.equal(lampRegistry(ctx).sources.size,0,name+' unregisters');
  }
});

t3('home glazing glows warm only at dusk (material only)',()=>{
  resetDusk();
  const f=buildFacade(T,JSON.parse(readFileSync(new URL('../model.json',import.meta.url),'utf8')));
  const glass=[];f.traverse(o=>{if(o.isInstancedMesh&&o.material.transparent&&o.onBeforeRender!==T.Object3D.prototype.onBeforeRender)glass.push(o);});
  assert.ok(glass.length>0);
  const m=glass[0].material;
  glass[0].onBeforeRender();assert.equal(m.emissiveIntensity,0);assert.equal(m.opacity,.32);
  DUSK.value=1;glass[0].onBeforeRender();assert.ok(m.emissiveIntensity>1&&m.opacity>.32);
  resetDusk();
});

t3('管理室 glass warms at dusk but stays clear enough to read the interior',()=>{
  resetDusk();
  const g=lobbyLayer({}).build({THREE:T,transform:{altitude:0,gradeCm:0,planToWorld:(x,z)=>[x/100,z/100],anchor:[0,0]}});
  const glass=[];g.traverse(o=>{if(o.isInstancedMesh&&o.material.transparent)glass.push(o);});
  const m=glass[0].material;
  glass[0].onBeforeRender();assert.equal(m.emissiveIntensity,0);assert.equal(m.opacity,.22);
  DUSK.value=1;glass[0].onBeforeRender();
  assert.ok(m.emissiveIntensity>0&&m.emissiveIntensity<=.5,'warm but low emissive');
  assert.ok(m.opacity>.22&&m.opacity<=.32,'slightly denser, still see-through');
  resetDusk();glass[0].onBeforeRender();assert.equal(m.emissiveIntensity,0);assert.equal(m.opacity,.22);
});
