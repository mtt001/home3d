import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {createCarLight} from '../docs/world/journey_car_light.js';
import {buildStorefronts} from '../docs/storefronts.js';
import {gateLayer} from '../docs/world/layers/gate.js';
import {DUSK,lampRegistry} from '../docs/world/layers/dusk.js';
import {setWalkPeriod} from '../docs/world/layers/night_clock.js';
import {createTransform,homeFootprint} from '../docs/world/world.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const check=(label,fn)=>test(label,{skip:!T&&'Set HOME3D_THREE_MODULE'},fn);

check('cab lamp follows scene coordinates, including a nonzero 4F plan origin',()=>{
  const car=createCarLight(T,new T.Group(),470,340);
  car.update([777,-330,2]);
  assert.equal(car.panel.visible,true);
  assert.deepEqual(car.light.position.toArray(),[777,-125,2]);
  car.update([1247,-330,342]);
  assert.equal(car.light.intensity,0);
  car.dispose();
});

check('fascias and shop interiors brighten at night and return to daytime',t=>{
  t.after(()=>{DUSK.value=0;setWalkPeriod(null);});
  const shops=buildStorefronts(T,new T.Group(),0,0);
  function sample(period){
    setWalkPeriod(period);
    DUSK.value=period==='morning'?0:1;
    return shops.children.map(m=>{m.onBeforeRender();return m.material.emissiveIntensity;});
  }
  const day=sample('morning'),night=sample('night');
  assert.ok(night.filter((n,i)=>n>day[i]).length>=7);
  assert.deepEqual(sample('morning'),day);
});

check('two local street lights share the lamp registry and track sloping ground',()=>{
  const data=JSON.parse(readFileSync(new URL('../docs/walk3d/stream250/base.json',import.meta.url)));
  const transform=createTransform(homeFootprint(data),data.grid,0);
  const ctx={THREE:T,data,transform,ground:(x,z)=>transform.altitude+z*.02};
  const gate=gateLayer(),group=gate.build(ctx);
  const lamps=group.userData.lamps.filter(l=>l.frontage);
  assert.equal(lamps.length,2);
  for(const {head,ground} of lamps){
    assert.ok(Math.abs(ground[1]-ctx.ground(ground[0],ground[2]))<1e-5);
    assert.ok(Math.abs(head[1]-ground[1]-6.395)<1e-5);
  }
  gate.dispose(group);
  assert.equal(lampRegistry(ctx).sources.size,0);
});
