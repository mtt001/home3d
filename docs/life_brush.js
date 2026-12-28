import { extendedLife, pulse, smooth } from './life_story.js';

export const brushing =
  extendedLife && new URLSearchParams(globalThis.location?.search).get('lifeBrush') !== 'off';

// Convert a contact on the fitted portrait to the wrist that carries the
// tool. Both contacts are in the object's own frame, before wrist rotation.
export function toothbrush(T, { right, left, mesh, box }, root, head) {
  const mint = 0x13968e,
    ivory = 0xfff7e2;
  const handle = new T.Group();
  const roll = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -1.12);
  handle.position.set(-8.26, 2.65, 0).applyQuaternion(roll);
  right.add(handle);
  const shaft = mesh(handle, new T.CapsuleGeometry(0.64, 15, 4, 10), mint, 0, 0, 3.8);
  shaft.rotation.x = Math.PI / 2;
  box(handle, ivory, 0.18, 0, 11.55, 0.82, 1.25, 3.05);
  const tips = new T.InstancedMesh(new T.BoxGeometry(1, 0.98, 0.35), new T.MeshStandardMaterial(), 6);
  const mat = new T.Matrix4(),
    color = new T.Color();
  for (let i = 0; i < 6; i++) {
    tips.setMatrixAt(i, mat.makeTranslation(1.08, 0, 10.45 + i * 0.44));
    tips.setColorAt(i, color.setHex(i < 2 || i === 5 ? 0x82e4ed : ivory));
  }
  handle.add(tips);
  const bristles = new T.Object3D();
  bristles.name = 'life-bristles';
  bristles.position.set(1.58, 0, 11.55);
  handle.add(bristles);
  const brushTip = bristles.position.clone().add(handle.position);
  const foam = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshStandardMaterial({ color: 0xfffefa }),
    8,
  );
  foam.name = 'life-foam';
  foam.position.set(1.05, 0, 11.55);
  for (let i = 0; i < 8; i++) {
    const r = 0.43 + 0.22 * Math.cos(i * 3.7);
    mat.makeScale(r, r, r).setPosition(-0.17, 0.6 * Math.cos(i * 2.4), -1.52 + i * 0.43);
    foam.setMatrixAt(i, mat);
  }
  handle.add(foam);

  const profile = [
    [0, -4.5],
    [3, -4.5],
    [3.65, 4.4],
    [3.58, 4.5],
    [3.3, 4.5],
    [2.8, -4],
    [0, -4],
  ];
  const tumbler = new T.Group();
  // His fingers close round the cup here; any higher and they pass under its base.
  tumbler.position.set(5.4, 0, -6.53);
  left.add(tumbler);
  const glass = mesh(
    tumbler,
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      32,
    ),
    0x528ba0,
    0,
    0,
    0,
  );
  glass.name = 'life-rinse';
  const edge = mesh(tumbler, new T.TorusGeometry(3.46, 0.18, 6, 32), ivory, 0, 4.42, 0);
  edge.rotation.x = Math.PI / 2;
  const surface = mesh(tumbler, new T.CircleGeometry(3.17, 32), 0x9adbec, 0, 2.6, 0);
  surface.matrixAutoUpdate = false;
  // His hand is this far round the cup from facing him; the lip it drinks from stays in front of his mouth.
  const CUP_TURN = -1.4;
  const rim = new T.Vector3(0, 4.5, 3.55).applyAxisAngle(new T.Vector3(0, 1, 0), -CUP_TURN).add(tumbler.position);
  const tip = new T.Vector3(),
    offset = new T.Vector3();
  const hands = [new T.Quaternion(), new T.Quaternion()];
  const grasp = [
    new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(0, 0, -1), new T.Vector3(-1, 0, 0)),
    ),
    new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(new T.Vector3(0, 0, 1), new T.Vector3(-1, 0, 0), new T.Vector3(0, -1, 0)),
    ),
  ];
  const frame = { hands, brace: 1 };
  function aim(hand, prop, contact, w) {
    root.worldToLocal(head.localToWorld(tip));
    tip.y += root.position.y;
    tip.sub(offset.copy(contact).applyQuaternion(prop.quaternion));
    hand[0] += (tip.x - hand[0]) * w;
    hand[1] += (-tip.z - hand[1]) * w + 5 * 4 * w * (1 - w);
    hand[2] += (tip.y - hand[2]) * w;
  }
  return (time, points) => {
    const t = time % 14;
    const brush = pulse(t, 1.55, 9.9, 1.28),
      rinse = pulse(t, 9.52, 13.76, 1.32);
    const stroke = Math.sin(t * 13.5);
    const side = Math.sin((t - 2.8) * 1.28);
    const tilt = 0.41 * pulse(t, 10.84, 12.44, 0.55);
    points[0] = [-15, 26, 104];
    points[1] = [21, 17, 109 - 6 * rinse];
    // Past about -1.38 the first grip is nearly opposite his resting hand and the reach blend can flip it
    // over in one frame, depending on his idle sway. -1.32 with this turn keeps well clear of that.
    right.rotation.set(-1.32 + 1.02 * brush, -0.1 - 0.72 * brush + 0.055 * side, 0, 'YXZ');
    left.rotation.x = tilt;
    // Turn hand and cup together, so the elbow can hang low in front of him as he rinses.
    left.rotation.y = CUP_TURN;
    tip.set((0.93 * side + 0.54 * stroke) / 35, -0.0195 + 0.006 * Math.cos(t * 13.5), 0.256);
    aim(points[1], right, brushTip, brush);
    tip.set(0, -0.0257, 0.254);
    aim(points[0], left, rim, rinse);
    hands[0].copy(root.quaternion).multiply(left.quaternion).multiply(grasp[0]);
    hands[1].copy(root.quaternion).multiply(right.quaternion).multiply(roll).multiply(grasp[1]);
    const lather = smooth((t - 2.85) / 1.7) * smooth((9.2 - t) / 0.65);
    foam.visible = lather > 0;
    foam.scale.setScalar(lather);
    surface.matrix.set(1, 0, 0, 0, 0, -Math.tan(tilt), 1, 2.6, 0, -1, 0, 0, 0, 0, 0, 1);
    surface.matrixWorldNeedsUpdate = true;
    return frame;
  };
}

