// Sparse bind-space morphs. Only the contiguous eye-to-mouth range is uploaded.
// Absolute offsets from rest avoid drift and preserve the shared skinning draw.
export function makePortrait(THREE, outfit, fit, grain = null) {
  const pos = outfit.geometry.attributes.position;
  const matrix = new THREE.Matrix4().copy(outfit.matrixWorld).invert().multiply(fit.matrixWorld);
  const inverse = matrix.clone().invert(), m = matrix.elements;
  const points = [], v = new THREE.Vector3();
  for (const { name, vertexStart, vertexCount } of outfit.userData.parts) {
    const kind = name.slice(7);
    const iris = kind === 'almond-eye' || kind === 'eye-glint';
    const eye = iris || kind === 'eye-white';
    const lid = kind === 'eyelid', brow = kind === 'brow', mouth = kind === 'smile';
    if (!(eye || lid || brow || mouth || kind === 'lip')) continue;
    for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
      v.fromBufferAttribute(pos, i);
      const {x,y,z} = v;
      v.applyMatrix4(inverse);
      const u = Math.abs(v.x);
      points.push({i,x,y,z,iris,eye,side:Math.sign(v.x),
        blink: eye ? .145-v.y : lid ? -.032*Math.max(0,1-((u-.202)/.079)**2) : 0,
        joy: mouth ? .026*(u/.17)**2 : eye ? .004 : brow ? .008 : 0,
        strain: brow ? (u-.22)*.23 : mouth ? -.038*(u/.17)**2 : eye ? -.004 : 0});
    }
  }
  if (!points.length) return;
  const start = points[0].i, count = points.at(-1).i-start+1;
  const state = {blink:0, joy:0, strain:0, gaze:0, down:0};
  let sent = null;
  // Blinks come 2 to 6 s apart, now and then two together; seeded, so a replay is the same.
  let blinkAt = 2.38, seed = 0x2f6b, again = false;
  const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let clock = 0, cameraX = 0, detail = 1, targetDetail = 1;
  const refreshPose = outfit.onBeforeRender;
  outfit.onBeforeRender = (_,scene,camera) => {
    refreshPose.call(outfit,_,scene,camera);
    v.setFromMatrixPosition(camera.matrixWorld);
    fit.worldToLocal(v);
    cameraX = v.z > 0 ? Math.max(-1,Math.min(1,v.x/v.z)) : 0;
    // Units of head width, including the metre-scaled Walk3D parent.
    if (grain) grain.value = 1 - THREE.MathUtils.smoothstep(v.length(), 3, 9);
    targetDetail = Math.min(1, Math.max(0,(32-v.length())/12));
  };
  return (dt, play, effort, dogYaw, idle, turn = 0, life) => {
    if (!(dt > 0)) return state;
    clock += Math.min(.04,dt);
    const k = 1-Math.exp(-Math.min(dt,.05)*8);
    if (clock > blinkAt + .15) {
      again = !again && chance() < .16;
      blinkAt += again ? .34 : blinkAt < 3 ? 4.37 : 2 + 4*chance();
    }
    const pulse = Math.max(0,1-Math.abs(clock-blinkAt)/.15);
    state.blink = pulse*pulse*(3-2*pulse);
    if(life?.id==='facewash'){
      const t=life.t, ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
      const close=(a,b)=>ease((t-a)/.35)*ease((b-t)/.35);
      state.blink=Math.max(state.blink,Math.max(close(3.2,8.1),close(8.2,13.1),close(15.3,20.6))*(1-ease(((life.stow??0)/3.4-.4)/.58)));
    }
    state.joy += ((play ? 1 : 0)-state.joy)*k;
    state.strain += (effort-state.strain)*k;
    const glance = (dogYaw ?? cameraX*idle) + .85*turn;
    state.gaze += ((.011*glance+.003*Math.sin(4*Math.floor(clock/1.6)))-state.gaze)*(turn ? 1-Math.exp(-dt*24) : k);
    state.down += ((dogYaw == null ? 0 : .006)-state.down)*k;
    if (!detail && !targetDetail) return state;
    detail += (targetDetail-detail)*k;
    if (detail < 1e-5) detail = 0;
    const open = 1-state.blink;
    for (const p of points) {
      const dx = p.iris ? state.gaze*open*detail : 0;
      const dy = (p.blink*state.blink+p.joy*state.joy+p.strain*state.strain
        -(p.iris ? state.down*open : 0))*detail;
      const dz = (-dx*p.side*.49 - (p.eye ? .022*state.blink*detail : 0));
      pos.setXYZ(p.i, p.x+m[0]*dx+m[4]*dy+m[8]*dz,
        p.y+m[1]*dx+m[5]*dy+m[9]*dz, p.z+m[2]*dx+m[6]*dy+m[10]*dz);
    }
    // Replace only our own range: clearing them all dropped a change of shoes or clothes.
    const old = pos.updateRanges.indexOf(sent);
    if (old >= 0) pos.updateRanges.splice(old,1);
    pos.addUpdateRange(start*3,count*3);
    sent = pos.updateRanges.at(-1);
    pos.needsUpdate = true;
    return state;
  };
}
