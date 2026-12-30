import { wokSlices } from './life_vegetables.js';
import { wokSteam } from './life_steam.js';
import { fridgePull, pullEnabled } from './life_pull.js';
import { crockEnabled, utensilCrock } from './life_crock.js';
import {toolGrip,panGrip} from './life_tool_grip.js';
import { coldShelf, stocked } from './life_cold.js';
import { stoveMotion } from './life_stove.js';
import { watchStove } from './life_feed_gaze.js';
import { makeServings, serving } from './life_feed.js';
// Original temporary fixtures. Everything lives in the Life prop cache,
// independent of the scanned boxes, static batches and plan serialization.
import { makeMilk, milkSip } from './life_milk.js';
import { makePour, pots, watering, PLANTER_Z } from './life_pour.js';
import { finishEnabled } from './life_sink_finish.js';
import { movePlate } from './life_plates.js';
import { action, rinseFlow, pulse, stir, smooth,FRIDGE_STAND} from './life_story.js';
import { coffeeProps } from './kitchen_coffee.js';
let juiceModule;
export async function prepareJuice(){
  juiceModule ??= await import('./kitchen_juice.js');
}
export function kitchen(T, id, { base, left, right, box, cup, mesh, root, head }) {
  const enamel = 0xe7edef,
    steel = 0x83969c,
    wood = 0xb47b48,
    blue = 0x397a99;
  if(id==='juice'){
    let activity;
    const create=m=>activity=m.createJuice(T,{base,mesh,cup,box,root,head});
    if(juiceModule)create(juiceModule);
    else prepareJuice().then(()=>create(juiceModule));
    const update=(...args)=>activity?.(...args);
    for(const key of ['prepare','panGrip','spatulaGrip','refine'])update[key]=(...args)=>activity?.[key]?.(...args);
    Object.defineProperty(update,'limitElbow',{get:()=>activity?.limitElbow});
    return update;
  }
  const coffee = coffeeProps(T, id, { base, left, right, box, cup, mesh, root });
  if (coffee) return coffee;
  const group = (parent) => {
    const g = new T.Group();
    parent.add(g);
    return g;
  };
  const drops = (parent, color, count = 6) =>
    Array.from({ length: count }, () => cup(parent, color, 0, 0, 0, 0.75, 2));
  if (id === 'fridge') {
    // The prop cabinet stays on the real fridge wherever he stands (FRIDGE_STAND).
    // The cabinet stays full size while the temporary open door fades.
    const fadeMaterials=[];
    const cabinet = group(base);
    cabinet.position.set(FRIDGE_STAND.x, 0, FRIDGE_STAND.z);
    const door = group(cabinet);
    door.name = 'life-fridge-door';
    door.position.set(38, 0, -33);
    const back = box(cabinet, 0x284254, 24, 127, -43, 29, 84, 1);
    const shelves = [99, 136, 162].map(y => box(cabinet, enamel, 24, y, -40, 29, 1, 6));
    box(door, steel, -14, 127, 0, 28, 84, 2);
    const pull = milkSip && head && root && pullEnabled && fridgePull(T,door,root,cup,box);
    if (!pull) box(door, enamel, -24, 119, 2, 1.6, 19, 2);
    for (const x of [10, 38]) box(cabinet, steel, x, 127, -38, 1, 84, 10);
    box(door, blue, -11, 148, 1.1, 13, 6, 0.3);
    cabinet.traverse(o=>{
      if(o.material){o.material.transparent=true;fadeMaterials.push(o.material);}
    });
    const fadeDoor=w=>{for(const m of fadeMaterials)m.opacity=w;};
    if(milkSip&&head&&root){
      const update=makeMilk(T,{base,left,right,mesh,cup},root,head,pull);
      base.traverse(o=>{
        if(o.material&&!fadeMaterials.includes(o.material)){
          o.material=o.material.clone();o.material.transparent=true;fadeMaterials.push(o.material);
        }
      });
      const cold = stocked && coldShelf(T, cabinet, back, shelves);
      cabinet.traverse(o=>{
        if(o.material&&!fadeMaterials.includes(o.material)){
          o.material.transparent=true;fadeMaterials.push(o.material);
        }
      });
      const animate=(t,w=1)=>{
        fadeDoor(w);
        const open = pull ? pull.open(t) : action(id,t).door;
        door.rotation.y=(pull?.angle ?? 1.34)*open;
        update(t);
        if (cold) cold(open);
      };
      animate.prepare=update.prepare;
      return animate;
    }
    const milk = group(cabinet);
    milk.name = 'life-milk';
    cup(milk, enamel, 0, 0, 0, 3.5, 16);
    cup(milk, enamel, 0, 9, 0, 2, 3, 3.5);
    cup(milk, blue, 0, 11, 0, 2.1, 2);
    cup(milk, blue, 0, 1, 0, 3.6, 5);
    milk.traverse(o=>{if(o.material){o.material.transparent=true;fadeMaterials.push(o.material);}});
    return (t, w) => {
      const a = action(id, t);
      door.rotation.y = 1.34 * a.door;
      const grip = pulse(a.t, 2.8, 9.9, 0.25);
      milk.position.set(19, 108, -38).lerp(right.position, grip);
      milk.rotation.x = -0.28 * a.bottle;
    };
  }
  if (id === 'wash') {
    const door = group(base);
    door.name = 'life-sink-door';
    door.position.set(-32, 0, -21);
    box(door, wood, 15, 44, 0, 30, 65, 2);
    box(door, steel, 25, 74, 1, 9, 2, 2);
    const plate = group(left);
    plate.name='life-wash-plate';
    cup(plate, enamel, 7, 0, 0, 11, 2, 9);
    cup(plate, blue, 7, 1, 0, 8, 0.4);
    const sponge=box(right, 0xe4bb54, 0, -2, 0, 8, 4, 5);
    sponge.name='life-sponge';
    sponge.material.transparent=true;
    let mixer,handle;
    // Scrubbing a plate: palm down on the sponge, fingers reaching forward and across.
    const finger=[-.6,0,-.8];
    const palmDown=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3(-finger[2],0,finger[0]),new T.Vector3(...finger),new T.Vector3(0,1,0)));
    const scrubHand={hands:[null,new T.Quaternion()],weight:1,close:.3,grasp(){},restore(){}};
    // Held for scrubbing, the sponge starts at the heel of the hand and runs out under the palm
    // and fingers, never back under the forearm. Parked on the rack it is centred as before.
    const parked=sponge.geometry, held=new T.BoxGeometry(8,3.2,6).translate(5,-1.2,0);
    const under=[finger[0]*5,-3.1,finger[2]*5];   // held sponge centre from the right wrist
    // The other hand carries the plate from underneath: palm up, fingers reaching in.
    const carry=[.7,0,-.7];
    const palmUp=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
      new T.Vector3(-.7,0,-.7),new T.Vector3(...carry),new T.Vector3(0,-1,0)));
    const plateHand={hands:[new T.Quaternion()],weight:1,close:.2,grasp(){},restore(){}};
    const placePlate=(time,plates)=>{
      plate.scale.setScalar(1);
      plate.rotation.set(0,0,0.12 * Math.sin(time * 2));
      movePlate(plate,plates);
    };
    const tap = cup(base, 0x7cbedd, 0, 97, -50, 0.7, 24);
    tap.name='life-rinse-stream';
    const wash = (time, weight, washingBowl, pose, plates, finish) => {
      const equipped=finishEnabled&&pose?.washBowl;
      if(mixer)mixer.visible=!!equipped;
      sponge.material.opacity=1;
      sponge.scale.set(1,1,1);
      sponge.geometry=pose?.washBowl?parked:held;
      sponge.position.set(0,pose?.washBowl?-2:-1.9,0);
      sponge.rotation.y=pose?.washBowl?0:Math.atan2(-finger[2],finger[0]);
      if(equipped){
        if(!mixer){
          mixer=group(base);
          cup(mixer,steel,29,87,-60,2.5,10);
          handle=group(mixer);
          handle.name='life-mixer-lever';
          handle.position.set(29,93,-60);
          box(handle,steel,0,3,3,2.6,2.5,10).rotation.x=-Math.PI/4;
        }
        handle.rotation.x=(finish?.off??0)*Math.PI/4;
      }
      if(finish){
        const [x,z,y]=finish.rest;
        sponge.scale.y=1-.45*finish.squeeze;
        // Rack and sponge fade in place when the next activity takes over.
        right.scale.setScalar(1);
        sponge.material.opacity=weight;
        sponge.position.x=(x-right.position.x)*finish.release;
        sponge.position.z=(-z-right.position.z)*finish.release;
        sponge.position.y=-2+(y-right.position.y+base.position.y)*finish.release;
        plate.visible=false;
        door.rotation.y=0;
        const length=finish.flow*(7.5+8*smooth((time-44.6)/1.1));
        tap.scale.y=length/24;
        tap.position.set(0,101.5-length/2,-62);
        return;
      }
      plate.visible=!washingBowl;
      const { t, rinse } = action(id, time);
      // With a plate in the left hand there is no free hand for the cabinet door.
      door.rotation.y = !pose?.washBowl || (washingBowl && !plates) ? 0 : -0.46 * pulse(t, 1, 4, 0.85);
      if (washingBowl && pose.focus && pose.end) {
        // v13 spout underside at h+19.5, 2 cm behind its front edge.
        const {focus, end, yaw}=pose, angle=focus.angle||0;
        const x=focus.x-end.x-9*Math.sin(angle), z=focus.y-end.y+9*Math.cos(angle);
        const top=focus.h+19.5+(focus.elev||0);
        const length=Math.max(0,top-washingBowl.aim[2])*rinse;
        tap.position.set(x*Math.cos(yaw)+z*Math.sin(yaw),top-length/2,z*Math.cos(yaw)-x*Math.sin(yaw));
        tap.scale.y=length/24;
      } else if (pose?.focus && pose.end) {
        // Plate washing: the water leaves the same spout and falls into the basin.
        const {focus, end, yaw}=pose, angle=focus.angle||0;
        const x=focus.x-end.x-9*Math.sin(angle), z=focus.y-end.y+9*Math.cos(angle);
        const top=focus.h+19.5+(focus.elev||0), length=21*rinse;
        tap.position.set(x*Math.cos(yaw)+z*Math.sin(yaw),top-length/2,z*Math.cos(yaw)-x*Math.sin(yaw));
        tap.scale.y=length/24;
      } else {
        tap.position.set(0,97,-50);
        tap.scale.y=rinse;
      }
      if(pose?.washBowl){
        plate.scale.setScalar(pulse(t, 2.4, 13.6, 0.9));
        plate.rotation.set(0,0,0.28 * Math.sin(time * 2));
        movePlate(plate,plates);
      }else{
        placePlate(time,plates);
        plate.position.set(0,4.5,-3);
      }
    };
    wash.prepare = (time, points, _arms, _weight, pose) => {
      if (!pose || pose.washBowl) return;
      // Offer the plate towards the tap, then draw it back for the sponge.
      const rinse = rinseFlow(time);
      points[0] = [-7 + 2 * Math.sin(time * 0.87), 34 + 5 * rinse, 96 - 2 * rinse];
    };
    wash.panGrip = (_time, _contact, pose) => {
      if (pose?.washBowl) return undefined;
      plateHand.hands[0].copy(root.quaternion).multiply(palmUp);
      return plateHand;
    };
    // The scrubbing hand circles on the plate the other hand is actually holding.
    const centre = new T.Vector3();
    wash.guide = (time, points, pose) => {
      if (!pose || pose.washBowl) return;
      placePlate(time);
      plate.position.set(0,4.5,-3);
      const disc = plate.children[0];
      disc.updateWorldMatrix(true, false);
      // Circle on the face: the disc is 2 cm thick and the sponge 3.2 cm.
      // Slow down and shorten the stroke as the plate reaches the running water.
      const stroke = time * 3 + 0.9 * Math.sin(time * 1.35);
      const reach = 2.5 - 1.7 * rinseFlow(time);
      root.worldToLocal(disc.localToWorld(centre.set(reach * Math.cos(stroke), 2.4, reach * Math.sin(stroke))));
      points[1] = [centre.x - under[0], -(centre.z - under[2]), centre.y - under[1] + root.position.y];
    };
    wash.spatulaGrip = (_time, pose) => {
      if (pose?.washBowl) return undefined;
      scrubHand.hands[1].copy(root.quaternion).multiply(palmDown);
      return scrubHand;
    };
    return wash;
  }
  if (id === 'cook') {
    const drawer = group(base);
    drawer.name = 'life-utensils';
    box(drawer, wood, 10, 71, -21, 23, 12, 2);
    box(drawer, steel, 10, 74, -19, 11, 1, 2);
    box(drawer, wood, 10, 66, -27, 22, 1, 12);
    for (const x of [0, 20]) box(drawer, wood, x, 71, -27, 1, 10, 12);
    // The optional grip layer fits the stock wood and metal to the hand.
    const iron = 0x293341;
    const handle = box(left, wood, 2, 0, -2, 4, 4, 20);
    handle.rotation.y = -0.78;
    const link = box(left, steel, 9, -2, -9, 3, 3, 11);
    link.rotation.y = -0.78;
    cup(left, iron, 18, -7, -18, 17, 8, 11);
    cup(left, steel, 18, -3, -18, 17.2, 0.7);
    cup(left, iron, 18, -2.5, -18, 16.4, 0.6);
    const slices = wokSlices(T);
    const greens = Array.from({ length: 15 }, (_, i) => {
      const veg = slices ? mesh(left, slices[i % slices.length], 0xffffff, 0, 0, 0)
        : box(left, [0xea7023, 0x669833, 0xd13c2b, 0xffce65, 0xb8cf65][i % 5], 0, 0, 0, 4, 2.6, 5);
      if (slices) veg.material.vertexColors = true;
      veg.name = 'life-wok-' + i;
      return veg;
    });
    const spatula = group(right);
    cup(spatula, wood, 0, -6, 0, 1.25, 25);
    box(spatula, steel, 0, -20, 0, 7, 8, 1.3);
    const vapour = wokSteam(T, left);
    const steam = vapour ? null : drops(left, 0xffedcf, 3);
    const crock = watchStove && toolGrip && crockEnabled && utensilCrock(T,root,base,spatula,mesh);
    const cook = (time, weight) => {
      const a = action(id, time);
      drawer.position.z = 9 * a.drawer;
      if (crock) crock.settle(right,drawer);
      else right.scale.multiplyScalar(1 - pulse(a.t, 0, cook.guide ? 6.04 : 5.6, cook.guide ? 0.99 : 0.7));
      const { tip, toss } = stir(time);
      left.rotation.x = tip;
      left.rotation.z = 0.035 * Math.sin(time * 2);
      if (!cook.guide) spatula.rotation.set(0.42 + 0.09 * Math.sin(time * 3), 0.38, -0.27 - 0.1 * Math.cos(time * 3));
      greens.forEach((veg, i) => {
        const phase = i * 2.4 + time * 0.7,
          r = 3 + i * 0.56;
        veg.position.set(
          18 + r * Math.cos(phase),
          -0.9 + toss * (9 + i * 0.86),
          -18 + r * Math.sin(phase) - 4 * toss,
        );
        veg.rotation.set(0.18 + toss * (1 + i * 0.19), phase, 0.2 + toss);
        cook.scoop?.(veg);
      });
      vapour?.(time, weight);
      steam?.forEach((m, i) => {
        const k = (time * 0.63 + i / 3) % 1;
        m.position.set(18 + 6 * Math.sin(time + i), 2 + 18 * k, -18 + i);
        m.scale.setScalar(Math.sin(Math.PI * k));
      });
    };
    if (watchStove) Object.assign(cook, stoveMotion(T,root,head,left,spatula,crock));
    if (watchStove && toolGrip) cook.panGrip = panGrip(T,root,handle,link);
    return cook;
  }
  if (id === 'balcony') {
    box(base, wood, 0, 50, PLANTER_Z, 48, 4, 20);
    for (const x of [-19, 19]) box(base, wood, x, 25, PLANTER_Z, 3, 50, 15);
    const leaves=[];
    for (const x of pots) {
      cup(base, 0xba5935, x, 58, PLANTER_Z, 9, 13, 6);
      cup(base, 0x493425, x, 65, PLANTER_Z, 8, 0.7);
      for (let i = 0; i < 6; i++) {
        const leaf = mesh(
          base,
          new T.SphereGeometry(1, 7, 4),
          i % 2 ? 0x477c44 : 0x8cb960,
          x + 4 * Math.cos(i * 2.4),
          70 + i,
          PLANTER_Z + 4 * Math.sin(i * 2.4),
        );
        if (watering) {
          leaf.name='life-planter-leaf';
          leaves.push(leaf);
          // Leave the soil centre open for the stream.
          const a = i * Math.PI / 3;
          leaf.position.set(x+6.3*Math.cos(a),71+(i%3),PLANTER_Z+6.3*Math.sin(a));
          leaf.scale.set(2.5,8,1.8);
          leaf.rotation.order='YXZ';
          leaf.rotation.y=-a;
          leaf.rotation.z=-.58;
        } else {
          leaf.scale.set(3, 10, 2);
          leaf.rotation.z = Math.cos(i * 2.4);
        }
      }
    }
    if (watering) return makePour(T,{base,right,cup,mesh,leaves});
    const water = drops(base, 0x6fbeda);
    return (time) => {
      right.rotation.x = -0.45 - 0.3 * Math.sin(time * 2);
      water.forEach((m, i) => {
        const k = (time * 1.7 + i / 6) % 1;
        m.position.set(Math.sin(time * 3) * 4, 96 - 26 * k, -40 + (i % 3));
        m.scale.setScalar(Math.sin(k * Math.PI));
      });
    };
  }
  if (id === 'feed') {
    if (serving && T.InstancedMesh) return makeServings(T, { base, right, mesh, box, root, head });
    const bag = group(right);
    box(bag, blue, 0, 2, 0, 11, 19, 7);
    box(bag, enamel, 0, 2, -3.6, 8, 7, 0.4);
    const grain = drops(base, 0xb07539, 9);
    // Removable feeding cups hook onto the dog-facing side of the mesh.
    // Keep the scanned pair and the fence intact behind them.
    const meals = [-13, 14].map((x) => {
      box(base, steel, x, 8, -43, 3, 13, 12);
      cup(base, enamel, x, 10, -38, 10, 8, 8);
      return cup(base, 0x995c31, x, 14, -38, 9, 2);
    });
    return (time) => {
      const { t, pour, side } = action(id, time);
      bag.rotation.x = -1.9 * pour;
      grain.forEach((m, i) => {
        const k = (time * 1.6 + i / 9) % 1;
        m.position.set(-13 + 27 * side + 2 * Math.sin(i * 5), 91 - 75 * k, -37 - (i % 3));
        m.scale.setScalar(pour);
      });
      meals.forEach((m, i) => (m.scale.y = pulse(t, 3 + i * 5, 14, 1)));
    };
  }
}
