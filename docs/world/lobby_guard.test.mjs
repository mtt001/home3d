import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {CORE} from '../building_core.js';
import {createJourney} from './journey.js';
import {lobbyLayout} from './layers/lobby.js';
import {lobbyGuardLayer,createGuardBrain,GUARD} from './layers/lobby_guard.js';
import {DUSK,resetDusk,lampRegistry} from './layers/dusk.js';
import {World} from './world.js';
const T=process.env.HOME3D_THREE_MODULE?await import(pathToFileURL(process.env.HOME3D_THREE_MODULE).href):null;
const t3=(name,fn)=>test(name,{skip:!T&&'Set HOME3D_THREE_MODULE to a Three.js module path'},fn);
const grade=CORE.entrance.grade;
const transform={altitude:0,gradeCm:grade,planToWorld:(x,z)=>[x/100,z/100],anchor:[0,0]};
const run=(brain,seconds,owner,dt=1/60)=>{let pitchMin=9,pitchMax=-9;for(let t=0;t<seconds;t+=dt){const s=brain.step(dt,owner);pitchMin=Math.min(pitchMin,s.pitch);pitchMax=Math.max(pitchMax,s.pitch);}return {pitchMin,pitchMax};};

test('guard constants sit inside the 管理室 footprint and clear of the journey',()=>{
  const [[x0,x1],[z0,z1]]=GUARD.footprint;
  assert.ok(x0>=10&&x1<=300&&z0>=-1610&&z1<=-1360,'inside the office plan footprint');
  assert.ok(GUARD.hips[0]>=x0&&GUARD.hips[0]<=x1&&GUARD.hips[2]>=z0&&GUARD.hips[2]<=z1);
  assert.ok(GUARD.lamp[0]<=184&&GUARD.lamp[1]>=-1410&&GUARD.lamp[1]<=-1378,'lamp on the counter top');
  const j=createJourney({route:{p:[[0,0],[10,0]],total:10},access:'lift',toScene:(x,y,z)=>[x,y,z],toWorld:(x,y,z)=>[x,y,z],ground:()=>0});
  const pts=[];
  for(const s of j.segments)for(let i=0;i<s.points.length-1;i++){
    const a=s.points[i],b=s.points[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/5));
    for(let k=0;k<=n;k++)pts.push([a[0]+(b[0]-a[0])*k/n,a[2]+(b[2]-a[2])*k/n]);
  }
  const d=Math.min(...pts.map(p=>Math.hypot(Math.max(x0-p[0],0,p[0]-x1),Math.max(z0-p[1],0,p[1]-z1))));
  assert.ok(d>=30,'guard never within 30 cm of any walking path point, got '+d);
  // The guard sits on the chair behind the south-facing window.
  assert.ok(lobbyLayout().boxes.some(b=>b.finish==='fabric'&&b.lo[0]<=GUARD.hips[0]&&b.hi[0]>=GUARD.hips[0]-12&&b.lo[2]<=GUARD.hips[2]&&b.hi[2]>=GUARD.hips[2]));
});

test('nod triggers within 3 m of the window, outbound and return, and not otherwise',()=>{
  const brain=createGuardBrain(),w=GUARD.window;
  run(brain,12,[w[0]+500,w[1]]);assert.equal(brain.state.nods,0,'far away: no nod');
  run(brain,5,[w[0]+320,w[1]]);assert.equal(brain.state.nods,0,'just outside 3 m: no nod');
  run(brain,.2,null);assert.equal(brain.state.nods,0,'no owner: no nod');
  const near=run(brain,.3,[w[0]+250,w[1]]);assert.equal(brain.state.nods,1,'within 3 m: nod');
  const dip=run(brain,2,[w[0]+250,w[1]]);assert.equal(brain.state.nods,1,'standing near does not repeat');
  assert.ok(near.pitchMax>-9);
  run(brain,1,[w[0]+600,w[1]]);                       // leave
  run(brain,.3,[w[0]+250,w[1]]);assert.equal(brain.state.nods,2,'return pass nods again');
  // The nod really moves the head: pitch dips by > .15 rad during a pass.
  const b2=createGuardBrain();run(b2,12,[w[0]+600,w[1]]);
  const idle=run(createGuardBrain(),1.6,[w[0]+600,w[1]]);
  const pass=run(b2,GUARD.nodSeconds+.1,[w[0]+250,w[1]]);
  assert.ok(pass.pitchMax-pass.pitchMin>.15&&b2.state.nods===1);
  assert.ok(idle.pitchMax-idle.pitchMin<.12);
});

test('idle: breathing and glances are periodic without an owner',()=>{
  const b=createGuardBrain(),seen=new Set();
  for(let t=0;t<20;t+=1/30){const s=b.step(1/30,null);seen.add(Math.round(s.pitch*10));}
  assert.ok(seen.size>=3,'pitch glances between monitor and window');
});

