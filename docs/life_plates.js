// Two short dividers in each row hold plates on edge behind the inverted bowl.
// Rinse at the actual spout, pull back before turning the rim past the tap,
// then load the far slot first, so the second dish never crosses the first.
import { smooth, pulse } from './life_story.js';
import { dryDishes } from './life_drain.js';

export const loadPlates = dryDishes && new URLSearchParams(globalThis.location?.search).get('lifePlates') !== 'off';
const slots = [66, 58];
const landed = 13.45;
const mix = (a,b,k) => a.map((v,i) => v + (b[i]-v)*k);

export function plateMotion(pose, hands) {
  if (!loadPlates || !pose.washBowl || pose.t < 15.8 || pose.t >= 42.55) return null;
  const index = pose.t < 28.55 ? 0 : 1;
  const t = pose.t - 14*(index+1);
  const rinse = smooth((t-1.8)/1.45);
  const clear = smooth((t-10.4)/1.15);
  const turn = smooth((t-11.25)/1.1);
  const slide = smooth((t-11.65)/1.37);
  const lower = smooth((t-12.98)/.42);
  const release = smooth((t-landed)/.25);
  const back = smooth((t-13.65)/.9);
  const scrub = pulse(t,4,10.6,.8);
  const reach = pose.releasing ? pose.weight : 1;
  // Support the underside on the finger pads. Shift to the near side during
  // the turn so the forearm never threads through the upright plate.
  const tilt=-Math.PI/2*turn;
  const offset = [8*rinse,6.1*rinse*Math.cos(tilt),6.1*rinse*Math.sin(tilt)];
  const lift = [-7,60-21*clear,94+16*smooth((t-10.95)/.72)];
  const place = mix(lift,[-31,slots[index],111],slide);
  place[2] += 5*Math.sin(Math.PI*slide)-12*lower;
  const wrist = mix(hands[0],place,rinse);
  // Sweep around the parked bowl on the way in and on the way out.
  wrist[0]+=4*pulse(t,1.9,3.25,.45)+7*pulse(t,10.28,11.95,.5)-offset[0];
  wrist[1]+=offset[2];
  wrist[2]-=offset[1];
  const aim = mix(wrist,hands[0],back);
  aim[2] += 12*Math.sin(Math.PI*back);
  const sponge = mix(hands[1],[3*Math.sin(4*t),55+2*Math.cos(3*t),99],scrub);
  const grip = .64-.24*rinse;
  return { aim, sponge, reach, grip:((1-release)*grip+.64*back)*reach, hold:1, t, offset,
    lean:.64*rinse*(1-back), orient:rinse*(1-back), tilt };
}

export function plateSlots(T,rack,source) {
  const pegs=new T.InstancedMesh(new T.BoxGeometry(1,6,1),
    new T.MeshStandardMaterial({color:0x216665,transparent:true}),8);
  const m=new T.Matrix4();
  let n=0;
  const dishes=slots.map((forward,i)=>{
    const z=46-forward;
    for(const x of [-4.5,4.5])for(const edge of [-2,2])
      pegs.setMatrixAt(n++,m.makeTranslation(x,3,z+edge));
    const dish=source.clone();
    dish.name='life-dry-plate-'+i;
    dish.visible=false;
    dish.position.set(-7,11,z);
    dish.rotation.set(-Math.PI/2,0,0);
    dish.scale.setScalar(1);
    for(const part of dish.children){
      part.material=part.material.clone();
      part.material.transparent=true;
    }
    rack.add(dish);
    return dish;
  });
  rack.add(pegs);
  return (time,weight)=>{
    pegs.material.opacity=weight;
    dishes.forEach((dish,i)=>{
      dish.visible=time>=14*(i+1)+landed;
      for(const part of dish.children)part.material.opacity=weight;
    });
  };
}

export function movePlate(plate, stage) {
  plate.position.set(0,0,0);
  if(!stage)return;
  plate.position.set(...stage.offset);
  plate.visible=stage.t<landed;
  plate.scale.setScalar(smooth((stage.t-2.4)/.9));
  plate.rotation.set(stage.tilt,0,0);
}

// Track the plate normal with the palm while rolling it onto its edge.
export function plateGrip(T,root,arms){
  const roll=new T.Quaternion(),inverse=new T.Quaternion(),axis=new T.Vector3(1,0,0);
  const across=new T.Quaternion(.5,.5,-.5,.5);
  return (stage)=>{
    const palm=arms.sides.L.palm;
    if(!palm||!stage.orient)return;
    palm.getWorldQuaternion(inverse).invert();
    roll.setFromAxisAngle(axis,stage.tilt).multiply(across).premultiply(root.quaternion).multiply(inverse);
    arms.turn(palm,roll,stage.orient*stage.reach);
  };
}
