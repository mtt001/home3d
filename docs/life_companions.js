// Use the ordinary dog grid for the approach. The lap arc is visual only:
// the simulation keeps the free takeoff cell for the dog's return.
import { morningPets } from './life_morning.js';
import { reading, pageTurns } from './life_read.js';
import { rendezvous, wakeAside, MAKE_WAY, bedPlace, bedWait, EDGE, SAT_UP } from './life_night.js';
import { beginBedVisit } from './dog_sofa.js';
import { watchBowls } from './life_feed_gaze.js';
import { dispenser, release, flight, eatenFraction, bitePortions } from './life_portions.js';
import { extendedLife, smooth, pulse } from './life_story.js';
const lapReading = pageTurns && new URLSearchParams(globalThis.location?.search).get('lifeLap') !== 'off';
const followFood = watchBowls && new URLSearchParams(globalThis.location?.search).get('lifeFeedWatch') !== 'off';

const options = new URLSearchParams(globalThis.location?.search);
const afterMeal = followFood && options.get('lifeAfterMeal') !== 'off';
const bites = options.get('lifeServe') !== 'off' && options.get('lifeFeedBites') !== 'off';

// Lead the damped neck by a fraction of a beat. Keep the paws planted
// while the dogs take turns lifting their muzzles between mouthfuls.
function biteTarget(time, index, target) {
  const t = time - index * 0.15;
  const eaten = eatenFraction(time + 0.22, index);
  const lift = pulse(t, 11.59, 12.09, 0.19) + pulse(t, 12.48, 12.98, 0.2) + 1.4 * smooth((t - 13.32) / 0.31);
  target.pitch = -0.61 - 0.47 * eaten + 0.58 * lift;
  const reach = bitePortions ? 1.1 * smooth((t - 11.84) / 1.12) : 0;
  target.drop = reach - 0.76 - index * 1.28 + 4.62 * eaten - 3.7 * lift;
}

// Follow the jar until the stream reaches this dog's bowl. Look up again
// between portions, then settle on the food before the eating pose takes over.
function mealFocus(owner, index, target) {
  const jar = dispenser(owner.t);
  const { t } = jar;
  const landing = release(index) + flight;
  const down = Math.max(pulse(t, landing - 0.2, landing + 2.3, 0.68), smooth((t - 9.82) / 0.84));
  const x = jar.x + (-13 + 27 * index - jar.x) * down;
  const depth = jar.depth + (38 - jar.depth) * down;
  const c = Math.cos(owner.yaw), s = Math.sin(owner.yaw);
  target.x = owner.x + c * x + s * depth;
  target.y = owner.y + s * x - c * depth;
  target.height = jar.height + (14 - jar.height) * down;
}

// Keep the first arrival intact. Between servings, glance at the other
// dog's muzzle before sitting and following the dispenser again.
function exchange(a, other, slot, peer) {
  const t = slot.time - a.index * 0.32;
  const glance = pulse(t, 0, 1.93, 0.64);
  if (t < 1.14) a.state = 'stand';
  const { food } = slot;
  // Start at the empty bowl, not the high jar at the loop boundary.
  if (t < 0.64) {
    const { x, y } = slot.goal.point;
    food.x = x + 24 * Math.cos(slot.goal.heading);
    food.y = y + 24 * Math.sin(slot.goal.heading);
    food.height = 14;
  }
  const { x, y } = other.item;
  const angle = peer.goal.heading;
  food.x += (x + 15 * Math.cos(angle) - food.x) * glance;
  food.y += (y + 15 * Math.sin(angle) - food.y) * glance;
  food.height += (other.item.h * 0.7 - food.height) * glance;
}

// Plan point at (right, forward) of him.
const beside = (owner, s, f) => ({ x: owner.x + s * Math.cos(owner.yaw) + f * Math.sin(owner.yaw),
  y: owner.y + s * Math.sin(owner.yaw) - f * Math.cos(owner.yaw) });