t3('guard is at most 4 draw calls, inside the office, hidden off the ground floor',()=>{
  const layer=lobbyGuardLayer({}),ctx={THREE:T,transform};
  const g=layer.build(ctx);let draws=0;g.traverse(o=>{if(o.isMesh||o.isInstancedMesh||o.isPoints)draws++;});
  assert.ok(draws>=1&&draws<=4,'draw calls '+draws);
  const {body,head,shade}=g.userData.parts;
  const box=new T.Box3();
  g.updateMatrixWorld(true);for(const m of [body,head])box.expandByObject(m);
  // world metres = plan cm / 100 (altitude 0); body/head only (the lamp stands on the counter).
  const [[fx0,fx1],[fz0,fz1]]=GUARD.footprint;
  assert.ok(box.min.x*100>=fx0-1&&box.max.x*100<=fx1+1&&box.min.z*100>=fz0-1&&box.max.z*100<=fz1+1,'inside 管理室 '+JSON.stringify(box));
  assert.equal(layer.region(ctx)[0].bounds.length,4);
  // Hidden when the viewer is on an upper floor, shown on the ground floor.
  g.userData.animate(.016,{owner:[450,grade,-850]});assert.equal(g.visible,true);
  g.userData.animate(.016,{owner:[450,grade+900,-850]});assert.equal(g.visible,false);
  layer.dispose(g,ctx);
});

test('guard animation costs under 0.05 ms per frame', {
  skip: !T ? 'Set HOME3D_THREE_MODULE to a Three.js module path' :
    process.env.HOME3D_TIMING !== '1' && 'Set HOME3D_TIMING=1 and run serially'
}, ()=>{
  const layer=lobbyGuardLayer({}),ctx={THREE:T,transform},g=layer.build(ctx);
  const st={owner:[450,grade,-850]};
  for(let i=0;i<500;i++)g.userData.animate(.016,st);
  // Best of five batches: a load spike on a shared host only slows some of them.
  const N=2000;let per=Infinity;
  for(let b=0;b<5&&per>=.05;b++){
    const t0=performance.now();
    for(let i=0;i<N;i++){st.owner[0]=450-(i%600);g.userData.animate(.016,st);}
    per=Math.min(per,(performance.now()-t0)/N);
  }
  assert.ok(per<.05,'ms per frame '+per);
  layer.dispose(g,ctx);
});

t3('desk lamp follows DUSK and registers a floor pool; dispose unregisters',()=>{
  resetDusk();
  const layer=lobbyGuardLayer({}),ctx={THREE:T,transform};
  const g=layer.build(ctx),shade=g.userData.parts.shade,m=shade.material;
  shade.onBeforeRender();const morning=m.emissiveIntensity;assert.equal(morning,0);
  DUSK.value=1;shade.onBeforeRender();assert.ok(m.emissiveIntensity>1.5,'lamp on at dusk');
  DUSK.value=.5;shade.onBeforeRender();assert.ok(m.emissiveIntensity>0&&m.emissiveIntensity<2.4);
  resetDusk();shade.onBeforeRender();assert.equal(m.emissiveIntensity,0);
  assert.equal(lampRegistry(ctx).sources.size,1);
  layer.dispose(g,ctx);assert.equal(lampRegistry(ctx).sources.size,0);
});

test('layer is registered after the lobby in world.js',async()=>{
  const {readFileSync}=await import('node:fs');
  const src=readFileSync(new URL('./world.js',import.meta.url),'utf8');
  assert.ok(src.indexOf('lobbyLayer({scene')<src.indexOf('lobbyGuardLayer('));
});

test('line of sight from the path point nearest the window to the guard head is not blocked by the monitor',()=>{
  const j=createJourney({route:{p:[[0,0],[10,0]],total:10},access:'lift',toScene:(x,y,z)=>[x,y,z],toWorld:(x,y,z)=>[x,y,z],ground:()=>0});
  const pts=[];
  for(const s of j.segments)for(let i=0;i<s.points.length-1;i++){
    const a=s.points[i],b=s.points[i+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[2]-a[2])/5));
    for(let k=0;k<=n;k++)pts.push([a[0]+(b[0]-a[0])*k/n,a[2]+(b[2]-a[2])*k/n]);
  }
  const w=GUARD.window,sorted=pts.filter(p=>p[1]>w[1]).sort((p,q)=>Math.hypot(p[0]-w[0],p[1]-w[1])-Math.hypot(q[0]-w[0],q[1]-w[1]));
  const m=lobbyLayout().boxes.find(b=>b.finish==='screen'&&b.lo[2]<-1360);
  assert.ok(m,'monitor box found');
  const blocked=(near,eyeH)=>{
    const eye=[near[0],grade+eyeH,near[1]],head=[GUARD.hips[0],grade+GUARD.hips[1]+GUARD.neck+10,GUARD.hips[2]];
    let t0=0,t1=1;
    for(let a=0;a<3;a++){
      const d=head[a]-eye[a];
      if(Math.abs(d)<1e-9){if(eye[a]<m.lo[a]||eye[a]>m.hi[a])t0=2;continue;}
      let u=(m.lo[a]-eye[a])/d,v=(m.hi[a]-eye[a])/d;if(u>v)[u,v]=[v,u];
      t0=Math.max(t0,u);t1=Math.min(t1,v);
    }
    return t0<=t1;
  };
  const near=sorted[0];
  for(const h of [115,130,160])assert.ok(!blocked(near,h),'monitor hides the head from '+near.map(Math.round)+' at eye '+h);
  // and from every path point within 3 m of the window, at a low and a normal eye height
  for(const p of sorted.filter(p=>Math.hypot(p[0]-w[0],p[1]-w[1])<300))for(const h of [125,160])assert.ok(!blocked(p,h),'blocked from '+p.map(Math.round)+' eye '+h);
});
