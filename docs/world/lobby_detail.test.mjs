import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {CORE} from '../building_core.js';
import {createJourney} from './journey.js';
import {GATE_APPROACH} from './journey_core_route.js';
import {lobbyLayout,lobbyLayer,LOBBY} from './layers/lobby.js';
import {landingLayout,LIFT_FRAME} from './layers/landing.js';
import {courtyardLayout,courtyardLayer,COURT} from './layers/courtyard.js';
import {gateLayout,gateLayer,GATE} from './layers/gate.js';
import {footprint,clearance} from './layers/detail_kit.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);

const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const model=read('../model.json'),units=read('../floor4_units.json');
const floor=CORE.floorHeights[0],grade=CORE.entrance.grade;
// Anything lower than STEP above the walking surface (flush paving, inlays) is stepped over.
const WALK_CLEAR=30,HEAD=190,STEP=10;

// 1F journey path (lift access): every waypoint with its height, densified.
function journeyPath(access){
  const j=createJourney({route:{p:[[0,0],[10,0]],total:10},access,toScene:(x,y,z)=>[x,y,z],toWorld:(x,y,z)=>[x,y,z],ground:()=>0});
  const pts=[];
  for(const s of j.segments)for(let i=0;i<s.points.length;i++){
    const a=s.points[i];if(a[1]>floor+1||a[1]<grade-1)continue;
    pts.push(a);
    const b=s.points[i+1];
    if(b&&b[1]<=floor+1&&b[1]>=grade-1){
      const n=Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/5);
      for(let k=1;k<n;k++)pts.push(a.map((v,m)=>v+(b[m]-v)*k/n));
    }
  }
  return pts;
}
const asItem=b=>({c:b.lo.map((v,i)=>(v+b.hi[i])/2),s:b.hi.map((v,i)=>v-b.lo[i]),yaw:0});
const lo=it=>it.c[1]-it.s[1]/2,hi=it=>it.c[1]+it.s[1]/2;
function blockers(items,pts,radius=WALK_CLEAR){
  const bad=[];
  for(const it of items){
    const poly=footprint(it),near=pts.filter(p=>p[1]+HEAD>lo(it)&&p[1]+STEP<hi(it));
    if(!near.length)continue;
    const d=clearance(it,near.map(p=>[p[0],p[2]]));
    if(d<radius)bad.push({finish:it.finish,at:it.c.map(Math.round),d:Math.round(d)});
  }
  return bad;
}

test('courtyard route constants match the journey waypoints',()=>{
  const pts=createJourney({route:{p:[[0,0],[10,0]],total:10},toScene:(x,y,z)=>[x,y,z],toWorld:(x,y,z)=>[x,y,z],ground:()=>0})
    .segments.filter(s=>s.type==='courtyard'||s.type==='management').flatMap(s=>s.points.map(p=>[p[0],p[2]]));
  // The stretch between the gate and the courtyard bend (450,-850) is replaced by GATE_APPROACH (through the gate opening, clear of the gate wall and open leaf).
  const bend=COURT.route.findIndex(p=>p[0]===450&&p[1]===-850);
  for(const r of COURT.route.slice(0,bend>=0?bend+1:undefined))assert.ok(pts.some(p=>Math.hypot(p[0]-r[0],p[1]-r[1])<1),'route point '+r);
  for(const r of GATE_APPROACH)assert.ok(pts.some(p=>Math.hypot(p[0]-r[0],p[1]-r[1])<1),'gate approach '+r);
});

for(const access of ['lift','stairs'])test('1F detail never sits on the walking path ('+access+')',()=>{
  const pts=journeyPath(access);
  assert.ok(pts.length>40);
  const lobby=lobbyLayout().boxes.map(b=>({...asItem(b),finish:b.finish}));
  const landing=landingLayout(model.buildingCore,units).boxes.filter(b=>b.lo[1]<floor+300&&b.hi[1]>floor-20)
    .filter(b=>b.lo[0]>=1140&&b.lo[0]<1160&&b.hi[1]<floor+260).map(b=>({...asItem(b),finish:b.finish}));
  const court=courtyardLayout(),gate=gateLayout();
  const bad=blockers([...lobby,...landing,...court.items,...gate.items],pts);
  assert.deepEqual(bad,[]);
  for(const p of court.posts)assert.ok(p.length===3);
});