// While he works at the counter they sit behind him, on the side away from his way out.
export function waitSpot(owner, index) {
  const point = beside(owner, index ? 34 : -6, index ? -68 : -58);
  return { point, heading: Math.atan2(owner.y - point.y, owner.x - point.x) };
}
// Each dog comes to its dish from the outer side and a little beyond it, its muzzle 29 cm ahead of
// where it stands: there it is off his way in (owner_life.js) and clear of his knees as he squats.
export function dishSpot(owner, index) {
  const side = index ? 1 : -1, dish = index ? 14 : -13;
  // The wire pen leaves 瑪吉 floor only level with her dish.
  const point = beside(owner, dish + side * (index ? 30 : 26), index ? 45 : 48), at = beside(owner, dish, 38);
  // 莎拉 lies a little across hers, clear of the knee beside it.
  return { point, heading: Math.atan2(at.y - point.y, at.x - point.x) + (index ? .12 : 0), low: 5.5 };
}
// His way in passes 莎拉's side of the dishes: until he is there she waits beyond the wire pen.
export function aheadSpot(owner, index) {
  if (!index) return dishSpot(owner, index);
  const point = beside(owner, -25, 142);
  return { point, heading: owner.yaw + 0.6, low: 5.5 }; // along his way, not across it
}

const atBed=(o,b)=>o?.itemId===b?.id&&['tv','read','pad'].includes(o?.id);
export function companions(agents, move, end, bowlFor, bedOf) {
  const slots = new Map();
  let rising = 0, stirred = 0;
  // Asked for by the owner: not a household scene's own token.
  const asked = (a) => !!a.play && !a.play.life && a.play !== a.visit?.token;
  const settled=a=>!!a.visit?.bed&&!a.visit.leaving&&!['crouch','jump'].includes(a.visit.phase);
  function step(owner, dt, asleepTime = false) {
    const id = extendedLife && Number.isFinite(owner?.t) ? owner.id : null;
    const bed = id === 'sleep' ? bedOf?.(owner.itemId) : null;
    // While he lies there the only ways off the places behind him are over him: she goes once he has sat
    // up, or a moment after he has got up.
    const sitting = id === 'sleep' && owner.t <= EDGE + 0.05;
    const lying = (id === 'sleep' && !sitting) || (id === 'wake' && owner.t < SAT_UP);
    rising = lying ? 2 : Math.max(0, rising - dt);
    for (const a of agents) {
      const key = a.item.id;
      // Off the bed when he gets up in the day, and for a newer spoken command. From 21:00 to
      // 06:00 they sleep on, unless he comes to sit on that very seat or fills their bowls.
      const sleepOn = asleepTime && id !== 'feed';   // their places are behind him, he may sit there
      // At 06:00 they stay until he has sat up: before that the way down is across his feet.
      const stirring = id === 'wake' && owner.t < SAT_UP+1.8*a.index;
      if (a.visit?.bed && asked(a)) a.askedUp = true;   // back up when she has done what he asked
      else if (a.askedUp && settled(a) && !a.play) a.askedUp = false;
      if (a.visit?.bed && ((!bed && !sleepOn && !stirring) ||
        (a.play && a.play !== a.visit.token && (a.play.life || !(lying || rising > 0))))) a.visit.leaving = true;
      // 06:00: a dog still asleep elsewhere on the sofa gets down to greet him too.
      if (id === 'wake' && !owner.alone && a.visit && !a.visit.bed && !a.visit.chair && !a.asked) a.visit.leaving = true;
      // Anyone else up there, or on the way, makes room before he lies down.
      if (bed && a.visit && (!a.visit.bed || a.visit.seated)) a.visit.leaving = true;
      if (bed && a.reserved) {
        a.reserved = a.goal = a.nextAction = null;
        a.path = [];
        a.state = 'idle';
      }
      let slot = slots.get(key);
      // He takes up the dishes: they go ahead to their places (`to`), and that walk is the meal's.
      const ahead = id === 'bowls' && owner.to;
      if (slot?.ahead && id === 'feed') slot.id = id;
      const night = id === 'sleep' || (id === 'wake' && !owner.alone);
      const requested = night || id === 'feed' || id === 'bowls' || (id === 'read' && key === '狗-2' && !asleepTime);
      if (slot && (!requested || id !== slot.id || slot.token !== a.play)) {
        end(slot.token);
        slots.delete(key);
        slot = null;
      }
      // Asked onto the sofa while he sleeps there, a dog goes to its own place on the bed.
      if (!requested || (a.asked && !bed) || a.visit || a.reserved || a.guidePaused || a.guideRoute || (a.play && !slot)) continue;
      // Straight into the morning both set off from the floor: 瑪吉 goes first, so they do not meet.
      if (!slot && id === 'wake' && a.index === 1 && owner.t < 1.2) continue;
      // Asked for in the night: she waits on the floor until he has sat up for her.
      if (!slot && bed && a.askedUp && !sitting) continue;
      // He is past waiting: a later dog has its mat on the floor.
      const up = !!bed && !(owner.t > EDGE + 0.05);
      if (!slot) {
        const goal = up
          ? { point: bedPlace(bed, a.index).takeoff, owner }
          : night
          ? rendezvous(owner, a.index)
          : id === 'bowls'
            ? ahead ? aheadSpot(owner.to, a.index) : waitSpot(owner, a.index)
          : id === 'feed'
            ? owner.serve ? (owner.carry ? aheadSpot : dishSpot)(owner, a.index) : bowlFor(key)
            : {
                point: { x: owner.x + 64 * Math.sin(owner.yaw), y: owner.y - 64 * Math.cos(owner.yaw) },
                heading: owner.yaw - Math.PI / 2,
              };
        const token = { life: true, meal: id === 'feed' || id === 'bowls' }; // a spoken command may take the dog from the household scene
        const { want } = a; // a sofa request made in his sleep stays open until the dog is up
        if (!goal || !move(key, goal.point, 92, token)) continue;
        a.want = want;
        slot = { id, goal, token, age: 0, waits: up, ahead: !!ahead, aside: !!(ahead || owner.carry) && a.index === 1 };
        slots.set(key, slot);
      }
      if (ahead && !slot.ahead) {
        const goal = aheadSpot(owner.to, a.index);
        const { want } = a;
        delete slot.token.heading;
        if (move(key, goal.point, 92, slot.token)) Object.assign(slot, { goal, ahead: true, aside: a.index === 1 });
        a.want = want;
      }
      // He is past: in behind him, briskly, to be at her dish before it is down.
      if (id === 'feed' && slot.aside && !(owner.carry && Math.hypot(owner.carry.x - owner.x, owner.carry.y - owner.y) > 85)) {
        const goal = dishSpot(owner, a.index);
        const { want } = a;
        delete slot.token.heading;
        if (move(key, goal.point, 130, slot.token)) Object.assign(slot, { goal, aside: false });
        a.want = want;
      }
      if (id === 'wake' && a.index === 1 && owner.t >= MAKE_WAY && !slot.aside) {
        const goal = wakeAside(owner);
        const { want } = a;
        delete slot.token.heading;
        if (move(key, goal.point, 60, slot.token)) Object.assign(slot, { goal, aside: true });
        a.want = want;
      }
      if (a.pathIndex < a.path.length) continue;
      if (bed && slot.waits) {
        const place = bedPlace(bed, a.index);
        // He lay down while this one was still on the way: not over him.
        if (owner.t > EDGE + 0.05) {
          delete slot.token.heading;
          const goal = rendezvous(owner, a.index);
          const { want } = a;
          if (move(key, goal.point, 92, slot.token)) Object.assign(slot, { goal, waits: false });
          a.want = want;
          continue;
        }
        if (!slot.atBed) {
          delete slot.token.heading; // left over from waiting: it would fight the walk
          const { want } = a;
          slot.atBed = !!move(key, place.takeoff, 92, slot.token);
          a.want = want;
          continue;
        }
        // Square up to the jump before crouching.
        const face = Math.atan2(place.seat.y - a.item.y, place.seat.x - a.item.x);
        slot.token.heading = face;
        a.state = 'stand';
        if (Math.cos(face - (a.item.angle || 0)) < 0.995) continue;
        // One jumps at a time.
        if (agents.some((b) => b !== a && b.visit && ['crouch', 'jump'].includes(b.visit.phase))) continue;
        a.visit = beginBedVisit(place, a.item, { token: slot.token, key: 'bed:' + a.index, itemId: bed.id });
        continue;
      }
      slot.age += dt;
      slot.token.heading = slot.goal.heading;
      a.until = Infinity;
      if (id === 'sleep') {
        // On the floor beside the bed, waiting for him to settle; without a daybed, the night's sleep.
        a.state = bed || slot.age < 1.1 ? 'sit' : 'down';
      } else if (id === 'wake') {
        const greet = morningPets && owner.t >= 7.4 && owner.t < 15.5;
        a.state = slot.age < 2 || greet ? 'stand' : 'sit';
      } else if (id === 'bowls') {
        // By him, looking up at what he is doing.
        a.state = slot.age < 1.2 ? 'stand' : 'sit';
        slot.food = Object.assign(slot.food ?? {}, { x: owner.x, y: owner.y, height: 95 });
      } else if (id === 'feed') {
        const time = owner.t % 14;
        slot.time = time;
        if (followFood && Number.isFinite(owner.x) && Number.isFinite(owner.y) && Number.isFinite(owner.yaw))
          mealFocus(owner, a.index, (slot.food ??= {}));
        else slot.food = null;
        if (owner.carry) slot.food = Object.assign(slot.food ?? {}, owner.carry, { height: 100 });
        a.state = slot.age < 1.45 ? 'stand' : slot.age > 1.6 && time > 10.9 ? 'eat' : 'sit';
        // From the counter: one meal, eaten whenever each dog gets there, head down to the end.
        if (owner.serve) {
          slot.time = owner.t < 11.45 ? owner.t : 11.45 + ((owner.t - 11.45) % 2.1);
          a.state = slot.age < 1.45 ? 'stand' : owner.t > 10.9 ? 'eat' : 'sit';
        }
        if (!owner.serve && afterMeal && owner.t >= 14 && time < 2.3 && slot.food && slot.age > 3) {
          const other = agents[1 - a.index];
          const peer = other && slots.get(other.item.id);
          if (peer?.id === 'feed' && peer.token === other.play && peer.age > 3 && Number.isFinite(other.item.h))
            exchange(a, other, slot, peer);
        }
      } else {
        slot.time = owner.t;
        a.state = slot.age < 0.3 ? 'sit' : 'down';
        if (Math.hypot(a.item.x - owner.x, a.item.y - owner.y) < 105) {
          // Rest across the thighs, behind the gap between the kneecaps.
          const depth = lapReading ? 15 : 20;
          a.lapTarget = {
            x: owner.x + depth * Math.sin(owner.yaw),
            y: owner.y - depth * Math.cos(owner.yaw),
            heading: owner.yaw,
          };
        }
      }
    }
    // Does he sit up (or stay up) for a dog that was asked for?
    const stir = !!bed && agents.some((a) => a.item.visible !== false &&
      (a.visit?.bed && asked(a) || a.askedUp && !settled(a) && (!a.play || a.play.life)));
    stirred = stir ? stirred + dt : 0;
    if (stirred > 25) for (const a of agents) a.askedUp = false;   // she cannot get there: he does not sit all night
    bedWait.stir = stir && stirred <= 25;
    // Is he still to wait at the edge of the bed for one of them?
    bedWait.dogs = !!bed && agents.some((a) => a.item.visible !== false && !asked(a) && !a.askedUp &&
      (!settled(a) || a.visit.phase === 'turn'));
  }
  // 21:00 to 06:00 a dog's place is on the daybed, whether or not he is in it (owner 12/24).
  function onto(a, bed, token, asleep, seated) {
    a.visit=beginBedVisit(bedPlace(bed,a.index,seated),a.item,{token,key:'bed:'+a.index,itemId:bed.id,seated});
    if(asleep)Object.assign(a.visit,{phase:'sleep',age:10});
  }
  // A page opened at night shows them asleep from the first picture: no walk, no jump.
  function tuckIn(bed, free, owner) {
    const seated=atBed(owner,bed);
    for (const a of agents) {
      const spot=bed&&a.item.visible!==false&&free(bedPlace(bed,a.index).takeoff);
      if (!spot) continue;
      Object.assign(a.item,{x:spot.x,y:spot.y});
      a.state = 'down';
      onto(a,bed,{life:true},true,seated);
    }
  }
  // A dog that was up in the night walks back and jumps to her place.
  function home(owner, bed) {
    // Morning, his own bedtime and feeding take over from a walk that is still under way.
    // While he lies there or is getting up, nobody jumps to the places behind him: that is over him.
    const seated=atBed(owner,bed);
    const off=!bed||['sleep','wake','feed'].includes(owner?.id);
    for (const a of agents) {
      if (off) {
        if (a.homing && a.play === a.homing) end(a.homing);
        a.homing = null;
        continue;
      }
      if(seated&&a.visit?.bed&&!a.visit.seated)a.visit.leaving=true;
      const walking=a.homing&&a.play===a.homing;
      if(!walking)a.homing=null;
      if (a.visit || a.reserved || a.asked || a.guidePaused || a.guideRoute || a.chase || slots.has(a.item.id) ||
        a.item.visible === false || (a.play && !walking) || a.pathIndex < a.path.length) continue;
      const place=bedPlace(bed,a.index,seated);
      if (!walking) {
        const token={life:true};
        if(move(a.item.id,place.takeoff,80,token))a.homing=token;
        continue;
      }
      delete a.homing.heading;
      if(agents.some(b=>b!==a&&b.visit&&['crouch','jump'].includes(b.visit.phase)))continue;
      a.item.angle=Math.atan2(place.seat.y-a.item.y,place.seat.x-a.item.x);
      end(a.homing); // arrived: no longer on a command
      onto(a,bed,{life:true},false,seated);
      a.homing = null;
    }
  }
  function pose(a, p, dt) {
    const task = slots.get(a.item.id);
    p.mealBite = bites && task?.id === 'feed' && p.state === 'eat' && Number.isFinite(task.time)
      ? (task.bite ??= {}) : null;
    if (p.mealBite) biteTarget(task.time, a.index, p.mealBite);
    // The oval dishes stand 10 cm lower than his old bowls: the head goes down to the food.
    if (p.mealBite && task.goal.low) p.mealBite.drop += task.goal.low;
    if (task?.food && (p.state === 'stand' || p.state === 'sit')) p.focus = task.food;
    if (task?.id === 'sleep' && task.age > 0 && !task.waits && !a.visit?.bed) {
      p.elevation = 4 * smooth(task.age / 0.7);
      if (task.age > 1.3) p.sofa = 'sleep';
    }
    const stand = task?.id === 'wake' && task.goal.stand;
    if (stand && task.age > 0) task.from = stand;
    if (task?.from) {
      // Eased in on arrival, and out again when she makes way.
      task.shift = Math.max(0, Math.min(1, (task.shift || 0) + ((stand ? 1 : -1) * dt) / 0.6));
      const k = smooth(task.shift);
      p.x += (task.from.x - p.x) * k;
      p.y += (task.from.y - p.y) * k;
    }
    if (task?.id === 'wake' && task.age > 0) {
      p.excitement = Math.max(p.excitement, 0.85);
      p.focus = task.goal.owner;
    }
    const target = a.lapTarget;
    if (!target) return;
    const slot = slots.get(a.item.id);
    a.lap = Math.max(0, Math.min(1, (a.lap || 0) + ((slot?.id === 'read' ? 1 : -1) * dt) / 0.72));
    const k = smooth(a.lap);
    p.x += (target.x - p.x) * k;
    p.y += (target.y - p.y) * k;
    p.elevation = 56 * k + 17 * Math.sin(Math.PI * k);
    p.heading += Math.atan2(Math.sin(target.heading - p.heading), Math.cos(target.heading - p.heading)) * k;
    p.airborne = k > 0 && k < 1;
    if (pageTurns && slot?.id === 'read' && k === 1) {
      const { listen, turn } = reading(slot.time);
      if (lapReading) {
        // The old gaze crossed the spine and saturated the neck yaw. Keep
        // the nose aligned with the outer edge, only raising the chin.
        const c = Math.cos(target.heading),
          s = Math.sin(target.heading);
        p.focus = {
          x: p.x + 16 * c + 3 * s,
          y: p.y + 16 * s - 3 * c,
          height: listen > 0 ? 84 + 17 * listen : undefined,
        };
      } else if (listen > 0) {
        const side = 13 * Math.cos(Math.PI * turn);
        p.focus = {
          x: p.x + side * Math.cos(target.heading) + 11 * Math.sin(target.heading),
          y: p.y + side * Math.sin(target.heading) - 11 * Math.cos(target.heading),
          height: 73 + 28 * listen,
        };
        p.excitement = Math.max(p.excitement, 0.55 * listen);
      }
    }
    if (k === 0) a.lapTarget = null;
  }
  return { step, pose, tuckIn, home };
}
