// Offline 4C hand/prop audit. Coordinates and distances are centimetres.
import { readFileSync } from 'node:fs';
import { load } from './motion_fixture.mjs';
import { createHandProbe } from './hand_probe.mjs';
import { choices } from '../docs/owner_wander.js';
import { day, storyDay, station } from '../docs/owner_life.js';
import { DAILY } from '../docs/life_daily.js';
import { createNav } from '../docs/fpv_nav.js';
import { applyKitchenPhoto } from '../docs/kitchen_photo.js';

const model = JSON.parse(readFileSync(new URL('../docs/model.json', import.meta.url)));
applyKitchenPhoto(model.furniture);
const nav = createNav(model, () => model.furniture);
const SIDES = ['L', 'R'];
const OWNED = new Set(['eat', 'feed', 'bowls', 'wash', 'phone', 'play', 'yoga', 'taichi', 'sleeves', 'hair', 'dogbrush', 'wipe', 'trash', 'towel', 'facewash', 'handwash', 'tea']);
const v = (T) => new T.Vector3();
const xyz = (o, out) => o.getWorldPosition(out);

export async function auditHands({ ids = [...new Set(['bowls',...day.map(r=>r[1]),...storyDay.map(r=>r[1]).filter(id=>id!=='facewash'&&id!=='handwash'&&id!=='trash')].concat(Object.keys(DAILY),
  ...Array.from({length:24},(_,h)=>choices(h).filter(c=>!c.kind).map(c=>c.id)),['facewash','trash','handwash']))], step = 0.1, seconds = 18 } = {}) {
  const { avatar, THREE: T, bone } = await load();
  const rows = [];
  for (const id of ids) {
    const place = station(id, model.furniture, nav, nav.spawn());
    if (!place) { rows.push({ id, status: 'unsupported: no real station', supportedSamples: 0 }); continue; }
    const pose = { ...place, id, weight: 1, choreography: true };
    if(id==='tea')await import('../docs/life_tea.js');
    if(id==='facewash')await import('../docs/life_facewash.js');
    if(id==='handwash')await Promise.all([import('../docs/life_facewash.js'),import('../docs/life_handwash.js')]);
    if(id==='trash')await import('../docs/life_trash.js');
    if(id==='juice'||id==='facewash'||id==='handwash'||id==='trash'||id==='tea'){
      avatar.update({visible:true,dt:1/60,x:place.end.x,z:place.end.y,yaw:place.yaw,life:{...pose,t:0,weight:0}});
      await new Promise(r=>setTimeout(r,10));
    }
    const sample=createHandProbe({THREE:T,avatar,bone,model,id,place});
    const row = { id, status: 'supported', samples: 0, frameSamples: 0, contactCm: null, wristFlexExtDeg: 0, wristFlexAt: null, wristSideDeg: 0, wristSideAt: null, elbowFlip: null, maxFrameJumpCm: 0, propPenetrationCm: null, heldSamples:0, wristTwistDeg:null, flexion:0, extension:0 };
    const gripSkin = id === 'fridge' ? avatar.root.getObjectByName('outfit-baked') : null;
    const gripParts = gripSkin?.userData.parts.filter((p) =>
      ['outfit-thumb-r', ...[0, 1, 2, 3].map((i) => `outfit-finger-r-${i}-c`)].includes(p.name),
    ) ?? [];
    const gripMatrix = new T.Matrix4();
    const gripV = v(T);
    if (id === 'fridge') row.contactDefinition = 'worst right thumb/fingertip distance from the real fridge pull cylinder, measured in cm while the door is moving; 60 Hz measurement';
    const hands = SIDES.map((s) => bone('palm' + s.toLowerCase()));
    const elbows = SIDES.map((s) => bone('lowerarm' + s.toLowerCase()));
    if (hands.some((o) => !o) || elbows.some((o) => !o)) { row.status = 'unsupported: rig bones missing'; rows.push(row); continue; }
    const prev = SIDES.map(() => v(T));
    let havePrev = false;
    const totalFrames = Math.round(seconds / step) * Math.round(step * 60);
    const frameDt = 1 / 60;
    for (let frame = 0; frame <= totalFrames; frame++) {
      pose.t = frame * frameDt;
      avatar.update({ visible: true, dt: frameDt, x: place.end.x, z: place.end.y, yaw: place.yaw || 0, seated: !!place.seat, life: pose });
      avatar.root.updateMatrixWorld(true);
      const now = hands.map((h) => xyz(h, v(T)));
      if (id === 'fridge' && gripSkin && gripParts.length === 5) {
        const bar = avatar.root.getObjectByName('life-fridge-pull');
        const door = bar?.parent;
        if (bar && door && door.rotation.y > 0 && door.rotation.y < 1.62) {
          gripMatrix.copy(door.matrixWorld).invert().multiply(gripSkin.matrixWorld);
          for (const part of gripParts) {
            let nearestPadGap = Infinity;
            for (let j = 0; j < part.vertexCount; j++) {
              gripSkin.getVertexPosition(part.vertexStart + j, gripV).applyMatrix4(gripMatrix).sub(bar.position);
              nearestPadGap = Math.min(nearestPadGap, Math.max(Math.hypot(gripV.x, gripV.z) - 1.25, Math.abs(gripV.y) - 11.5));
            }
            row.contactCm = Math.max(row.contactCm ?? 0, Math.abs(nearestPadGap));
          }
        }
      }
      if (havePrev) {
        row.frameSamples++;
        row.maxFrameJumpCm = Math.max(row.maxFrameJumpCm, ...now.map((p, i) => p.distanceTo(prev[i])));
      }
      now.forEach((p, i) => prev[i].copy(p)); havePrev = true;
      if (frame % Math.round(step * 60) !== 0) continue;
      row.samples++;
      const measurement=sample(pose);
      row.wristTwistDeg=Math.max(row.wristTwistDeg??0,measurement.wristTwistDeg);
      if(measurement.propName){
        row.heldSamples++;
        row.propName=measurement.propName;
        for(const k of ['contactCm','propPenetrationCm']){
          if(measurement[k]!=null)row[k]=Math.max(row[k]??0,measurement[k]);
        }
      }
      if(measurement.elbowFlip!=null)row.elbowFlip=(row.elbowFlip??0)+Number(measurement.elbowFlip);
      for (let i = 0; i < SIDES.length; i++) {
        const fore = now[i].clone().sub(xyz(elbows[i], v(T))).normalize();
        const local = fore.clone().applyQuaternion(hands[i].getWorldQuaternion(new T.Quaternion()).invert());
        const flexExt = Math.atan2(local.z, local.y) * 180 / Math.PI;
        row.flexion=Math.max(row.flexion,flexExt);
        row.extension=Math.max(row.extension,-flexExt);
        if (Math.abs(flexExt) > row.wristFlexExtDeg) { row.wristFlexExtDeg = Math.abs(flexExt); row.wristFlexAt = { seconds: frame * frameDt, side: SIDES[i] }; }
        const sideBend = Math.abs(Math.atan2(local.x, local.y) * 180 / Math.PI);
        if (sideBend > row.wristSideDeg) { row.wristSideDeg = sideBend; row.wristSideAt = { seconds: frame * frameDt, side: SIDES[i] }; }
      }
    }
    row.eligibleForFix = !OWNED.has(id);
    row.severity=Math.max(row.flexion/75,row.extension/70,row.wristSideDeg/30,row.maxFrameJumpCm/6);
    rows.push(row);
    // Restore rig state before the next independent scenario.
    avatar.update({ visible: true, dt: 0, x: place.end.x, z: place.end.y, yaw: place.yaw || 0 });
  }
  rows.sort((a,b)=>b.severity-a.severity);
  return { units: 'cm, degrees, seconds', sampleIntervalSeconds: step, perFrameIntervalSeconds: 1 / 60, rows };
}

if (process.argv[1]?.endsWith('/tools/hand_check.mjs') || process.argv[1] === 'tools/hand_check.mjs') {
  const result = await auditHands();
  console.log(JSON.stringify(result, null, 2));
}
