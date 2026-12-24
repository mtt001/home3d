import {frontageSight} from '../journey_lead_view.js';
import {fadeObstruction} from '../walk_fade.js';
import * as verge from './entry_verge.js';
import * as shelterLib from '../shelter.js';
import * as frontage from './street_front.js';
import * as hill from './street_hill.js';
import * as district from './street_district.js';
import * as gaps from './street_gaps.js';
import {buildParkedCars} from './parked_cars.js';
import * as fact from './street_fact.js';
import * as sv from './street_sv.js';
import {frontBend} from './front_bend.js';
import {CORE} from '../../building_core.js';
import {FINISH} from '../../building_core_finish.js';
import {makeKit,headingYaw,buildMeshes,detailGroup,disposeGroup} from './detail_kit.js';
import {duskEmissive,registerLamps,planLamp} from './dusk.js';

// Plan centimetres; every fitting is an estimate (推估). The gate leaves and posts
// belong to building_core.js (posts at x=-94, z=-1320 and -910, 210 high); the white wrought-iron
// leaves, the pedestrian side gate, the boundary wall with its white railing and the guard house
// (world/layers/guardhouse.js) come with the site yard (office.js). This layer adds the post caps,
// gate lights, the intercom and the yellow box-junction marking on the lane in front of the gate
// (owner photos 2026-12-17). It never carries a street number or address.
export const GATE = Object.freeze({
  grade: CORE.entrance.grade, x: -94,
  posts: Object.freeze([-1320, -910]), postSize: 18, postHigh: 210,
  cap: {size: 26, high: 5}, light: {size: 12, high: 10},
  intercom: {plate: [5,34,16], y: 112, screen: [1.5,12,10], button: [2,5,5]},
  // Yellow box junction on the lane outside the gate: rectangle, an X and two parallels each way.
  box: Object.freeze({x0: -858, x1: -340, z0: -1410, z1: -680, line: 12, thick: 1.5, lift: 20, piece: 70})
});

const P = FINISH.palette.gate;
const palette = {
  metal: {color: P.metal}, post: {color: P.post}, stone: {color: P.stone},
  lamp: {color: P.lamp, emissive: P.lampEmissive, emissiveIntensity: 1.2},
  screen: {color: P.screen, emissive: P.screenEmissive, emissiveIntensity: .5},
  frontLamp: {color:0xffefbb,emissive:0xffcd89,emissiveIntensity:0},
  front: {color: 0xffffff}, paving: {color: 0xffffff}, paint: {color: P.paint}
};

// Box-junction lines as plan segments [[x,z],[x,z]].
export function boxJunctionLines() {
  const {x0, x1, z0, z1} = GATE.box, w = x1 - x0, h = z1 - z0;
  return [
    [[x0,z0],[x1,z0]],[[x1,z0],[x1,z1]],[[x1,z1],[x0,z1]],[[x0,z1],[x0,z0]],
    [[x0,z0],[x1,z1]],[[x0+w/2,z0],[x1,z1-h/2]],[[x0,z0+h/2],[x0+w/2,z1]],
    [[x1,z0],[x0,z1]],[[x0+w/2,z0],[x0,z0+h/2]],[[x1,z0+h/2],[x0+w/2,z1]]
  ];
}

export function gateLayout() {
  const kit = makeKit(), G = GATE, y = G.grade, h = G.postSize / 2;
  // Gate posts: capped, with a small gate light on each.
  for (const z of G.posts) {
    kit.box('metal', G.x - G.cap.size / 2, G.x + G.cap.size / 2, y + G.postHigh, y + G.postHigh + G.cap.high, z - G.cap.size / 2, z + G.cap.size / 2);
    kit.box('lamp', G.x - G.light.size / 2, G.x + G.light.size / 2, y + G.postHigh + G.cap.high,
      y + G.postHigh + G.cap.high + G.light.high, z - G.light.size / 2, z + G.light.size / 2);
  }
  // Intercom on the street face of the north post.
  const z = G.posts[0], [pt, pw, pd] = G.intercom.plate, iy = y + G.intercom.y, xs = G.x - h;
  kit.box('stone', xs - pt, xs, iy, iy + pw, z - pd / 2, z + pd / 2);
  kit.box('screen', xs - pt - G.intercom.screen[0], xs - pt, iy + 18, iy + 18 + G.intercom.screen[1], z - G.intercom.screen[2] / 2, z + G.intercom.screen[2] / 2);
  kit.box('lamp', xs - pt - G.intercom.button[0], xs - pt, iy + 6, iy + 6 + G.intercom.button[1], z - 2.5, z + 2.5);
  kit.box('metal', xs - pt - .8, xs - pt, iy + 28 + 0, iy + 29, z - 6, z + 6);
  // Box junction: short pieces so each can sit on the lane surface (build() lifts them onto the road).
  const B = G.box;
  for (const [a, b] of boxJunctionLines()) {
    const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d), n = Math.max(1, Math.ceil(L / B.piece)), yaw = headingYaw(d[0] / L, d[1] / L);
    for (let k = 0; k < n; k++) {
      const t = (k + .5) / n;
      kit.rbox('paint', a[0] + d[0] * t, a[1] + d[1] * t, y, y + B.thick, L / n + (k === n - 1 ? B.line / 2 : .5), B.line, yaw);
    }
  }
  return kit;
}

