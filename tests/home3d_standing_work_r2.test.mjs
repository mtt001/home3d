import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from '../tools/motion_fixture.mjs';
import { houseStation } from '../docs/life_house.js';
import { station } from '../docs/owner_life.js';
import { createNav } from '../docs/fpv_nav.js';

const skip = !(process.env.THREE_MODULE || process.env.HOME3D_THREE_MODULE);
const model = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
const nav = createNav(model, () => model.furniture);
const pause = () => new Promise(r => setTimeout(r, 40));

test('standing jobs keep elbows and tools in the working range', { skip }, async t => {
  const { avatar, bone, THREE: T } = await load();
  const v = () => new T.Vector3();
  const at = n => bone(n).getWorldPosition(v());
  const deg = x => x * 180 / Math.PI;
  const metrics = {};
  for (const id of ['vacuum', 'phone', 'balcony', 'eat']) {
    const a = id === 'vacuum' ? houseStation(id, model.furniture, nav, nav.spawn())
      : station(id, model.furniture, nav, nav.spawn());
    const pos = id === 'vacuum' ? a.stops.find(s => s.kind === 'sweep').end : id === 'eat' ? a.seat : a.end;
    const yaw = id === 'vacuum' ? a.stops.find(s => s.kind === 'sweep').yaw : a.yaw;
    const f = v().set(Math.sin(yaw), 0, -Math.cos(yaw));
    const right = v().set(Math.cos(yaw), 0, Math.sin(yaw));
    const life = { ...a, id, choreography: true, weight: 1, t: id === 'vacuum' ? a.stops.find(s => s.kind === 'sweep').at : 0 };
    avatar.update({ x: pos.x, z: pos.y, yaw, visible: true, dt: 1/60, seated: id === 'eat', seatOffset: a.seat?.seatOffset ?? 0, life });
    await pause();
    const standingHip = at('upperlegl').add(at('upperlegr')).multiplyScalar(.5).y;
    const rows = [];
    for (let i = 0; i <= (id === 'vacuum' ? 300 : 660); i++) {
      life.t = i / 60;
      if (id === 'vacuum') {
        life.leg = a.stops.findIndex(s => s.kind === 'sweep');
        life.t += a.stops[life.leg].at;
      }
      avatar.update({ x: pos.x, z: pos.y, yaw, visible: true, dt: 1/60, seated: id === 'eat', seatOffset: a.seat?.seatOffset ?? 0, life });
      const hip = at('upperlegl').add(at('upperlegr')).multiplyScalar(.5);
      const shoulder = at('upperarmr'), elbow = at('lowerarmr'), wrist = at('palmr');
      const leftShoulder = at('upperarml'), leftElbow = at('lowerarml');
      const nozzle = avatar.root.getObjectByName('vacuum-head');
      const head = at('neck').sub(hip);
      const row = { t: i/60, push: Math.sin((i/60 - 1.2) * 2.6), hand: wrist.clone().sub(hip).dot(f), height: wrist.y,
        angle: deg(shoulder.clone().sub(elbow).angleTo(wrist.clone().sub(elbow))),
        lean: deg(Math.atan2(head.dot(f), head.y)),
        out: Math.abs(leftElbow.clone().sub(leftShoulder).dot(right)),
        drop: leftShoulder.y - leftElbow.y,
        upper: shoulder.distanceTo(elbow), rightDrop: shoulder.y - elbow.y,
        rightOut: Math.abs(elbow.clone().sub(shoulder).dot(right)),
        forward: elbow.clone().sub(shoulder).dot(f), belowChin: wrist.y < at('head').y - 12 ? 1 : 0 };
      const bowl = avatar.root.getObjectByName('life-dinner-bowl');
      if (id === 'eat' && bowl) {
        row.bowlY = bowl.getWorldPosition(v()).y - hip.y;
        bone('head').updateWorldMatrix(true, false);
        row.headDir = v().set(0, 0, 1).transformDirection(bone('head').matrixWorld);
      }
      row.hipDrop = standingHip - hip.y;
      row.knee = Math.max(...['l','r'].map(s => {
        const knee = at('lowerleg'+s);
        return 180 - deg(at('upperleg'+s).sub(knee).angleTo(at('foot'+s).sub(knee)));
      }));
      row.freeBehind = leftShoulder.clone().sub(leftElbow).dot(f);
      row.footLead = at('footl').sub(at('footr')).dot(f);
      if (nozzle) {
        const p = nozzle.getWorldPosition(v());
        row.nozzle = p.dot(f);
        const shaft = wrist.clone().sub(p);
        row.wand = deg(Math.atan2(shaft.y, Math.hypot(shaft.x, shaft.z)));
      }
      rows.push(row);
    }
    metrics[id] = rows;
  }
  const range = (a, key) => [Math.min(...a.map(r => r[key])), Math.max(...a.map(r => r[key]))].map(n => +n.toFixed(1));
  const vac = metrics.vacuum.filter(r => r.t >= 1.5 && r.t <= 4);
  const phone = metrics.phone.filter(r => r.t >= 2.6 && r.t <= 3.2 && r.belowChin);
  const water = metrics.balcony.filter(r => r.t >= 3.5 && r.t <= 5);
  t.diagnostic(JSON.stringify({ phases: [-1,1].map(p => Object.fromEntries(['hand','height','angle','lean','wand'].map(k => [k, range(vac.filter(r => p*r.push > .98),k)]))), vacuum: Object.fromEntries(['hand','height','angle','lean','nozzle','wand'].map(k => [k, range(vac,k)])),
    phone: Object.fromEntries(['upper','rightDrop','rightOut','forward'].map(k => [k, range(phone,k)])),
    watering: Object.fromEntries(['drop','out'].map(k => [k, range(water,k)])) }));
  t.diagnostic('vacuum legs and free elbow '+JSON.stringify(Object.fromEntries(['hipDrop','knee','freeBehind'].map(k=>[k,range(vac,k)]))));
  const push = vac.filter(r => r.push > .98), pull = vac.filter(r => r.push < -.98);
  assert.ok(range(push,'hand')[0] >= 35 && range(push,'hand')[1] <= 45, 'push hand');
  assert.ok(range(pull,'hand')[0] >= 12 && range(pull,'hand')[1] <= 20, 'pull hand');
  assert.ok(range(push,'height')[0] >= 80 && range(push,'height')[1] <= 90, 'grip height');
  assert.ok(range(push,'angle')[0] >= 140 && range(push,'angle')[1] <= 160, 'push elbow');
  assert.ok(range(pull,'angle')[0] >= 85 && range(pull,'angle')[1] <= 105, 'pull elbow');
  assert.ok(range(push,'lean')[0] >= 12 && range(push,'lean')[1] <= 18, 'push lean');
  assert.ok(range(pull,'lean')[0] >= 4 && range(pull,'lean')[1] <= 8, 'pull lean');
  assert.ok(range(vac,'hipDrop')[1] <= 6, 'hip drop');
  assert.ok(range(vac,'knee')[1] <= 25, 'knee bend');
  assert.ok(range(vac,'freeBehind')[1] <= 10, 'free elbow behind trunk');
  assert.ok(range(vac,'wand')[0] >= 35 && range(vac,'wand')[1] <= 50, 'wand angle');
  assert.ok(Math.max(...push.map(r => Math.abs(r.footLead))) >= 20, 'front foot steps');
  const bite = metrics.eat.filter(r => r.t >= 4.35 && r.t <= 4.65);
  const down = metrics.eat.filter(r => r.t >= 3 && r.t <= 3.2);
  const bowlLift = range(bite,'bowlY')[0] - range(down,'bowlY')[1];
  const headTurn = deg(bite[0].headDir.angleTo(down[0].headDir));
  t.diagnostic('head turn ' + headTurn.toFixed(1) + ', bowl lift ' + bowlLift.toFixed(1));
  assert.ok(bowlLift >= 8 && bowlLift <= 10, 'bowl rises during the bite');
  assert.ok(headTurn >= 8 && headTurn <= 15, 'head bends to meet the bowl');
  t.diagnostic('bowl relative height ' + JSON.stringify([range(down,'bowlY'), range(bite,'bowlY')]));
  assert.ok(range(vac,'hand')[1] - range(vac,'hand')[0] >= 20, 'push and pull differ');
  assert.ok(range(vac,'nozzle')[1] - range(vac,'nozzle')[0] >= 45, 'nozzle stroke');
  assert.ok(range(water,'out')[1] <= 15 && range(water,'drop')[0] >= 18, 'watering elbow');
  assert.ok(range(phone,'rightDrop')[0] >= 20, 'phone elbow below shoulder on the way up');
});
