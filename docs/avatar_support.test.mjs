// Contact tests use the owner fitted to the actual scene, including the
// baked palm and independently posed fingertips, not just the wrist goal.
import test from 'node:test';
import assert from 'node:assert/strict';
import {FITNESS, makePose, movePose} from './avatar_exercise.js';
import {load} from '../tools/motion_fixture.mjs';

const skip = !(process.env.HOME3D_THREE_MODULE || process.env.THREE_MODULE);
const degrees = 180 / Math.PI;

test('push-up shoulder travel preserves a planted, slightly wider support than the shoulders', () => {
  const move = FITNESS.find(m => m.id === 'pushup');
  const top = movePose(makePose(), move, 0);
  for (let i=0; i<=180; i++) {
    const p = movePose(makePose(), move, i / 180 * move.repTime);
    assert.deepEqual(p.hands, top.hands);
    assert.deepEqual(p.feet, top.feet);
  }
  assert.ok(top.hands[0].s >= 20 && top.hands[0].s <= 24);
  assert.equal(top.hands[1].s, -top.hands[0].s);
});

// Three uses multiple rigid bones in the baked outfit for the palm,
// fingers, knuckles and nails. Sample each region after skinning.
function pads(mesh, side, THREE) {
  const parts = mesh.userData.parts.filter(p =>
    new RegExp('^outfit-(smooth-hand|finger|thumb|nail)-' + side + '(-|$)').test(p.name));
  assert.ok(parts.some(p => p.name.includes('smooth-hand')));
  assert.ok(parts.some(p => p.name.includes('finger-')));
  const v = new THREE.Vector3();
  return () => {
    let heel = Infinity, tips = Infinity, low = Infinity;
    for (const p of parts) {
      for (let i=p.vertexStart; i<p.vertexStart + p.vertexCount; i++) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        if (p.name.includes('smooth-hand')) heel = Math.min(heel, v.y);
        if (p.name.includes('finger-')) tips = Math.min(tips, v.y);
        low = Math.min(low, v.y);
      }
    }
    return {heel, tips, low};
  };
}

test('loaded elbows track back, palms and fingers support the owner on both sides', {skip}, async () => {
  const {avatar, THREE, bone} = await load();
  const mesh = avatar.root.getObjectByName('outfit-baked');
  const sides = ['l','r'].map(id => ({
    joints:['upperarm','lowerarm','palm'].map(name => bone(name+id)),
    pads:pads(mesh,id,THREE)
  }));
  const up = new THREE.Vector3(0,1,0);
  const at = node => node.getWorldPosition(new THREE.Vector3());
  const dt=1/60;
  for (const [id,yaw] of [['pushup',0],['pushup',2.1],['plank',-1.6]]) {
    avatar.hide();
    const move=FITNESS.find(m=>m.id===id);
    const forward=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
    const pose=makePose(),start=[];
    for (let i=-42; i<=168; ++i) {
      movePose(pose,move,Math.max(0,i)*dt);
      avatar.update({visible:true,x:137,z:-54,yaw,dt,time:(i+42)*dt,exercise:{pose}});
      if (i<0 || i%7) continue;
      avatar.root.updateMatrixWorld(true);
      for (const [j,side] of sides.entries()) {
        const [shoulder,elbow,wrist] = side.joints.map(at);
        const upper=shoulder.clone().sub(elbow);
        const fore=elbow.clone().sub(wrist);
        const tilt=fore.angleTo(up)*degrees;
        const bend=upper.angleTo(fore.clone().negate())*degrees;
        const desc=id+' side '+j+' at '+i;
        start[j]??=wrist.clone();
        assert.ok(wrist.distanceTo(start[j])<.65, 'planted wrist moved at '+desc);
        assert.ok(tilt<23, 'forearm angled by '+tilt+' at '+desc);
        if (!i) assert.ok(bend>155 && tilt<10,'stack arms at '+desc);
        if (id==='pushup' && i===84) {
          assert.ok(bend>=74 && bend<=95,'elbow angle '+bend+' at '+desc);
          assert.ok(upper.dot(forward)>16,'elbow did not travel back at '+desc);
        }
        const {heel,tips,low}=side.pads();
        assert.ok(low>-.08 && heel<.5 && tips<.5, desc+' hand heights '+[heel,tips,low]);
      }
    }
  }
});