test('named waypoints stay clear of the new fittings',()=>{
  const names=['lift1F','stair1F','courtyard','frontGate'];
  const lobby=lobbyLayout().boxes.map(b=>({...asItem(b),finish:b.finish}));
  const all=[...lobby,...courtyardLayout().items,...gateLayout().items];
  // The greeting stop and approach must be clear of all furniture.
  for(const n of [...names,'guardroom']){
    const w=(n==='guardroom'?[235,grade,-1140]:{
      lift1F:[1080,floor,342],stair1F:[1000,floor,212],courtyard:[450,grade,-850],frontGate:[-94,grade,-1115]}[n]);
    const bad=blockers(all,[w],WALK_CLEAR);
    assert.deepEqual(bad,[],n);
  }
});

test('data tables: positive dimensions and no address or street-number text',()=>{
  for(const b of lobbyLayout().boxes)assert.ok(b.lo.every((v,i)=>v<b.hi[i]));
  for(const it of [...courtyardLayout().items,...gateLayout().items])assert.ok(it.s.every(v=>v>0)&&it.c.every(Number.isFinite));
  const text=JSON.stringify([LOBBY.labels,GATE,COURT]);
  assert.ok(!/\d+\s*[號巷弄路街]/.test(text));
  assert.deepEqual(Object.values(LOBBY.labels),['公佈欄']);
});

test('lift frame is stone, leaves the opening and indicator free, and sits on 1F only',()=>{
  const {boxes}=landingLayout(model.buildingCore,units);
  const stone=boxes.filter(b=>b.finish==='stone');
  assert.equal(stone.length,6);
  for(const b of stone){
    assert.equal(b.lo[1]>=floor,true);assert.ok(b.hi[1]<=floor+LIFT_FRAME.band[1]);
    const inOpening=b.lo[2]<LIFT_FRAME.doorZ[1]&&b.hi[2]>LIFT_FRAME.doorZ[0]&&b.hi[1]>floor+LIFT_FRAME.sill+.01&&b.lo[1]<floor+210;
    assert.equal(inOpening,false);
    const clashIndicator=b.lo[0]<1155&&b.hi[0]>1151&&b.lo[1]<floor+235&&b.hi[1]>floor+213&&b.lo[2]<358&&b.hi[2]>326;
    assert.equal(clashIndicator,false);
  }
});

test('courtyard follows the window photos: S-shaped mosaic plaza, diamond panels, beds, rocks, cordyline, stepping stones',()=>{
  const {items,blobs,posts}=courtyardLayout(),n=f=>items.filter(i=>i.finish===f).length;
  const inPoly=(p,poly)=>{let h=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])h=!h;}return h;};
  // Every courtyard walking point (lobby steps to the gate) lies on the plaza.
  const pts=journeyPath('lift').filter(p=>Math.abs(p[1]-grade)<1&&p[0]>-90&&p[2]<-495);
  assert.ok(pts.length>20);
  for(const p of pts)assert.ok(inPoly([p[0],p[2]],COURT.plaza),'on plaza '+p.map(Math.round));
  for(const [x,z,side] of COURT.panels)for(const c of [[x-side/2,z-side/2],[x+side/2,z-side/2],[x+side/2,z+side/2],[x-side/2,z+side/2]])
    assert.ok(inPoly(c,COURT.plaza),'panel inside plaza '+c);
  assert.ok(n('panelEdge')===COURT.panels.length*4&&n('edging')>=15);
  assert.ok(n('stone')>=20,'stepping stones');
  assert.ok(blobs.filter(b=>b.finish==='rock').length>=8&&blobs.filter(b=>b.finish==='cordyline').length>=20);
  assert.ok(n('lamp')>=6&&posts.length===0);
  // No planting, rock or stone on or next to the walking line.
  for(const b of blobs){const d=Math.min(...pts.map(p=>Math.hypot(p[0]-b.c[0],p[2]-b.c[2])));assert.ok(d>=40,'plant clear of path '+b.c.map(Math.round));}
  // Nothing in the courtyard rises above the guard-room roof except the lobby wall lamps.
  assert.ok(items.every(i=>hi(i)<grade+300||i.c[2]>-360));
});

test('gate has intercom, gate lights and a yellow box junction on the lane',()=>{
  const {items}=gateLayout();
  assert.ok(items.some(i=>i.finish==='screen'&&i.c[0]<GATE.x-GATE.postSize/2));
  assert.equal(items.filter(i=>i.finish==='lamp'&&lo(i)>=grade+GATE.postHigh).length,2);
  const paint=items.filter(i=>i.finish==='paint');
  assert.ok(paint.length>=40&&paint.every(i=>i.c[0]<-300&&i.c[0]>-900&&i.s[1]<3),'box junction on the lane, flat');
});

