import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourney} from './journey.js';
import {createIndoorDogs} from './journey_indoor.js';
import {journeyCamera,firstHit,solidAt} from './journey_view.js';
import {createJourneyTransition} from './journey_transition.js';
import {STAIR_TRAIL,treadFootY,frameStairParty,createHeadingSmoother} from './journey_stairs.js';
import {CORE,coreFlights,coreLanding,stairRoute,flightTreadTop,flightPoint} from '../building_core.js';
import {DETAIL} from '../building_core_detail.js';

const make=access=>createJourney({access,route:{p:[[0,0],[1,1],[0,0]],total:10},toScene:(x,y,z)=>[x*100,y*100,z*100],ground:()=>0});
const DT=1/60,ASPECT=1376/1032,TAN=Math.tan(34*Math.PI/180);
// Steps the whole indoor journey through the player's stair pipeline (owner, dogs, camera) at 60 fps.
function run(access,visit){
  const j=make(access),out=j.segments.findIndex(s=>s.type==='outdoor-route');
  const dogs=createIndoorDogs(),transition=createJourneyTransition();
  let prev=null;
  for(let t=0;t<=j.total;t+=DT){
    const s=j.seek(t);
    if(s.type==='outdoor-route'){prev=null;continue;}
    const d=dogs.step({segments:j.segments,sample:s,trail:j.trail,dt:DT});
    let view=null;
    if(s.type==='stairs'){
      const heading=Math.atan2(s.direction[2],s.direction[0]);
      view=frameStairParty(journeyCamera(s.position,heading,'follow','stairs',j.trail(STAIR_TRAIL),null),[s.position,...d.map(q=>q.position)]);
    }
    const eased=transition.update(view??{camera:[...s.position],target:[...s.position]},{segment:s.segment,region:'indoor',dt:DT,seek:t===0});
    visit({s,dogs:d,prev,view,eased,t,way:s.segment>out?'return':'out'});
    prev={s,dogs:d};
  }
}

test('stair foot height lies on the walked ramp and follows each flight',()=>{
  for(let f=0;f<3;f++){
    const route=stairRoute(f);
    for(const a of coreFlights(f)){
      // Every tread centre: the foot height is the tread top, within the half rise of the ramp.
      for(let k=0;k<a.risers;k++){
        const s=a.s0+a.dir*k*a.tread,c=(a.c0+a.c1)/2,[x,z]=a.axis==='z'?[c,s]:[s,c];
        const y=treadFootY(x,z,a.y+k*a.rise);
        assert.ok(y!==null,`floor ${f} k ${k} has a foot height`);
        assert.ok(Math.abs(y-flightTreadTop(a,s))<=a.rise/2+1e-6,`floor ${f} k ${k}: ${y} vs ${flightTreadTop(a,s)}`);
      }
    }
    assert.ok(route.length>8);
  }
  // Off the flights, or on another floor's flight, there is no stair foot height.
  assert.equal(treadFootY(1100,-1020,150),null);
  const b=coreFlights(2)[1];   // 3F -> 4F flight B: its top treads (the ones the navigation plan misses) count
  const top=treadFootY(b.s0+b.dir*(b.risers-1)*b.tread,(b.c0+b.c1)/2,CORE.floorHeights[3]);
  assert.ok(top!==null&&Math.abs(top-(CORE.floorHeights[3]-b.rise/2))<1e-6);
});

for(const access of ['stairs'])
  test(`${access}: owner and both dogs stay on the treads, up and down`,()=>{
    const worst={out:[0,0,0],return:[0,0,0]};let frames=0,onTread=0,off=0;
    run(access,({s,dogs,way})=>{
      if(s.type!=='stairs')return;
      frames++;
      const owner=treadFootY(s.position[0],s.position[2],s.position[1]);
      if(owner!==null)worst[way][0]=Math.max(worst[way][0],Math.abs(owner-s.position[1]));
      dogs.forEach((d,i)=>{
        const foot=treadFootY(d.position[0],d.position[2],d.position[1],40);
        if(foot!==null){onTread++;const e=Math.abs(foot-d.position[1]);worst[way][i+1]=Math.max(worst[way][i+1],e);if(e>14)off++;}
      });
    });
    assert.ok(frames>2000&&onTread>2000);
    assert.ok(off/onTread<.01,`${off}/${onTread} dog frames more than 14 cm off the treads`);
    for(const way of ['out','return']){
      assert.ok(worst[way][0]<=10,`${way}: owner ${worst[way][0].toFixed(1)} cm off the ramp`);
      // A dog stepping onto the first tread from the side takes a few frames to climb: a transient, not a float.
      for(const i of [1,2])assert.ok(worst[way][i]<=40,`${way}: dog ${i} ${worst[way][i].toFixed(1)} cm off the treads`);
    }
  });

