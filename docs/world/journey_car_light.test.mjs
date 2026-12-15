import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {DUSK,resetDusk} from './layers/dusk.js';
import {createCarLight} from './journey_car_light.js';

const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
test('lift car ceiling lamp is lit in the morning and brighter at dusk',{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},()=>{
  const root=new T.Group(),car=createCarLight(T,root,0,0);
  resetDusk();car.update([1247,-1020,342]);
  const morning=car.light.intensity;
  assert.ok(morning>0,'car is not dark in the morning');
  assert.ok(car.panel.visible,'lamp panel is shown while the party is at the car');
  car.panel.onBeforeRender();const dayGlow=car.panel.material.emissiveIntensity;
  DUSK.value=1;car.update([1247,-1020,342]);car.panel.onBeforeRender();
  assert.ok(car.light.intensity>morning);
  assert.ok(car.panel.material.emissiveIntensity>dayGlow,'panel emissive follows DUSK');
  car.update([700,0,350]);
  assert.equal(car.light.intensity,0);assert.ok(!car.panel.visible);
  resetDusk();car.dispose();
});