test('guard house sits at the north end of the gate, clear of the walk, glazed and awninged toward the courtyard',async()=>{
  const {GUARDHOUSE:G,guardhouseLayout,awningTriangles}=await import('./layers/guardhouse.js');
  const {items}=guardhouseLayout();
  assert.ok(G.z1<GATE.posts[0]&&G.x0>=0,'north of the gate posts');
  const pts=journeyPath('lift').filter(p=>Math.abs(p[1]-grade)<1);
  for(const p of pts)assert.ok(!(p[0]>G.x0-40&&p[0]<G.x1+40&&p[2]>G.z0-40&&p[2]<G.z1+140),'walk clear '+p.map(Math.round));
  assert.ok(items.some(i=>i.finish==='glass'&&i.c[2]>G.z1-12));
  const tris=awningTriangles();assert.ok(tris.length>50);
  assert.ok(tris.every(t=>t.p.every(v=>v[2]>=G.z1-1&&v[2]<=G.z1+G.awning.profile.at(-1)[0]+2)),'awning on the courtyard side');
  assert.ok(items.filter(i=>i.finish==='coping').length>=4,'parapet coping');
});

t3('1F detail adds fewer than 40 draw calls and disposes cleanly',()=>{
  const transform={planToWorld:()=>[0,0],altitude:0,gradeCm:grade};
  const ctx={THREE:T,transform};
  const court=courtyardLayer(),gate=gateLayer();
  const cg=court.build(ctx),gg=gate.build(ctx);
  const calls=cg.children.length+gg.children.length+4/*lobby finishes*/+1/*notice*/+1/*lift frame*/;
  assert.ok(calls<40,'draw calls '+calls);
  assert.ok(cg.children.every(m=>(m.isInstancedMesh&&m.instanceColor)||/^courtyard (plaza|panels|beds)$/.test(m.name)));
  court.dispose(cg);gate.dispose(gg);
  const lobby=lobbyLayer(),lg=lobby.build(ctx);
  for(const key of new Set(lobbyLayout().boxes.map(b=>b.finish))){
    assert.ok(lg.getObjectByName('lobby '+key),key+' missing from rendered lobby');
  }
  assert.ok(!lg.children.some(o=>o.name==='lobby glass'));
  lobby.dispose(lg);
});

test('1F mail doors fit inside the case, below the shelf, with clearance between rows',()=>{
  const doors=lobbyLayout().boxes.filter(b=>['mail','mail2'].includes(b.finish));
  assert.equal(doors.length,25);
  for(const {lo,hi} of doors){
    assert.ok(lo[1]>floor+107&&hi[1]<floor+200&&lo[2]>395&&hi[2]<482);
    assert.equal(lo[0],959);
    assert.equal(hi[0],962);
  }
  for(const [i,a] of doors.entries())for(const b of doors.slice(i+1))
    assert.ok([1,2].some(k=>a.hi[k]<b.lo[k]||b.hi[k]<a.lo[k]));
});

test('1F north portal has a lit canopy and a clear 140 × 230 opening',()=>{
  const {doorX0,doorX1,north}=CORE.entrance;
  const {boxes}=lobbyLayout();
  assert.equal(doorX1-doorX0,140);
  assert.equal(boxes.filter(b=>b.finish==='lamp'&&b.hi[2]<north&&b.lo[0]>doorX0).length,2);
  assert.ok(boxes.some(b=>b.lo[2]<=north-110&&b.hi[2]>=north&&b.lo[0]<doorX0&&b.hi[0]>doorX1));
  assert.ok(!boxes.some(b=>b.lo[2]<north+2&&b.hi[2]>north-2&&b.lo[0]<doorX1&&b.hi[0]>doorX0&&b.lo[1]<floor+230&&b.hi[1]>floor+1));
});

test('curved garden stones keep the same pitch across the bends',()=>{
  const {pitch,wid,len}=COURT.pathStone;
  const stones=courtyardLayout().items.filter(i=>i.finish==='stone'&&i.s[0]===wid&&i.s[2]===len);
  assert.ok(stones.length>15);
  for(let i=1;i<stones.length;i++){
    const a=stones[i-1].c,b=stones[i].c;
    assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[2]-b[2])-pitch)<3);
  }
});

test('no stone facing lies in the same plane as the lower-floor wall face behind it (blocky patches)',()=>{
  const source=readFileSync(new URL('./layers/lobby.js',import.meta.url),'utf8');
  const stones=source.match(/trim\('stone',[^;]*north\+8\);/g)??[];
  assert.deepEqual(stones,[]);
  assert.match(source,/const facing=north\+8\.[1-4];/);
});