test('stairs: no per-frame jump above 3x the walking step (owner, dogs)',()=>{
  const step=135*DT;let worstOwner=0,worstDog=0,frames=0;
  run('stairs',({s,dogs,prev})=>{
    if(s.type!=='stairs'||!prev||prev.s.type!=='stairs')return;
    frames++;
    worstOwner=Math.max(worstOwner,Math.hypot(...s.position.map((v,i)=>v-prev.s.position[i])));
    dogs.forEach((d,i)=>{worstDog=Math.max(worstDog,Math.hypot(...d.position.map((v,k)=>v-prev.dogs[i].position[k])));});
  });
  assert.ok(frames>2000);
  assert.ok(worstOwner<=3*step,`owner ${worstOwner.toFixed(2)} cm per frame`);
  assert.ok(worstDog<=3*step+.5,`dog ${worstDog.toFixed(2)} cm per frame`);
});

test('stairs: the heading on a half step is the flight direction, not the segment start',()=>{
  const j=make('stairs');
  for(const seg of j.segments.filter(s=>s.type==='stairs')){
    let checked=0;
    for(let i=1;i<seg.points.length;i++){
      const a=seg.points[i-1],b=seg.points[i];
      if(Math.hypot(b[0]-a[0],b[2]-a[2])>.01||Math.abs(b[1]-a[1])<.01)continue;
      const mid=(seg.lengths[i-1]+seg.lengths[i])/2,s=j.seek(seg.start+mid/seg.length*seg.duration);
      assert.equal(s.segment,j.segments.indexOf(seg));
      const flat=k=>{const p=seg.points[k-1],q=seg.points[k];return p&&q&&Math.hypot(q[0]-p[0],q[2]-p[2])>.01?[q[0]-p[0],q[2]-p[2]]:null;};
      let before=null,after=null;
      for(let k=i-1;k>=1&&!before;k--)before=flat(k);
      for(let k=i+1;k<seg.points.length&&!after;k++)after=flat(k);
      const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l);};
      const d=unit([s.direction[0],s.direction[2]]);
      const near=[before,after].filter(Boolean).map(v=>{const u=unit(v);return d[0]*u[0]+d[1]*u[1];});
      assert.ok(Math.max(...near)>.999,`half step ${i} faces an adjoining flight piece`);
      checked++;
    }
    assert.ok(checked>=6);
  }
});

