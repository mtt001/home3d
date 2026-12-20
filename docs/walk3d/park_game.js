export {prepareBite} from './fetch_bite.js';
// The last 20 m after the bridge follow the mapped lakeside footway.
export function meadowRoute(world,route){
  const [x,z]=route.p.at(-1);
  const road=world.roads.find(r=>r.k==='footway'&&!r.br&&r.p.at(-1)[0]===x&&r.p.at(-1)[1]===z);
  if(!road||road.p.length<5)return route;
  return {...route,meadow:true,p:[...route.p,...road.p.slice(-5,-1).reverse()]};
}

const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export const BALL_RADIUS=.055;
export const PLAY_SECONDS=16;
// Seconds since release. Two progressively shorter flights, then rolling
// resistance brings the ball to the original pickup mark before the dog.
export function fetchFlight(elapsed){
  const t=Math.max(0,elapsed),g=9.81;
  if(t<1.06){
    const u=t/1.06;
    return {toss:.79*u,lift:(1-u)*(.92+.5*g*t*1.06)};
  }
  const bounce=t-1.06;
  if(bounce<.4)return {toss:.79+.14*bounce/.4,lift:.5*g*bounce*(.4-bounce)};
  const skip=bounce-.4;
  if(skip<.16)return {toss:.93+.035*skip/.16,lift:.5*g*skip*(.16-skip)};
  const roll=Math.min(1,(skip-.16)/.32);
  return {toss:1-.035*(1-roll)**2,lift:0};
}
export function parkBeat(seconds){
  const round=seconds<8?0:1,t=seconds-round*8;
  const out=smooth((t-1.9)/1.85),back=smooth((t-4.35)/2.1);
  const {toss,lift}=fetchFlight(t-1.65);
  const reach=out-back;
  const sniff=t<1.5,collect=t>=3.75&&t<4.35;
  return {round,t,sniff,collect,reach,toss,
    label:sniff?'嗅聞草地・Sniff':t<4.35?'追球・Fetch':'叼球回來・Bring back',
    lift,
    dip:smooth((t-3.58)/.36)*(1-smooth((t-4.05)/.36)),
    jaw:smooth((t-3.49)/.29)*(1-.42*smooth((t-3.94)/.15))*(1-smooth((t-6.45)/.35)),
    carry:smooth((t-3.95)/.09)*(1-smooth((t-6.45)/.55)),
    size:smooth((t-1.42)/.23)*(1-smooth((t-7.1)/.4))};
}
export function parkDog(p,k,beat){
  const side=k?-1:1,active=k===beat.round;
  const sniff=active?smooth(beat.t/.65)*(1-smooth((beat.t-1.25)/.65)):0;
  const reach=active?beat.reach:0;
  const x=p.x+side*(.68+.57*sniff+2.13*reach);
  const z=p.z+.67+2.95*reach+.16*sniff;
  // Turn inward after pickup, hold the heading through release, then reset.
  const turn=active?smooth((beat.t-4.19)/.66)-smooth((beat.t-7.02)/.98):0;
  const angle=Math.atan2(2.13,2.95)-Math.PI*turn;
  return {x,z,dx:side*Math.sin(angle),dz:Math.cos(angle)};
}
// Rig units are cm. Anchor just below the muzzle, including head tilt and bob.
export function carryPoint(dog,out){
  const head=dog.getObjectByName('head');
  return head?head.localToWorld(out.set(14,-4.2,0)):dog.localToWorld(out.set(32,29,0));
}
export function returnStep(distance,dt,speed){
  return Math.max(0,distance-Math.min(.12,dt)*speed*1.3);
}

// Share the transition from the raised path to the grass for paws and ball.
export function playFloor(x,z,center,floorAt,ground){
  const edge=smooth((Math.abs(x-center)-1.25)/.8);
  return floorAt(x,z)*(1-edge)+(ground(x,z)+.024)*edge;
}