export function gateLayer() {
  return {
    id: 'home-gate', minDist: 0, maxDist: 60,
    region: ({transform: t}) => {
      const a = t.planToWorld(-900, -1620), b = t.planToWorld(120, -740);
      return [{key: 'gate', bounds: [Math.min(a[0],-235), Math.min(a[1],-90), Math.max(b[0],95), Math.max(b[1],50)]}];
    },
    build(context) {
      const {THREE: T, transform: t} = context;
      const group = detailGroup(T, t), layout = gateLayout();
      // Road paint follows the lane surface (world ground plus the road lift), when the ground is known.
      if (context.ground) for (const it of layout.items) if (it.finish === 'paint') {
        const [wx, wz] = t.planToWorld(it.c[0], it.c[2]);
        it.c[1] = (context.ground(wx, wz) - t.altitude) * 100 + t.gradeCm + GATE.box.lift;
      }
      const bend = frontBend(context); layout.items.push(...bend.items); layout.blobs.push(...bend.blobs);
      const vines=[];
      for (const part of [frontage.streetFront?.(context),hill.streetHill?.(context),district.streetDistrict?.(context),gaps.streetGaps?.(context),fact.streetFact?.(context),sv.streetSv?.(context)]) {
        if(part){ layout.items.push(...part.items); layout.blobs.push(...part.blobs); if(part.shrubs)(group.userData.shrubs??=[]).push(...part.shrubs);
          if(part.vines)vines.push(...part.vines); }
      }
      // Split luminous lenses only when batching, retaining the shared frontage plan.
      for(const item of layout.items)if(item.lampHeight)item.finish='frontLamp';
      frontage.addParkingPlate?.(context,group);
      verge.addVerge?.(layout,t.gradeCm);
      group.userData.unregisterShelter=shelterLib.registerPlanRoof?.(context,layout.items.find(it=>it.entryRoof));
      // Leave vegetation and façades on the ordinary per-frame instance path.
      for(const it of layout.items){
        const [x,h,z]=it.c,top=h+it.s[1]/2-t.gradeCm;
        if(it.finish==='front' && top>0 && top<48 && it.s[1]<48 && Math.min(it.s[0],it.s[2])>=8 &&
           ((x< -70 && x> -1150 && z<2440) || (z>1795 && z<2140 && x>=0 && x<2540) ||
           (z< -2340 && x<1492 && x> -360)))it.finish='paving';
      }
      // The camera also looks past the parked cars.
      const bays=context.parkedBays??[];
      context.frontageSight=frontageSight([...layout.items,...bays.map(c=>{
        const [x,z]=t.worldToPlan(c.x,c.z);
        return {c:[x,t.gradeCm+100*(c.y+.8-t.altitude),z],s:[430,160,172],yaw:-Math.atan2(c.tz,c.tx)};
      })]);
      const made = buildMeshes(T, group, layout, palette);
      group.userData.parkedCars=buildParkedCars(T,group,bays,{origin:group.position,scale:100,
        material:fadeObstruction(new T.MeshLambertMaterial({vertexColors:true}))});
      gaps.buildVines(T,group,vines,{origin:group.position,scale:100,
        material:fadeObstruction(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))});
      for(const m of made)if(m.name==='detail paving')verge.wetVerge?.(m.material,t.gradeCm);
      // Evening: lamp heads glow, with a soft pool on the ground (shared sky draws).
      for (const m of made) if (m.name === 'detail lamp'||m.name === 'detail frontLamp') duskEmissive(m, m.material, m.material.emissiveIntensity, 3);
      const lamps = layout.items.filter(i => i.finish === 'lamp' && i.s[0] > 6)
        .map(i => planLamp(t, i.c[0], i.c[1] + i.s[1] / 2, i.c[2], GATE.grade, 1.8));
      for(const i of layout.items)if(i.finish==='frontLamp'){
        const [x,y,z]=i.c;
        const groundY=y-i.lampHeight*100;
        const lamp=planLamp(t,x,y,z,groundY,4.3);
        lamps.push({...lamp,frontage:true});
      }
      group.userData.lamps = lamps;
      group.userData.unregisterLamps = registerLamps(context, lamps);
      return group;
    },
    dispose(group) { group.userData.unregisterShelter?.(); group.userData.unregisterLamps?.(); disposeGroup(group); }
  };
}
