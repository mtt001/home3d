import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createKerb,KEEP} from './journey_kerb.js';
import {createJourney} from './journey.js';
import {prepareJourneyRoutes,withSidewalkPath} from './journey_route.js';
import {routeCrossings} from './journey_crossings.js';

const world=JSON.parse(readFileSync(new URL('../walk3d/world.json',import.meta.url)));
const ROADS=new Set(['primary','secondary','tertiary','residential','service','unclassified','trunk']);
const gap=(x,z,a,b)=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
};
const roads=world.roads.filter(r=>!r.br&&ROADS.has(r.k)).flatMap(r=>r.p.slice(1).map((b,i)=>[r.p[i],b,r.w/2]));
const walks=world.sidewalks.flatMap(s=>s.spans.map(([i])=>[s.p[i],s.p[i+1],s.w/2]));
// The test's own measure of how far into a carriageway a point is (0: on a pavement or off the road).
function inRoad(x,z,near){
  let deep=0;
  for(const [a,b,half] of near.roads)deep=Math.max(deep,half-gap(x,z,a,b));
  return deep&&near.walks.some(([a,b,half])=>gap(x,z,a,b)<=half)?0:deep;
}
const around=(x,z,list)=>list.filter(([a,b,half])=>gap(x,z,a,b)<half+12);

const STEP=1;   // metres of path between places
for(const [id,prepared] of prepareJourneyRoutes(world).entries())
  test(`route ${id}: sniffing forced everywhere never takes a walker off the pavement, crossings excepted`,()=>{
    // the path the page walks: the sidewalk path, its ends joined along the gate
    const route=withSidewalkPath(prepared,id,{sidewalkPath:()=>prepared.p.map(([x,z])=>[x,0,z])});
    const journey=createJourney({route,toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0,
      crossings:routeCrossings(route,world)});
    const leg=journey.segments.find(s=>s.type==='outdoor-route');
    const path=leg.points.map(p=>[p[0]/100,p[2]/100]),lengths=leg.lengths.map(d=>d/100);
    const guard=createKerb(world).along(path,lengths);
    let places=0,tried=0,pulled=0,wouldStray=0,onPavement=0;
    for(let at=0;at<=lengths.at(-1);at+=STEP){
      const [x,z]=guard.pointAt(at),near={roads:around(x,z,roads),walks:around(x,z,walks)};
      // the path's own reach into the road around here (a crossing, or a lane without a pavement)
      let own=0;
      for(let d=Math.max(0,at-7.5);d<=Math.min(lengths.at(-1),at+7.5);d+=.05)own=Math.max(own,inRoad(...guard.pointAt(d),near));
      places++;if(!own)onPavement++;
      // a sniff at every bearing, out to the farthest a dog is ever sent (150 cm reach + 80 ahead + 110 aside), and beyond
      for(let turn=0;turn<12;turn++)for(const r of [.75,1.5,3,4.5]){
        const a=turn*Math.PI/6,want=[x+Math.cos(a)*r,z+Math.sin(a)*r];tried++;
        const to=guard.keep(want[0],want[1],at,false,true);
        if(inRoad(...want,near)>own+.05)wouldStray++;
        if(to[0]!==want[0]||to[1]!==want[1])pulled++;
        const got=inRoad(...to,near);
        assert.ok(got<=own+.05,`at ${at} m: ${got.toFixed(2)} m into the road, path reaches ${own.toFixed(2)}`);
      }
    }
    assert.ok(places>500&&onPavement>places*.3,`${onPavement}/${places} places are pavement`);
    assert.ok(wouldStray>100,'unguarded sniffs would have stepped into the road');
    assert.ok(pulled<tried*.7,`${pulled}/${tried} pulled: the dogs keep their freedom on the pavement side`);
  });

const flat={roads:[{k:'residential',w:6,p:[[-50,0],[50,0]]}],sidewalks:[{w:2,p:[[-50,4],[50,4]],spans:[[0]]}]};
test('a sniff across the kerb stops at the kerb; on a zebra the party goes where the path goes',()=>{
  const walk=createKerb(flat).along([[0,4],[20,4],[20,-4]],[0,20,28]);
  const [x,z]=walk.keep(10,1,10);   // wants to be 2 m into the road
  assert.equal(x,10);assert.ok(z>=3-1e-9&&z<3.2,`stopped at ${z}`);
  assert.deepEqual(walk.keep(10,4.8,10),[10,4.8]);
  assert.deepEqual(walk.keep(20,0,24),[20,0]);             // crossing on foot
  const waiting=walk.keep(20,0,20,true);                  // red light: nobody goes farther out than he stands
  assert.ok(waiting[1]>=3-1e-9,`held at the kerb, got ${waiting}`);
  assert.ok(KEEP>.1);
});

test('the player moves the dogs with the guard’s step, and applies it to him after the props',()=>{
  const src=readFileSync(new URL('./journey_player.js',import.meta.url),'utf8');
  assert.match(src,/kerbOf\(journey\.segments\[s\.segment\]\)\.step\(\{prev:previousDogs\[i\]/);
  assert.ok(src.indexOf('stayIn(s.position,s,false)')>src.indexOf('avoid.step('));
  assert.ok(!src.includes('stayIn(next'),'no jump into place after the easing');
});