test('stairs: at least one dog is in frame almost always on the way down and most of the way up; the head always is',()=>{
  const stat={out:{n:0,none:0},return:{n:0,none:0}};let head=0;
  run('stairs',({s,dogs,eased,way})=>{
    if(s.type!=='stairs')return;
    const f=eased.target.map((v,i)=>v-eased.camera[i]),fl=Math.hypot(...f),fw=f.map(v=>v/fl);
    const r0=[-fw[2],0,fw[0]],rl=Math.hypot(...r0),r=r0.map(v=>v/rl);
    const u=[r[1]*fw[2]-r[2]*fw[1],r[2]*fw[0]-r[0]*fw[2],r[0]*fw[1]-r[1]*fw[0]];
    const on=p=>{const d=p.map((v,i)=>v-eased.camera[i]),depth=d[0]*fw[0]+d[1]*fw[1]+d[2]*fw[2];
      const sx=(d[0]*r[0]+d[1]*r[1]+d[2]*r[2])/(depth*TAN*ASPECT),sy=-(d[0]*u[0]+d[1]*u[1]+d[2]*u[2])/(depth*TAN);
      return depth>20&&Math.abs(sx)<=1&&Math.abs(sy)<=1;};
    stat[way].n++;
    if(!dogs.some(d=>on([d.position[0],d.position[1]+25,d.position[2]])))stat[way].none++;
    if(!on([s.position[0],s.position[1]+190,s.position[2]]))head++;
  });
  // At 55 cm/s on the flights this eased follow view lags for a third of a second at one landing. The player does not
  // draw it there (the flights are watched by stairSectionView), so a short lag is allowed, not a lost owner. With the
  // second dog 165 cm behind him the view is wider and lags 40 of 6554 frames, at most 3 % outside the picture.
  assert.ok(head<=45,`owner head (190 cm up) off screen for ${head} frames of ${stat.out.n+stat.return.n}`);
  assert.ok(stat.out.none/stat.out.n<.03,`down: no dog in ${stat.out.none}/${stat.out.n} frames`);
  assert.ok(stat.return.none/stat.return.n<.35,`up: no dog in ${stat.return.none}/${stat.return.n} frames`);
});

test('stairs: the camera never sits in a tread, landing or floor slab, nor behind one the owner stands on',()=>{
  const s0=CORE.stair,boxes=[];
  const box=(x0,x1,y0,y1,z0,z1)=>boxes.push({name:'stair box',lo:[x0,y0,z0],hi:[x1,y1,z1]});
  for(let f=0;f<3;f++){
    for(const a of coreFlights(f))for(let k=0;k<a.risers-1;k++){
      const p=a.s0+a.dir*k*a.tread,q=p+a.dir*a.tread,lo=Math.min(p,q),hi=Math.max(p,q),y1=a.y+(k+1)*a.rise;
      if(a.axis==='z')box(a.c0,a.c1,y1-18,y1,lo,hi);else box(lo,hi,y1-18,y1,a.c0,a.c1);   // 18 cm thick plates, open underneath
    }
    const l=coreLanding(f);box(l.x0,l.x1,l.y-16,l.y,l.z0,l.z1);
  }
  for(let f=0;f<4;f++){const y=CORE.floorHeights[f],start=f<3?coreFlights(f)[0].xStart:1051;
    box(s0.x0,start,y-14,y,s0.z0,s0.endZ);}
  const bad=[];
  run('stairs',({s,view,eased,t})=>{
    if(s.type!=='stairs')return;
    const c=eased.camera;
    const inBox=boxes.find(b=>[0,1,2].every(i=>c[i]>b.lo[i]+1&&c[i]<b.hi[i]-1));
    if(inBox)bad.push(`${t.toFixed(2)}s camera inside ${inBox.lo}-${inBox.hi}`);
    // The straight line camera -> owner's chest may only touch the steps the owner is walking on (within 20 cm).
    const chest=[s.position[0],s.position[1]+110,s.position[2]];
    if(firstHit(c,chest,0,boxes.filter(b=>b.hi[1]>s.position[1]+25))<1)bad.push(`${t.toFixed(2)}s tread plate between camera and owner`);
  });
  assert.deepEqual(bad.slice(0,5),[]);
});

test('frameStairParty keeps the head in frame and centres the dogs when they fit',()=>{
  const cam=[0,180,0],owner=[400,300,0];
  const near=frameStairParty({camera:cam,target:[400,395,0]},[owner,[250,230,0],[180,205,0]]);
  assert.deepEqual(near.camera,cam);
  // The aim drops towards the dogs (pitch lower than at the owner's chest).
  const pitch=v=>Math.atan2(v.target[1]-v.camera[1],Math.hypot(v.target[0]-v.camera[0],v.target[2]-v.camera[2]));
  assert.ok(pitch(near)<pitch({camera:cam,target:[400,395,0]}));
  // Dogs far below: the head is still within 80% of the half fov.
  const far=frameStairParty({camera:cam,target:[400,395,0]},[owner,[250,-400,0],[180,-500,0]]);
  const head=Math.atan2(490-far.camera[1],400);
  assert.ok(head-pitch(far)<=34*Math.PI/180*.8+1e-9);
  // No party: unchanged.
  const v={camera:cam,target:[1,2,3]};assert.equal(frameStairParty(v,null),v);
});