// Swivel the upper arm around the shoulder-to-wrist line while the cup stays at the lip.
export function rinseElbow(T,root,arms,model){
  const torso=model.getObjectByName('torso')||model.getObjectByName('Torso');
  const s=arms.sides.L, S=new T.Vector3(), E=S.clone(), W=S.clone(), axis=S.clone();
  const candidate=S.clone(), local=S.clone(), dir=S.clone(), scale=S.clone();
  const q=new T.Quaternion(), palm=new T.Quaternion(), inv=new T.Quaternion();
  const frame=new T.Matrix4();
  return (time,weight)=>{
    const t=time%14, k=pulse(t,9.5,13.8,1.15)*weight;
    if(!torso||k<=0)return;
    s.arm.getWorldPosition(S);s.fore.getWorldPosition(E);s.palm.getWorldPosition(W);
    s.palm.getWorldQuaternion(palm);inv.copy(palm).invert();
    axis.copy(W).sub(S).normalize();
    torso.getWorldScale(scale);frame.copy(torso.matrixWorld).invert();
    const shoulder=S.clone().applyMatrix4(frame).multiply(scale);
    const score=angle=>{
      candidate.copy(E).sub(S).applyAxisAngle(axis,angle).add(S);
      local.copy(candidate).applyMatrix4(frame).multiply(scale);
      const front=local.z-14, outside=Math.abs(local.x)-28, drop=shoulder.y-local.y-24;
      dir.copy(W).sub(candidate).normalize().applyQuaternion(inv);
      const side=Math.max(0,Math.abs(Math.atan2(dir.x,dir.y))-.82);
      const flex=Math.atan2(dir.z,dir.y), bend=Math.max(0,flex-.89,-1.2-flex);
      return front*front+outside*outside+drop*drop+1000000*(side*side+bend*bend)+angle*angle;
    };
    let best=0,low=score(0);
    for(let i=-60;i<=60;i++){
      const a=i*Math.PI/60,cost=score(a);
      if(cost<low){low=cost;best=a;}
    }
    if(Math.abs(best)<1e-5)return;
    arms.turn(s.arm,q.setFromAxisAngle(axis,best*k));
    s.palm.getWorldQuaternion(inv).invert();
    arms.turn(s.palm,q.copy(palm).multiply(inv));
  };
}
