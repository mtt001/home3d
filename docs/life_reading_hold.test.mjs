import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { station } from './owner_life.js';
import { createNav } from './fpv_nav.js';

const model = JSON.parse(readFileSync(new URL('./model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);

for (const id of ['pad', 'read']) {
  test(id + ' rests below the shoulders with fingers behind the edge', { skip }, async t => {
    const { avatar, bone, THREE: T } = await load();
    const a = station(id, model.furniture, nav, nav.spawn());
    const v = () => new T.Vector3();
    const previous = {};
    let step = 0, highest = -Infinity, thumbDepth = 0, scrollDepth = Infinity;
    for (let i = 0; i <= 480; i++) {
      const time = i / 60;
      avatar.update({
        x: a.seat.x, z: a.seat.y, yaw: a.yaw, visible: true, dt: 1 / 60,
        seated: true, seatOffset: a.seat.seatOffset,
        life: { ...a, id, choreography: true, t: time, weight: Math.min(1, time * 1.6) },
      });
      const prop = id === 'pad' ? avatar.root.getObjectByName('life-pad')
        : avatar.root.getObjectByName('life-leaf').parent;
      const shoulder = bone('upperarml').getWorldPosition(v());
      if (time >= 1) highest = Math.max(highest, prop.getWorldPosition(v()).y - shoulder.y);
      for (const side of ['l', 'r']) {
        const palm = bone('palm' + side), wrist = palm.getWorldPosition(v());
        if (previous[side]) step = Math.max(step, wrist.distanceTo(previous[side]));
        previous[side] = wrist;
        // From the moment it has grown to full size in his hand.
        if (time >= 1 && time < 1.95 && prop.getWorldScale(v()).x > .99) {
          let thumb;
          palm.traverse(o => { if (o.userData.handTip) thumb = o; });
          if (thumb) {
            const tip = prop.worldToLocal(thumb.localToWorld(v().fromArray(thumb.userData.handTip)));
            thumbDepth = Math.max(thumbDepth, Math.abs(tip.z - .8));
          }
        }
        if (id === 'pad' && side === 'r' && time >= 2.7 && time <= 3.1) {
          const c = bone('fseg-r-0-c'), b = bone('fseg-r-0-b');
          const tip = c.getWorldPosition(v());
          tip.addScaledVector(tip.clone().sub(b.getWorldPosition(v())).normalize(), 2);
          scrollDepth = Math.min(scrollDepth, Math.abs(prop.worldToLocal(tip).z - .4));
        }
      }
    }
    t.diagnostic('highest above shoulder ' + highest.toFixed(2) + ' cm, thumb depth error ' +
      thumbDepth.toFixed(2) + ' cm, wrist step ' + step.toFixed(2) + ' cm');
    assert.ok(highest < -20, 'prop stays below the shoulder');
    assert.ok(thumbDepth < 2, 'thumb rests on the front edge');
    assert.ok(step <= 8, 'wrist movement per frame');
    if (id === 'pad') assert.ok(scrollDepth < 1.5, 'index touches the glass during a swipe');
  });
}