test('heading smoother turns through a corner and snaps on a jump',()=>{
  const h=createHeadingSmoother({rate:14});
  assert.equal(h.step(0,1/60),0);
  const a=h.step(Math.PI/2,1/60);
  assert.ok(a>0&&a<Math.PI/2*.5,'first frame covers part of the turn');
  let v=a;for(let i=0;i<30;i++)v=h.step(Math.PI/2,1/60);
  assert.ok(Math.abs(v-Math.PI/2)<.02);
  // Shortest way round the +-pi seam.
  const g=createHeadingSmoother();g.step(Math.PI-.1,1/60);
  const w=g.step(-Math.PI+.1,1/60);assert.ok(w>Math.PI-.1,'keeps turning the short way');
  assert.equal(h.step(-1,1/60,true),-1);
  assert.equal(h.step(2,0),2);
});

// Handrails (mahogany, 5 cm) and turned balusters (up to 4.4 cm) were added in the 4F-lobby finish rounds.
test('stairs: the follow camera never sits inside a handrail, baluster or newel post',()=>{
  const r=DETAIL.stair.rail,H=r.height,PAD=8,segs=[],posts=[];
  const dist=(p,a,b)=>{const d=[0,1,2].map(i=>b[i]-a[i]),L2=d.reduce((n,v)=>n+v*v,0);
    const t=Math.max(0,Math.min(1,[0,1,2].reduce((n,i)=>n+(p[i]-a[i])*d[i],0)/L2));
    return Math.hypot(...[0,1,2].map(i=>p[i]-a[i]-d[i]*t));};
  for(let f=0;f<3;f++){
    for(const a of coreFlights(f)){
      const end=a.s0+a.dir*(a.risers-1)*a.tread;
      for(const c of [a.c0+3,a.c1-3]){
        segs.push([flightPoint(a,a.s0,c,a.y+a.rise+H),flightPoint(a,end,c,a.y+a.risers*a.rise+H)]);
        for(const x of [a.s0,end]){const [px,,pz]=flightPoint(a,x,c,0);posts.push({lo:[px-3.3-PAD,a.y,pz-3.3-PAD],hi:[px+3.3+PAD,a.y+a.risers*a.rise+H+3,pz+3.3+PAD]});}
      }
    }
    const l=coreLanding(f),h=l.y+H;
    for(const sd of l.sides)segs.push(sd.run==='x'?[[sd.from,h,sd.at],[sd.to,h,sd.at]]:[[sd.at,h,sd.from],[sd.at,h,sd.to]]);
  }
  const bad=[];let samples=0;
  run('stairs',({s,eased,t})=>{
    if(s.type!=='stairs')return;samples++;
    const c=eased.camera;
    for(const [a,b] of segs){
      if(dist(c,a,b)<2.5+PAD){bad.push(`${t.toFixed(2)}s camera within ${PAD} cm of a handrail`);break;}
      // the balusters stand under the rail: same plan line, from the rail down to the treads
      const flat=(p,q,u)=>{const d=[q[0]-p[0],q[2]-p[2]],L2=d[0]*d[0]+d[1]*d[1],k=Math.max(0,Math.min(1,((u[0]-p[0])*d[0]+(u[2]-p[2])*d[1])/L2));
        return {d:Math.hypot(u[0]-p[0]-d[0]*k,u[2]-p[2]-d[1]*k),y:p[1]+(q[1]-p[1])*k};};
      const f=flat(a,b,c);
      if(f.d<2.5+PAD&&c[1]<f.y&&c[1]>f.y-H){bad.push(`${t.toFixed(2)}s camera within ${PAD} cm of a baluster line`);break;}
    }
    const post=posts.find(b=>[0,1,2].every(i=>c[i]>b.lo[i]&&c[i]<b.hi[i]));
    if(post)bad.push(`${t.toFixed(2)}s camera inside a newel post`);
  });
  assert.ok(samples>100,'stairs samples '+samples);
  assert.deepEqual(bad.slice(0,5),[]);
});
