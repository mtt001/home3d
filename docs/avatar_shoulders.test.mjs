// An ordinary fit man, not padded shoulders (12/22).
import test from 'node:test';
import assert from 'node:assert/strict';
import {load} from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
// .25 looked padded; .16 sloped like a bottle neck to the elbows. .20-.216 is about 47 cm across, an XL man.
const LIMIT = .22, CORNER = .18; // torso units (about 33 cm)

test('with his arms hanging the sleeves stand little past the shoulder joints', {skip}, async t => {
  const rig = await load(), {avatar, THREE: T, bone} = rig;
  t.after(() => avatar.hide());
  avatar.hide();
  for (let i = 0; i < 60; i++) avatar.update({x: 0, z: 0, yaw: 0, dt: 1 / 30, visible: true});
  avatar.root.updateMatrixWorld(true);
  const mesh = avatar.root.getObjectByName('outfit-baked'), torso = bone('torso');
  const inTorso = v => torso.worldToLocal(v);
  for (const side of ['l', 'r']) {
    const joint = inTorso(bone('upperarm' + side).getWorldPosition(new T.Vector3()));
    const part = mesh.userData.parts.find(p => p.name === `outfit-continuous-sleeve-${side}`);
    let wide = 0;
    for (let v = part.vertexStart; v < part.vertexStart + part.vertexCount; v++) {
      const p = inTorso(mesh.localToWorld(mesh.getVertexPosition(v, new T.Vector3())));
      if (Math.abs(p.y - (joint.y - .17)) < .12) wide = Math.max(wide, Math.abs(p.x) - Math.abs(joint.x));
    }
    assert.ok(wide > CORNER, `${side}: no shoulder corner, only ${wide.toFixed(3)} past the joint`);
    assert.ok(wide < LIMIT, `${side}: cap ${wide.toFixed(3)} torso units past the joint`);
  }
});
