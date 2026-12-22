// The sleeve leaves the armhole along the shirt, never standing proud of it (12/22: a notch at the seam).
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);

test('no cloth stands above the armhole edge at the top of the shoulder', {skip}, async t => {
  const {avatar} = await load();
  t.after(() => avatar.hide());
  const mesh = avatar.root.getObjectByName('outfit-baked'), bind = mesh.geometry.attributes.position;
  for (const side of ['l', 'r']) {
    const part = mesh.userData.parts.find(p => p.name === `outfit-continuous-sleeve-${side}`);
    let top = 0;
    for (let j = 0; j < 18; j++) {
      const edge = bind.getY(part.vertexStart + j);
      if (edge < .7) continue; // only the top of the hole
      top++;
      for (let k = 1; k < 9; k++) {
        const rise = bind.getY(part.vertexStart + k * 18 + j) - edge;
        assert.ok(rise < .003, `${side} column ${j} ring ${k} stands ${rise.toFixed(4)} above the seam`);
      }
    }
    assert.ok(top >= 5, `${side}: ${top} columns at the top of the hole`);
  }
});
