import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as dusk from './layers/dusk.js';

test('WET is a shared uniform-compatible object, default dry', () => {
  assert.equal(dusk.WET.value, 0);
});

test('duskMaterialEmissive injects a DUSK-driven emissive without onBeforeRender', () => {
  const m = {onBeforeCompile: null};
  dusk.duskMaterialEmissive(m, 1, 9);
  const shader = {uniforms: {}, fragmentShader: 'void main(){\n vec3 totalEmissiveRadiance = emissive;\n}'};
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uDuskE, dusk.DUSK);
  assert.equal(shader.uniforms.uEmTo.value, 9);
  assert.match(shader.fragmentShader, /emissive\*mix\(uEmFrom,uEmTo/);
  assert.equal(m.needsUpdate, true);
  assert.equal(m.customProgramCacheKey(), 'dusk-em-1-9');
});

test('lighting writes the wetness only through an optional namespace call', () => {
  const src = fs.readFileSync(new URL('./journey_lighting.js', import.meta.url), 'utf8');
  assert.match(src, /if\(duskLights\.WET\)duskLights\.WET\.value=/);
  const guard = fs.readFileSync(new URL('./layers/guardhouse.js', import.meta.url), 'utf8');
  assert.match(guard, /dusk\.duskMaterialEmissive\?\./);
});
